import * as THREE from '../lib/three.module.js';

// 大阪 阪神高速1号環状線(時計回りの 1 周、約 10.3km の高架)。map/osaka-course.json(tools/osaka/make_osaka.py)から組み立てる。
// 道の線は OpenStreetMap、建物は PLATEAU 大阪市(高架より高い 16m 以上の建物だけ)。
// 線路(data.rails)の高架・地上の線路、料金所(data.tolls)の屋根も描く。
// 分岐・降り口・登り口(data.spurs): 降り口・登り口は地面まで、ほかの路線への分岐は 200m 先で通行止め(赤い三角コーン)。
// 閉じた輪なので、つなぎ目(seam)はずらしなし。路面・白線は group(走れる面)、高欄・桁・橋脚・建物・地面は scenery / ground。
export const OSAKA_LANE = 3.5;     // 1 車線の幅
const SHOULDER = 1.0;              // 路肩(白線の外)
const PARAPET_H = 1.1;             // 高欄(コンクリートの壁)の高さ

export function buildOsakaMap(data, opt = {}) {
  // 首都高速湾岸線(data.mains: 上り・下りの 2 本の本線、はじめと終わりがある): 走る向き(opt.dir)の本線を本コースに、もう 1 本はわき道の先頭に入れる(本線と同じ扱い)
  if (data.mains) {
    const k = opt.dir === 1 ? 1 : 0, me = data.mains[k], other = data.mains[1 - k];
    data = { ...data, route: me.p, lanes: me.ln, start: me.start, fade: me.fade, open: true,
      spurs: [{ p: other.p, ln: other.ln, end: 'none', main: 1, wl: other.p.map(() => 1) }, ...(data.spurs || [])] };
  }
  const OPEN = !!data.open;   // はじめと終わりがある本コース(終わりの先で暗転してはじめに戻る)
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
  // はじめと終わりがある道(湾岸線): 終わりの次の点 = はじめ + seam(CPU の車が終わりからはじめへそのまま続けて走る。間は 3m)
  const seam = { offset: OPEN ? (() => { const a = route[n - 2], b = route[n - 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: b.x + (b.x - a.x) / l * 3 - route[0].x, z: b.z + (b.z - a.z) / l * 3 - route[0].z }; })() : { x: 0, z: 0 }, startX: -Infinity, endX: Infinity };
  const ringPosition = (x, z) => [x, z];
  const group = new THREE.Group(); group.name = 'osaka_loop';
  const scenery = new THREE.Group(); scenery.name = 'osaka_scenery';
  // 大きな形は 500m の升目ごとに分けて作る(画面の外の升目は描かない・当たり判定のレイも近くの升目だけ調べるので軽い)
  let lampNight = () => {};
  const mergeBox = (geos) => {   // 箱をいくつかまとめて 1 つの形に(位置と法線だけ)
    const pos = [], nor = [];
    for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  };
  const TILE = 500;
  // far: その距離より遠い升目は描かない(細い白線・レールだけ 700m。その距離では画面で 1 点より小さく、見た目は変わらない。建物などは遠くでも描く)
  // 区切らずに 1 つで描く物(三角形が少なく、画面の外まで描いても損が小さい): 川岸・桁・料金所・橋など(屋上・線路は数が多いので区切ったまま)
  const ONE_PIECE = /^osaka-(river-bank|girder|toll-|blocker|bridge-|picture-sign|tunnel-)/;
  const tiled = (attrs, name, mat, parent, far = 0) => {   // attrs: { position: [..], color?: [..], uv?: [..] }(三角形ごとに 3 点)
    const pos = attrs.position, nT = pos.length / 9, buckets = new Map(), sizes = { position: 3, color: 3, uv: 2, lit: 2 };
    for (let t = 0; t < nT; t++) {
      const cx = (pos[t * 9] + pos[t * 9 + 3] + pos[t * 9 + 6]) / 3, cz = (pos[t * 9 + 2] + pos[t * 9 + 5] + pos[t * 9 + 8]) / 3;
      const k = ONE_PIECE.test(name) ? 0 : Math.floor(cx / TILE) * 100000 + Math.floor(cz / TILE);   // 三角形の少ない物は区切らず 1 回で描く(描く回数を減らす。利用者の指示)
      let b = buckets.get(k); if (!b) buckets.set(k, (b = []));
      b.push(t);
    }
    const grp = new THREE.Group(); grp.name = name;
    for (const tris of buckets.values()) {
      const g = new THREE.BufferGeometry();
      for (const [key, arr] of Object.entries(attrs)) {
        if (!arr) continue; const n = sizes[key] * 3, out = new Float32Array(tris.length * n);
        tris.forEach((t, i) => { for (let j = 0; j < n; j++) out[i * n + j] = arr[t * n + j]; });
        g.setAttribute(key, new THREE.BufferAttribute(out, sizes[key]));
      }
      g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mat); m.name = name;
      if (far) {   // 升目の中心からの距離で、近い時だけ描く(THREE.LOD は描く時に自動で切りかわる)
        const lod = new THREE.LOD(), c = g.boundingSphere.center; m.position.set(0, 0, 0);
        lod.position.copy(c); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); g.computeBoundingBox();
        lod.addLevel(m, 0); lod.addLevel(new THREE.Object3D(), far); lod.name = name; grp.add(lod);
      } else grp.add(m);
    }
    parent.add(grp); return grp;
  };
  const mesh = (pos, name, mat, parent, col = null, far = 0) => tiled({ position: pos, color: col }, name, mat, parent, far);
  const lam = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });

  // ---- 道の帯: 環状線(閉じた輪)と、分岐・降り口・登り口(data.spurs、開いた線) ----
  // 帯どうしが重なる所(分かれ始め)では、相手の路面の上に来る壁・白線を作らない(行き止まりにしない)
  const bands = [OPEN ? { P: route, half: (i) => half(Math.min(n - 1, Math.max(0, i))), closed: false, N: tangents, main: true, end: 'none', wl: route.map(() => 1), ln: (i) => lanes[Math.min(n - 1, Math.max(0, i))] }
    : { P: route, half, closed: true, N: tangents, main: true }];
  for (const sp of data.spurs || []) {
    const P = sp.p.map(([x, y, z]) => new THREE.Vector3(x, y, z)), m = P.length, ln = sp.ln;
    const N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(m - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: dz / l, z: -dx / l }; });
    bands.push({ P, N, closed: false, end: sp.end, wl: sp.wl, main: !!sp.main, bk: sp.bk, bdy: sp.bdy, toGround: !!sp.g, ln: (i) => ln[Math.min(m - 1, Math.max(0, i))], half: (i) => ln[Math.min(m - 1, Math.max(0, i))] * OSAKA_LANE / 2 + SHOULDER });
  }
  // 本コースのカーブの傾き(data.bank: 点ごとの横の傾き。路面の高さ = 中心の高さ + bank × N の向きの横の位置。tools/osaka/route_bank.py)
  const BANK = data.bank && !OPEN ? data.bank : null;
  // わき道: 傾いたカーブで本コースと重なる所は同じだけ傾け(bk)、中心を上げ下げする(bdy)
  const bankOf = (bi, i) => (bi === 0 ? (BANK ? BANK[((i % BANK.length) + BANK.length) % BANK.length] || 0 : 0) : bands[bi].bk ? bands[bi].bk[Math.min(bands[bi].bk.length - 1, Math.max(0, i))] || 0 : 0);
  const liftOf = (bi, i) => (bi > 0 && bands[bi].bdy ? bands[bi].bdy[Math.min(bands[bi].bdy.length - 1, Math.max(0, i))] || 0 : 0);
  const mainIdx = bands.map((bd, bi) => (bd.main ? bi : -1)).filter((bi) => bi >= 0);   // 本線(湾岸線は上り・下りの 2 本)
  const isSpur = (bi) => !bands[bi].main;
  // トンネル(路面が地面より下): 切り通し(-7.3m より上)は壁を地面まで、それより深い所はふた(天井)をかぶせる
  const TUN_D = -7.3, CEIL_H = 6.8;
  const below = (y) => y < -0.2, covered = (y) => y < TUN_D;
  const SB = 16, segIdx = new Map(), SK = (gx, gz) => (gx + 50000) * 100000 + gz + 50000;
  bands.forEach((bd, bi) => {
    const m = bd.P.length, cnt = bd.closed ? m : m - 1;
    for (let i = 0; i < cnt; i++) {
      const A = bd.P[i], Q = bd.P[(i + 1) % m], r = Math.max(bd.half(i), bd.half(i + 1)) + 1;
      for (let gx = Math.floor((Math.min(A.x, Q.x) - r) / SB); gx <= Math.floor((Math.max(A.x, Q.x) + r) / SB); gx++)
        for (let gz = Math.floor((Math.min(A.z, Q.z) - r) / SB); gz <= Math.floor((Math.max(A.z, Q.z) + r) / SB); gz++) {
          const k = SK(gx, gz); if (!segIdx.has(k)) segIdx.set(k, []); segIdx.get(k).push(bi, i);
        }
    }
  });
  // (x, z) の真上・真下にある帯ごとの、いちばん近い区間: { bi, d(中心からの距離), y(路面の高さ), half }
  const bandsAt = (x, z) => {
    const list = segIdx.get(SK(Math.floor(x / SB), Math.floor(z / SB))), best = new Map();
    if (!list) return best;
    for (let k = 0; k < list.length; k += 2) {
      const bi = list[k], i = list[k + 1], bd = bands[bi], m = bd.P.length, A = bd.P[i], Q = bd.P[(i + 1) % m];
      const dx = Q.x - A.x, dz = Q.z - A.z, t = THREE.MathUtils.clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(A.x + dx * t - x, A.z + dz * t - z), o = best.get(bi);
      if (!o || d < o.d) {
        let y = A.y + (Q.y - A.y) * t;
        if ((bi === 0 && BANK) || bd.bk) { const N = bd.N[i], lat = (x - (A.x + dx * t)) * N.x + (z - (A.z + dz * t)) * N.z; y += (bankOf(bi, i) + (bankOf(bi, i + 1) - bankOf(bi, i)) * t) * lat + liftOf(bi, i) + (liftOf(bi, i + 1) - liftOf(bi, i)) * t; }   // 傾いた路面
        best.set(bi, { bi, i, d, y, half: bd.half(i) + (bd.half(i + 1) - bd.half(i)) * t });
      }
    }
    return best;
  };
  // data.deckFill: 利用者が塗った、高架の道と道のすき間(穴)。路面でふさいで一体にし、中に来る高欄は作らない
  const inPF = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const inFill = (x, z) => (data.deckFill || []).some((P) => inPF(x, z, P));
  const noRailAt = (x, z) => (data.noRail || []).some((P) => { if (P.length >= 3 && inPF(x, z, P)) return true;
    for (let k = 0; k + 1 < P.length; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 2) return true; } return false; });
  const noWallAt = (x, z) => (data.noWall || []).some((P) => inPF(x, z, P));   // 利用者が塗った、壁を作らない所(壁の重なり)
  // data.noLine: 利用者が赤線を置いた所の白線は引かない(線から 1.2m 以内)
  const noLineAt = (x, z) => (data.noLine || []).some((L) => { for (let k = 0; k + 1 < L.length; k++) { const [ax, az] = L[k], [bx, bz] = L[k + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 1.2) return true; } return false; });
  const onOther = (x, y, z, self) => { if (inFill(x, z)) return true; for (const h of bandsAt(x, z).values()) if (h.bi !== self && h.d < h.half - 0.05 && Math.abs(h.y - y) < 2.5) return true; return false; };

  const mats = {
    road: lam({ name: 'GunmaRoad', color: 0x2c2e31 }),   // 少し濃く(利用者の指示)
    spurRoad: lam({ name: 'GunmaRoad', color: 0x2c2e31, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),   // 環状線と重なる所は環状線を上に見せる
    line: lam({ name: 'GunmaEdgeLine', color: 0xe8e8e2, polygonOffset: true, polygonOffsetFactor: -3 }),
  };
  const lineMat = mats.line;
  const wall = [], girder = [], pier = [], endFace = [], wallEnds = [], tunnelCeil = [], tunnelLamp = [], tunnelPortal = [];   // wallEnds: 相手の路面で切れた壁の端(合わせ目をつなぐのに使う)
  const quad = (arr, a, b, c, d) => arr.push(...a, ...b, ...c, ...a, ...c, ...d);
  const dash = (i) => (i * 3) % 20 < 8;
  // まっすぐな所の区切りをまとめる(軽くするため・見た目は変わらない): 点 a から、間の点がどれも a〜c の線から tol 以内で、
  // 印(flags)が同じあいだ c を伸ばす。戻り: 残す点の番号の並び(閉じた輪は最後が cnt = 0 番に戻る)
  const keepIdx = (P3, cnt, m, extra, flags, tol = 0.05, maxRun = 40) => {
    const id = (k) => k % m, K = [0]; let a = 0;
    while (a < cnt) {
      let b = a + 1;
      for (let c = a + 2; c <= cnt && c - a <= maxRun; c++) {
        const A = P3(id(a)), C = P3(id(c)); let L = 0; const cum = [0];
        for (let k = a; k < c; k++) { const p = P3(id(k)), q = P3(id(k + 1)); L += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); cum.push(L); }
        let ok = flags(id(c)) === flags(id(a));
        for (let k = a + 1; k < c && ok; k++) {
          const t = cum[k - a] / (L || 1), p = P3(id(k));
          if (flags(id(k)) !== flags(id(a)) || Math.hypot(A[0] + (C[0] - A[0]) * t - p[0], A[1] + (C[1] - A[1]) * t - p[1], A[2] + (C[2] - A[2]) * t - p[2]) > tol
            || Math.abs(extra(id(a)) + (extra(id(c)) - extra(id(a))) * t - extra(id(k))) > tol) ok = false;
        }
        if (!ok) break; b = c;
      }
      K.push(b); a = b;
    }
    return K;
  };
  // 遮音壁(data.soundWalls: 利用者が線を引いた所)。高欄の外側の上の辺が線から 3.5m 以内の所に立てる
  const swSegs = []; for (const L of data.soundWalls || []) for (let k = 0; k + 1 < L.length; k++) swSegs.push([L[k][0], L[k][1], L[k + 1][0], L[k + 1][1]]);
  const nearSW = (x, z) => { for (const [ax, az, bx, bz] of swSegs) { if (x < Math.min(ax, bx) - 4 || x > Math.max(ax, bx) + 4 || z < Math.min(az, bz) - 4 || z > Math.max(az, bz) + 4) continue;
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 3.5) return true; } return false; };
  const swPos = [], swUv = [], SW_H = PARAPET_H * 1.5;
  // 先に作った道の壁(中心の線)。あとの道の壁は、これと重なる所(中心どうし 0.5m 以内・同じ高さ)には作らない(壁が 2 重になって段に見えないように。利用者の指示)
  const WG = 8, wGrid = new Map(), wKey = (gx, gz) => gx * 100003 + gz;
  const addWallLine = (a, b, bi) => { for (let gx = Math.floor(Math.min(a[0], b[0]) / WG) - 1; gx <= Math.floor(Math.max(a[0], b[0]) / WG) + 1; gx++) for (let gz = Math.floor(Math.min(a[2], b[2]) / WG) - 1; gz <= Math.floor(Math.max(a[2], b[2]) / WG) + 1; gz++) { const k = wKey(gx, gz); if (!wGrid.has(k)) wGrid.set(k, []); wGrid.get(k).push([a, b, bi]); } };
  const nearPrevWall = (x, y, z, bi) => { for (const [a, b, bj] of wGrid.get(wKey(Math.floor(x / WG), Math.floor(z / WG))) || []) { if (bj >= bi) continue;
    const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < 0.5 && Math.abs(a[1] + (b[1] - a[1]) * t - y) < 2.5) return true; } return false; };
  bands.forEach((bd, bi) => {
    const P = bd.P, Nn = bd.N, m = P.length, cnt = bd.closed ? m : m - 1, nx = (i) => (i + 1) % m;
    const pt = (i, off, y) => [P[i].x + Nn[i].x * off, P[i].y + y + bankOf(bi, i) * off + liftOf(bi, i), P[i].z + Nn[i].z * off];   // bankOf: カーブの傾き(本コースだけ)
    const free = (i, off) => !onOther(P[i].x + Nn[i].x * off, P[i].y + bankOf(bi, i) * off + liftOf(bi, i), P[i].z + Nn[i].z * off, bi);   // 相手の路面の上でない(傾いた路面の高さで比べる)
    const lineOff = (i, off) => noLineAt(P[i].x + Nn[i].x * off, P[i].z + Nn[i].z * off);   // 赤線を置いた所(白線なし)
    // 路面と白線(帯: 法線方向の位置 from〜to、路面からの高さ y)
    const strip = (from, to, y, keep = () => true) => {
      const v = [];
      for (let i = 0; i < cnt; i++) {
        if (!keep(i)) continue;
        const j = nx(i); v.push(...pt(i, from(i), y), ...pt(j, from(j), y), ...pt(i, to(i), y), ...pt(i, to(i), y), ...pt(j, from(j), y), ...pt(j, to(j), y));
      }
      return v;
    };
    const h = (i) => bd.half(i);
    // 区切りをまとめる点: 両側の高欄の有無と、桁の有無が変わる所では区切る
    const fl = [], fr = [];
    const wfree = (i, off) => free(i, off) && !nearPrevWall(P[i].x + Nn[i].x * off, P[i].y + bankOf(bi, i) * off + liftOf(bi, i), P[i].z + Nn[i].z * off, bi) && !noWallAt(P[i].x + Nn[i].x * off, P[i].z + Nn[i].z * off);   // 壁を作れる所
    for (let i = 0; i < m; i++) { fl.push(wfree(i, -(h(i) + 0.2))); fr.push(wfree(i, h(i) + 0.2)); }
    const K = keepIdx((i) => [P[i].x, P[i].y, P[i].z], cnt, m, h, (i) => (fl[i] ? 1 : 0) + (fr[i] ? 2 : 0) + (P[i].y > 2 ? 4 : 0) + (below(P[i].y) ? 8 : 0) + (covered(P[i].y) ? 16 : 0));
    const segs = []; for (let k = 0; k < K.length - 1; k++) segs.push([K[k] % m, K[k + 1] % m]);
    { const v = []; for (const [i, j] of segs) v.push(...pt(i, -h(i), 0), ...pt(j, -h(j), 0), ...pt(i, h(i), 0), ...pt(i, h(i), 0), ...pt(j, -h(j), 0), ...pt(j, h(j), 0));
      if (opt.real) {   // 舗装の模様のために、点ごとに [左の白線からの横の位置 m, 道に沿った距離 m] を持たせる
        const D = [0]; for (let i = 0; i < cnt; i++) D.push(D[i] + Math.hypot(P[nx(i)].x - P[i].x, P[nx(i)].z - P[i].z));
        const uv = []; for (const [i, j] of segs) { const d0 = D[i], d1 = j > i ? D[j] : D[cnt], l0 = SHOULDER, r0 = 2 * h(i) - SHOULDER, r1 = 2 * h(j) - SHOULDER; uv.push(-l0, d0, -l0, d1, r0, d0, r0, d0, -l0, d1, r1, d1); }
        tiled({ position: v, uv }, 'GunmaRoad', isSpur(bi) ? mats.spurRoad : mats.road, group);
      } else mesh(v, 'GunmaRoad', isSpur(bi) ? mats.spurRoad : mats.road, group); }   // 路面(まとめた区切り)
    for (const s of [-1, 1]) {
      const at = (i) => s * (h(i) - SHOULDER);
      // 外側の線: 相手の路面の上は、環状線なら破線(分かれる所の線)、分岐の側は引かない
      mesh(strip((i) => at(i) - 0.08, (i) => at(i) + 0.08, 0.02, (i) => { if (lineOff(i, at(i)) || lineOff(nx(i), at(nx(i)))) return false; const f = free(i, at(i)) && free(nx(i), at(nx(i))); if (isSpur(bi) && !(bd.wl?.[i] && bd.wl?.[nx(i)])) return false; return f || (!isSpur(bi) && dash(i)); }), 'GunmaEdgeLine', lineMat, group, null, 700);   // 分岐・ランプの白線は本コースから 200m 以内だけ
      // 壁(高欄)と桁の横: 両端とも相手の路面の上でない所だけ
      // 区切りの途中の位置(t: 0〜1)の点
      const ptT = (i, j, t, off, y) => { const nxv = Nn[i].x + (Nn[j].x - Nn[i].x) * t, nzv = Nn[i].z + (Nn[j].z - Nn[i].z) * t, nl = Math.hypot(nxv, nzv) || 1;
        return [P[i].x + (P[j].x - P[i].x) * t + nxv / nl * off, P[i].y + (P[j].y - P[i].y) * t + y + (bankOf(bi, i) + (bankOf(bi, j) - bankOf(bi, i)) * t) * off + liftOf(bi, i) + (liftOf(bi, j) - liftOf(bi, i)) * t, P[i].z + (P[j].z - P[i].z) * t + nzv / nl * off]; };
      const hT = (i, j, t) => h(i) + (h(j) - h(i)) * t;
      const freeT = (i, j, t) => { const q = ptT(i, j, t, s * (hT(i, j, t) + 0.2), 0); return !onOther(q[0], q[1], q[2], bi) && !nearPrevWall(q[0], q[1], q[2], bi) && !noWallAt(q[0], q[2]); };
      let swAcc = 0;
      for (const [i, j] of segs) {   // まとめた区切りごと
        const fi = s < 0 ? fl[i] : fr[i], fj = s < 0 ? fl[j] : fr[j];
        if (!fi && !fj) continue;
        let t0 = 0, t1 = 1;
        if (fi !== fj) {   // 区切りの途中で相手の路面にかかる: かかり始めの所まで(分岐で壁が相手の路面に飛び出ないように)
          let a = 0, b = 1; for (let it = 0; it < 14; it++) { const c = (a + b) / 2; if (freeT(i, j, c) === fi) a = c; else b = c; }
          if (fi) t1 = a; else t0 = b;
          if (t1 - t0 < 1e-3) continue;
        }
        const A = (off, y) => ptT(i, j, t0, off, y), Bp = (off, y) => ptT(i, j, t1, off, y);
        const i0 = s * hT(i, j, t0), i1 = s * hT(i, j, t1), o0 = s * (hT(i, j, t0) + 0.4), o1 = s * (hT(i, j, t1) + 0.4);
        // 壁の高さ(路面から): ふつうは高欄。トンネルの切り通しは地面まで、ふたのある所は天井まで
        const yT = (t) => P[i].y + (P[j].y - P[i].y) * t, topAt = (t) => { const y = yT(t); return covered(y) ? CEIL_H : below(y) ? Math.max(PARAPET_H, 0.3 - y) : PARAPET_H; };
        const ta = topAt(t0), tb = topAt(t1);
        quad(wall, A(i0, -0.1), Bp(i1, -0.1), Bp(i1, tb), A(i0, ta));
        quad(wall, A(i0, ta), Bp(i1, tb), Bp(o1, tb), A(o0, ta));   // 高欄の上の面(車の後ろから見える)
        quad(wall, A(o0, -1.9), Bp(o1, -1.9), Bp(o1, tb), A(o0, ta));
        if (s > 0 && covered(yT(t0)) && covered(yT(t1))) {   // トンネルの天井(内側は暗いグレー)と、まん中の照明の帯
          const L0 = s * -(hT(i, j, t0) + 0.4), L1 = s * -(hT(i, j, t1) + 0.4);
          quad(tunnelCeil, A(L0, CEIL_H), A(o0, CEIL_H), Bp(o1, CEIL_H), Bp(L1, CEIL_H));
          for (const c of [-2.2, 2.2]) quad(tunnelLamp, A(c - 0.15, CEIL_H - 0.05), A(c + 0.15, CEIL_H - 0.05), Bp(c + 0.15, CEIL_H - 0.05), Bp(c - 0.15, CEIL_H - 0.05));
        }
        if (s > 0 && covered(yT(t0)) !== covered(yT(t1))) {   // トンネルの入口: 天井から地面までの壁(坑口)
          const C = covered(yT(t0)) ? A : Bp, cy = covered(yT(t0)) ? yT(t0) : yT(t1), hw = (covered(yT(t0)) ? hT(i, j, t0) : hT(i, j, t1)) + 0.4;
          quad(tunnelPortal, C(-hw, CEIL_H), C(hw, CEIL_H), C(hw, 0.3 - cy), C(-hw, 0.3 - cy));
        }
        // 壁が相手の路面で切れる所は、切り口をふさぐ(中が見えない、合わせ目が 1 つの塊に見える。利用者の指示)
        if (fi !== fj) { const C = fi ? Bp : A, ci = fi ? i1 : i0, co = fi ? o1 : o0; quad(wall, C(ci, -0.1), C(co, -1.9), C(co, PARAPET_H), C(ci, PARAPET_H)); wallEnds.push({ bi, s, i: C(ci, 0), o: C(co, 0), m: C(s * ((fi ? hT(i, j, t1) : hT(i, j, t0)) + 0.2), 0), far: fi ? A(ci, 0) : Bp(ci, 0) }); }
        const mo0 = s * (hT(i, j, t0) + 0.2), mo1 = s * (hT(i, j, t1) + 0.2), pa = A(mo0, 0), pb = Bp(mo1, 0);
        addWallLine(pa, pb, bi);
        if (swSegs.length && nearSW(pa[0], pa[2]) && nearSW(pb[0], pb[2])) {   // 遮音壁(厚みのない板)
          const a0 = A(mo0, PARAPET_H), b0 = Bp(mo1, PARAPET_H), a1 = A(mo0, PARAPET_H + SW_H), b1 = Bp(mo1, PARAPET_H + SW_H), len = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]);
          const u0 = swAcc / 15, u1 = (swAcc + len) / 15; swAcc += len;   // 15m おきに縦の区切り(続けて数える)
          swPos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1); swUv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
        }
      }
    }
    // 車線の境(破線: 8m 引いて 12m あける)。車線数は点ごとに切り捨て
    const lnAt = bd.closed ? (i) => lanes[ring(i)] : bd.ln;
    for (let k = 1; k < 4; k++) {
      const off = (i) => -h(i) + SHOULDER + k * OSAKA_LANE;
      mesh(strip((i) => off(i) - 0.07, (i) => off(i) + 0.07, 0.02, (i) => dash(i) && !lineOff(i, off(i)) && !lineOff(nx(i), off(nx(i))) && Math.floor(lnAt(i) + 0.3) > k && Math.floor(lnAt(nx(i)) + 0.3) > k && (!isSpur(bi) || (bd.wl?.[i] && bd.wl?.[nx(i)] && free(i, off(i)) && free(nx(i), off(nx(i)))))), 'GunmaEdgeLine', lineMat, group, null, 700);
    }
    for (const [i, j] of segs) { if (P[i].y > 2) quad(girder, pt(i, -h(i) - 0.4, -1.9), pt(j, -h(j) - 0.4, -1.9), pt(j, h(j) + 0.4, -1.9), pt(i, h(i) + 0.4, -1.9)); }
    // 分岐の終わり(通行止め)の路面の切り口
    if (bd.end === 'cone') { const i = m - 1; quad(endFace, pt(i, -h(i) - 0.4, -1.9), pt(i, h(i) + 0.4, -1.9), pt(i, h(i) + 0.4, 0), pt(i, -h(i) - 0.4, 0)); }
  });
  // 合わせ目: ちがう道の壁の切れた端どうしが 2.5m 以内なら、すき間をつなぐ(内側・外側・上の面)
  for (let a = 0; a < wallEnds.length; a++) {
    const A0 = wallEnds[a]; let best = null, bd2 = 2.5;
    const nw = (e) => (data.noWall || []).some((P) => P.some((q, k) => { const r = P[(k + 1) % P.length], dx = r[0] - q[0], dz = r[1] - q[1], t = Math.max(0, Math.min(1, ((e.m[0] - q[0]) * dx + (e.m[2] - q[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(q[0] + dx * t - e.m[0], q[1] + dz * t - e.m[2]) < 0.8; }));
    const lim = nw(A0) ? 7 : 2.5;   // 壁を作らない所(塗った所)のふちで切れた端は、向こう側の端と 7m までつなぐ
    for (let b = 0; b < wallEnds.length; b++) { const B0 = wallEnds[b]; if (b === a || B0.bi === A0.bi) continue; if (lim === 2.5 ? B0.bi < A0.bi : (!nw(B0) || b < a)) continue; const d = Math.hypot(B0.i[0] - A0.i[0], B0.i[2] - A0.i[2]); if (d < Math.max(bd2, lim) && d < (best ? bd2 : lim) && Math.abs(B0.i[1] - A0.i[1]) < 1.5) { bd2 = d; best = B0; } }
    if (!best || bd2 < 0.05) continue;
    const up = (p, y) => [p[0], p[1] + y, p[2]];
    quad(wall, up(A0.i, -0.1), up(best.i, -0.1), up(best.i, PARAPET_H), up(A0.i, PARAPET_H));
    quad(wall, up(A0.i, PARAPET_H), up(best.i, PARAPET_H), up(best.o, PARAPET_H), up(A0.o, PARAPET_H));
    quad(wall, up(A0.o, -1.9), up(best.o, -1.9), up(best.o, PARAPET_H), up(A0.o, PARAPET_H));
    if (swSegs.length && nearSW(A0.m[0], A0.m[2]) && nearSW(best.m[0], best.m[2])) {   // 遮音壁もつなぐ
      const a0 = up(A0.m, PARAPET_H), b0 = up(best.m, PARAPET_H), a1 = up(A0.m, PARAPET_H + SW_H), b1 = up(best.m, PARAPET_H + SW_H), u = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]) / 15;
      swPos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1); swUv.push(0.5, 0, 0.5 + u, 0, 0.5 + u, 1, 0.5, 0, 0.5 + u, 1, 0.5, 1);
    }
  }
  if (swPos.length && typeof document !== 'undefined') {   // 濃いグレーに細かい横線
    const c = document.createElement('canvas'); c.width = 480; c.height = 64; const g = c.getContext('2d');   // 横 15m ぶん
    g.fillStyle = '#5a5d61'; g.fillRect(0, 0, 480, 64); g.fillStyle = '#45484c'; for (let y = 0; y < 64; y += 5) g.fillRect(0, y, 480, 1);
    g.fillStyle = '#6c6f74'; g.fillRect(0, 0, 480, 2);
    g.fillStyle = '#95989d'; g.fillRect(0, 0, 6, 64);   // 縦の区切り(グレー)
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(swPos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(swUv, 2)); sg.computeVertexNormals();
    const sm = new THREE.Mesh(sg, lam({ map: t, side: THREE.DoubleSide })); sm.name = 'osaka-sound-wall'; scenery.add(sm);
  }
  // 橋脚: 約 30m おきに、四角い柱と上の梁(はり)
  const box = (arr, cx, cy, cz, sx, sy, sz, ux, uz) => {   // u: 横向きの単位ベクトル(柱の向き)
    const vx = -uz, vz = ux, c = [];
    for (const [i, j, k] of [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]])
      c.push([cx + ux * i * sx / 2 + vx * k * sz / 2, cy + j * sy / 2, cz + uz * i * sx / 2 + vz * k * sz / 2]);
    for (const [a, b, cc, d] of [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) quad(arr, c[a], c[b], c[cc], c[d]);
  };
  const noPier = (x, z) => {   // data.noPier: 多角形の中、線から 1.5m 以内
    const inP = (P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const nearE = (P, r) => P.some((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < r; });
    const nearL = (Lp) => Lp.some((a, i) => { const b = Lp[i + 1] || a, dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < 1.5; });
    return (data.noPier?.o || []).some((P) => inP(P) || nearE(P, 4)) || (data.noPier?.l || []).some(nearL);   // 塗った所の中と、そのまわり 4m(柱の横はりが塗った所にかかる柱も)
  };
  bands.forEach((bd, bi) => {
    // 柱が下を通る別の道の路面を突き抜けないか(柱の太さ 2.2m と、上の横はり)
    const pierClear = (i) => {
      const p = bd.P[i], t = bd.N[i], top = p.y - 1.9, hw = bd.half(i) * 0.8;
      const hit = (x, z, y0, y1) => { for (const h of bandsAt(x, z).values()) { if (h.bi === bi || h.d >= h.half + 1.6 || h.y <= y0 || h.y - 1.9 >= y1) continue;
        const N2 = bands[h.bi].N[h.i]; if (Math.abs(N2.x * t.x + N2.z * t.z) > 0.95) continue;   // 上下に重なって同じ向きに走る道(2 階建て)はそのまま
        return true; } return false; };
      if (hit(p.x, p.z, 0.5, top - 1.2)) return false;   // 柱
      for (const o of [-hw, -hw / 2, hw / 2, hw]) if (hit(p.x + t.x * o, p.z + t.z * o, top - 3.5, Math.min(top, p.y - 2.9))) return false;   // 横はり
      return true;
    };
    for (let i0 = bi ? 5 : 0; i0 < bd.P.length; i0 += 10) {
      // 交差する別の道を突き抜ける所は、前後 24m までずらす(だめなら作らない)。利用者: めり込む柱はずらすか消す
      let i = -1; for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8]) { const k = i0 + d; if (k >= 0 && k < bd.P.length && pierClear(k)) { i = k; break; } }
      if (i < 0) continue;
      const p = bd.P[i], t = bd.N[i], top = p.y - 1.9;
      if (top < 3 || (bi && onOther(p.x, p.y, p.z, bi))) continue;
      if (noPier(p.x, p.z)) continue;   // 利用者が消すように塗った柱
      box(pier, p.x, top / 2 - 0.6, p.z, 2.2, top - 1.2, 2.2, t.x, t.z);
      box(pier, p.x, top - 0.6, p.z, bd.half(i) * 1.6, 1.2, 2.2, t.x, t.z);
    }
  });
  // 通行止め: 赤い三角コーン(白い帯つき)を横一列に、見えない当たりの板
  const coneEnds = bands.filter((bd) => bd.end === 'cone');
  const cones = [], blockers = [];
  for (const bd of coneEnds) {
    const m = bd.P.length, i = m - 1, p = bd.P[i], q = bd.P[m - 2], t = bd.N[i], h = bd.half(i);
    const fx = p.x - q.x, fz = p.z - q.z, fl = Math.hypot(fx, fz) || 1, bx = p.x - fx / fl * 2, bz = p.z - fz / fl * 2;   // 切り口の 2m 手前
    for (let o = -h + 0.6; o <= h - 0.5; o += 1.1) cones.push([bx + t.x * o, p.y, bz + t.z * o]);
    box(blockers, bx, p.y + 0.6, bz, h * 2 + 0.8, 1.4, 0.3, t.x, t.z);
  }
  // ---- 線路(data.rails): 上から見て茶色。並んだ線路は 1 つのかたまり(帯を広めにして重ね、ほかの線路の帯の中に入る横の壁は作らない)。
  // 高架(路面が 1.2m より上)は桁の横と下、4m より上は約 30m おきに橋脚 ----
  const railBed = [], railSteel = [], railSide = [], railPier = [];
  const RH = 2.9;   // 帯の半分の幅(線路の間かくより少し広い)
  const RL = (data.rails || []).filter((l) => l.length >= 2);
  const rIdx = new Map(), RS = 12, rk = (gx, gz) => (gx + 50000) * 100000 + gz + 50000;
  RL.forEach((line, li) => { for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1];
    for (let gx = Math.floor((Math.min(a[0], b[0]) - RH) / RS); gx <= Math.floor((Math.max(a[0], b[0]) + RH) / RS); gx++)
      for (let gz = Math.floor((Math.min(a[2], b[2]) - RH) / RS); gz <= Math.floor((Math.max(a[2], b[2]) + RH) / RS); gz++) { const k = rk(gx, gz); if (!rIdx.has(k)) rIdx.set(k, []); rIdx.get(k).push(li, i); } } });
  const inOtherRail = (x, y, z, self) => {   // ほかの線路の帯の中(高さも近い)か
    const L = rIdx.get(rk(Math.floor(x / RS), Math.floor(z / RS))); if (!L) return false;
    for (let k = 0; k < L.length; k += 2) {
      if (L[k] === self) continue; const line = RL[L[k]], a = line[L[k + 1]], b = line[L[k + 1] + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < RH - 0.1 && Math.abs(a[1] + (b[1] - a[1]) * t - y) < 1.5) return true;
    }
    return false;
  };
  RL.forEach((line, li) => {
    const m = line.length;
    const Nr = line.map((_, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(m - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
    const pt = (i, off, dy) => [line[i][0] + Nr[i][0] * off, line[i][1] + dy, line[i][2] + Nr[i][1] * off];
    // 区切りをまとめる(B): 高架かどうか・両側の壁の有無が変わる所で区切る。レールは描かない(夜は見えない。D)
    const wl = [], wr = [];
    for (let i = 0; i < m; i++) { const a = pt(i, -RH - 0.1, 0), b = pt(i, RH + 0.1, 0); wl.push(!inOtherRail(a[0], line[i][1], a[2], li)); wr.push(!inOtherRail(b[0], line[i][1], b[2], li)); }
    const K = keepIdx((i) => line[i], m - 1, m, () => 0, (i) => (line[i][1] > 1.2 ? 1 : 0) + (wl[i] ? 2 : 0) + (wr[i] ? 4 : 0), 0.08, 30);
    for (let k = 0; k < K.length - 1; k++) {
      const i = K[k], j = K[k + 1], up = line[i][1] > 1.2 || line[j][1] > 1.2, base = up ? 0.05 : 0.03;
      quad(railBed, pt(i, -RH, base), pt(j, -RH, base), pt(j, RH, base), pt(i, RH, base));
      if (up) {
        if (wl[i]) quad(railSide, pt(i, -RH - 0.1, -1.4), pt(j, -RH - 0.1, -1.4), pt(j, -RH - 0.1, 0.45), pt(i, -RH - 0.1, 0.45));   // となりの線路とつながっている側は壁なし
        if (wr[i]) quad(railSide, pt(i, RH + 0.1, -1.4), pt(j, RH + 0.1, -1.4), pt(j, RH + 0.1, 0.45), pt(i, RH + 0.1, 0.45));
        quad(railSide, pt(i, -RH, -1.4), pt(i, RH, -1.4), pt(j, RH, -1.4), pt(j, -RH, -1.4));
      }
    }
    for (let i = 3; i < m - 1; i += 6) if (line[i][1] > 4) box(railPier, line[i][0], (line[i][1] - 1.4) / 2, line[i][2], 1.6, line[i][1] - 1.4, 1.6, Nr[i][0], Nr[i][1]);
  });
  // ---- 料金所(data.tolls): 道の上の屋根(白、ふちに緑の帯)と 4 本の柱。車線の上には何も置かない ----
  const tollRoof = [], tollBand = [], tollPost = [];
  for (const t of data.tolls || []) {
    const ux = Math.cos(t.a), uz = -Math.sin(t.a), fx = Math.sin(t.a), fz = Math.cos(t.a), w = t.h * 2 + 2.4;
    box(tollRoof, t.x, t.y + 6.1, t.z, w, 0.6, 14, ux, uz);
    for (const s of [-1, 1]) box(tollBand, t.x + fx * s * 7.05, t.y + 5.9, t.z + fz * s * 7.05, w + 0.2, 1.0, 0.15, ux, uz);
    for (const s of [-1, 1]) for (const f of [-5, 5]) box(tollPost, t.x + ux * s * (t.h + 0.2) + fx * f, t.y + 2.9, t.z + uz * s * (t.h + 0.2) + fz * f, 0.5, 5.8, 0.5, ux, uz);
  }
  // ---- 標識の門(data.gantries): 利用者が塗った所に、道に直角に渡す白い骨組み。両側の高欄の外に柱。
  // 写真(利用者)の見た目: 緑の案内標識・電光掲示板・天神橋JCT の縦の標識・骨組みの上の白い箱。文字はぼんやりでよい(利用者の指示)
  const gFrame = [], gPanels = [];
  const seg = (arr, a, b, w) => {   // a→b の細い角材
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
    const p1 = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(w / 2);
    const p2 = new THREE.Vector3().crossVectors(d, p1).normalize().multiplyScalar(w / 2), c = [];
    for (const [e, i, j] of [[0, -1, -1], [0, 1, -1], [0, 1, 1], [0, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]])
      c.push([a[0] + d.x * L * e + p1.x * i + p2.x * j, a[1] + d.y * L * e + p1.y * i + p2.y * j, a[2] + d.z * L * e + p1.z * i + p2.z * j]);
    for (const [q0, q1, q2, q3] of [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) quad(arr, c[q0], c[q1], c[q2], c[q3]);
  };
  const SIGN_LAYOUT = {   // f: 柱から柱までの割合(運転席から見て左 = 0)、w・h: 大きさ(m)、y: 中心の高さ(路面から)
    kitahama: [['limit', 0.035, 0.9, 0.9, 7.6], ['kitahama', 0.2, 3.8, 2.3, 6.5], ['board', 0.5, 4.2, 2.5, 6.5], ['limit', 0.965, 0.9, 0.9, 7.6]],
    moriguchi200: [['moriguchi', 0.3, 4.6, 2.7, 6.45], ['jct200', 0.5, 1.1, 3.2, 6.2], ['loop', 0.72, 4.6, 2.7, 6.45]],
    moriguchiNext: [['moriguchiNext', 0.22, 4.6, 2.7, 6.45], ['jct', 0.5, 1.0, 3.0, 6.2], ['loopRight', 0.78, 4.6, 2.7, 6.45]],
    // 自動で置いた門(tools/osaka/gantries_auto.py)。t: 文字(出口の名前・左右、次の出口の名前、電光掲示板の文の番号)
    exitAdv: (t) => [['limit', 0.035, 0.9, 0.9, 7.6], ['exit|' + t[0] + '|' + t[1], t[1] === 'R' ? 0.75 : 0.25, 4.2, 2.5, 6.45], ['limit', 0.965, 0.9, 0.9, 7.6]],
    afterMerge: (t) => [['loopNext|' + t[0], 0.3, 4.6, 2.7, 6.45], ['board|' + t[1], 0.72, 4.2, 2.5, 6.5]],
    midBoard: (t) => [['board|' + t[0], 0.5, 4.2, 2.5, 6.5]],
    boxes: [['box', 0.17, 1.6, 1.3, 7.95], ['box', 0.39, 1.6, 1.3, 7.95], ['box', 0.61, 1.6, 1.3, 7.95], ['box', 0.83, 1.6, 1.3, 7.95]],
  };
  const signTex = (() => {
    const cache = new Map();
    const shield = (g, x, y, r, t) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1d6d40'; g.font = `bold ${r * 1.2}px sans-serif`; g.fillText(t, x, y + r * 0.05); g.fillStyle = '#fff'; };
    const arrow = (g, x, y, s, ang) => { g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = '#fff'; g.beginPath();
      g.moveTo(0, -s); g.lineTo(s * 0.6, -s * 0.3); g.lineTo(s * 0.2, -s * 0.3); g.lineTo(s * 0.2, s); g.lineTo(-s * 0.2, s); g.lineTo(-s * 0.2, -s * 0.3); g.lineTo(-s * 0.6, -s * 0.3); g.closePath(); g.fill(); g.restore(); };
    const draw = {
      kitahama: (g, W, H) => { g.font = `bold ${H * 0.4}px sans-serif`; g.fillText('北 浜', W * 0.4, H * 0.3); g.font = `${H * 0.13}px sans-serif`; g.fillText('Kitahama EXIT', W * 0.4, H * 0.58);
        g.font = `bold ${H * 0.2}px sans-serif`; g.fillText('出口 300m', W * 0.4, H * 0.8); arrow(g, W * 0.84, H * 0.42, H * 0.3, -0.7); },
      board: (g, W, H, v) => { g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
        if (v !== undefined) {   // 自動の門の電光掲示板(文を 3 通り)
          const L = [[['#ff8a1e', '環状線'], ['#3ad060', '渋滞なし']], [['#ff4630', 'この先 工事'], ['#ff8a1e', '車線規制']], [['#ff8a1e', '安全運転で'], ['#3ad060', '速度注意']]][+v % 3];
          g.font = `bold ${H * 0.28}px sans-serif`; L.forEach(([c, tx], r) => { g.fillStyle = c; g.fillText(tx, W / 2, H * (0.3 + r * 0.42)); }); return;
        }
        g.fillStyle = '#d22'; g.beginPath(); g.arc(H * 0.22, H * 0.25, H * 0.15, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(H * 0.12, H * 0.22, H * 0.2, H * 0.06);
        g.font = `bold ${H * 0.2}px sans-serif`; g.fillStyle = '#ff8a1e'; g.fillText('森之宮 一二号', W * 0.58, H * 0.2); g.fillStyle = '#ff4630'; g.fillText('工事規制中', W * 0.58, H * 0.45);
        g.fillStyle = '#ff8a1e'; g.fillText('17/1〜6/1', W * 0.3, H * 0.75); g.fillStyle = '#3ad060'; g.fillText('安全 一 規制', W * 0.72, H * 0.75); },
      moriguchi: (g, W, H) => { shield(g, W * 0.12, H * 0.27, H * 0.17, '12'); g.font = `bold ${H * 0.3}px sans-serif`; g.fillText('守口', W * 0.4, H * 0.27); g.font = `${H * 0.1}px sans-serif`; g.fillText('Moriguchi', W * 0.4, H * 0.47);
        g.fillStyle = '#1a4fb0'; g.fillRect(W * 0.66, H * 0.16, W * 0.3, H * 0.24); g.fillStyle = '#fff'; g.font = `bold ${H * 0.13}px sans-serif`; g.fillText('E26 近畿道', W * 0.81, H * 0.28); arrow(g, W * 0.2, H * 0.78, H * 0.17, Math.PI); arrow(g, W * 0.75, H * 0.78, H * 0.17, Math.PI); },
      moriguchiNext: (g, W, H) => { shield(g, W * 0.31, H * 0.24, H * 0.14, '12'); g.font = `bold ${H * 0.24}px sans-serif`; g.fillText('守口', W * 0.56, H * 0.24); g.fillStyle = '#1a4fb0'; g.fillRect(W * 0.725, H * 0.14, W * 0.25, H * 0.2); g.fillStyle = '#fff'; g.font = `bold ${H * 0.1}px sans-serif`; g.fillText('E26 近畿道', W * 0.85, H * 0.24);
        g.font = `bold ${H * 0.18}px sans-serif`; g.fillText('次は 扇町', W * 0.6, H * 0.7); g.font = `${H * 0.09}px sans-serif`; g.fillText('NEXT Ogimachi', W * 0.6, H * 0.88); arrow(g, W * 0.12, H * 0.5, H * 0.28, -0.9); },
      gore: (g, W, H, name, side) => {   // 分かれ目の看板: 名前と「出口」(JCT は JCT)、分かれる向きの矢印
        const jct = /JCT$/.test(name), base = name.replace(/出口$|JCT$/, ''), R = side === 'R', tx = R ? W * 0.4 : W * 0.6;
        g.font = `bold ${H * Math.min(0.34, 1.5 / Math.max(2, base.length) * 0.3)}px sans-serif`; g.fillText(base, tx, H * 0.32);
        g.font = `bold ${H * 0.24}px sans-serif`; g.fillText(jct ? 'JCT' : '出口', tx, H * 0.7); arrow(g, R ? W * 0.84 : W * 0.16, H * 0.5, H * 0.34, R ? 0.7 : -0.7); },
      exit: (g, W, H, name, side) => {   // 〇〇 出口 300m(JCT は 〇〇 JCT 300m)
        const jct = /JCT$/.test(name), base = name.replace(/出口$|JCT$/, ''), R = side === 'R', tx = R ? W * 0.4 : W * 0.6;
        g.font = `bold ${H * Math.min(0.4, 2.2 / Math.max(2, base.length) * 0.27)}px sans-serif`; g.fillText(base.split('').join(base.length <= 2 ? ' ' : ''), tx, H * 0.32);
        g.font = `bold ${H * 0.2}px sans-serif`; g.fillText((jct ? 'JCT' : '出口') + ' 300m', tx, H * 0.75); arrow(g, R ? W * 0.86 : W * 0.14, H * 0.45, H * 0.3, R ? 0.7 : -0.7); },
      loopNext: (g, W, H, next) => { shield(g, W * 0.12, H * 0.22, H * 0.15, '1'); g.font = `bold ${H * 0.27}px sans-serif`; g.fillText('環状線', W * 0.5, H * 0.24); g.font = `${H * 0.1}px sans-serif`; g.fillText('Loop', W * 0.5, H * 0.43);
        const nb = next.replace(/出口$/, ''); g.font = `bold ${H * Math.min(0.2, 0.75 / Math.max(3, nb.length + 3))}px sans-serif`; g.fillText('次は ' + nb, W * 0.5, H * 0.73); },
      loop: (g, W, H) => { shield(g, W * 0.12, H * 0.25, H * 0.17, '1'); g.font = `bold ${H * 0.3}px sans-serif`; g.fillText('環状線', W * 0.5, H * 0.26); g.font = `${H * 0.11}px sans-serif`; g.fillText('Loop', W * 0.5, H * 0.48);
        g.font = `bold ${H * 0.15}px sans-serif`; g.fillText('13奈良  16天保山', W * 0.45, H * 0.76); arrow(g, W * 0.88, H * 0.5, H * 0.35, 0); },
      loopRight: (g, W, H) => { shield(g, W * 0.12, H * 0.25, H * 0.17, '1'); g.font = `bold ${H * 0.3}px sans-serif`; g.fillText('環状線', W * 0.5, H * 0.26); g.font = `${H * 0.11}px sans-serif`; g.fillText('Loop', W * 0.5, H * 0.48);
        g.font = `bold ${H * 0.15}px sans-serif`; g.fillText('13奈良  16天保山', W * 0.45, H * 0.76); arrow(g, W * 0.88, H * 0.5, H * 0.35, 0.6); },
      jct: (g, W, H) => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d6d40'; g.font = `bold ${W * 0.62}px sans-serif`; ['天', '神', '橋'].forEach((c, k) => g.fillText(c, W / 2, H * (0.13 + k * 0.2)));
        g.font = `bold ${W * 0.36}px sans-serif`; g.fillText('JCT', W / 2, H * 0.78); },
      jct200: (g, W, H) => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d6d40'; g.font = `bold ${W * 0.6}px sans-serif`; ['天', '神', '橋'].forEach((c, k) => g.fillText(c, W / 2, H * (0.11 + k * 0.18)));
        g.font = `bold ${W * 0.34}px sans-serif`; g.fillText('JCT', W / 2, H * 0.68); g.fillText('200m', W / 2, H * 0.86); },
      limit: (g, W, H) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(W / 2, H / 2, W * 0.48, 0, 7); g.fill(); g.strokeStyle = '#d22'; g.lineWidth = W * 0.1; g.beginPath(); g.arc(W / 2, H / 2, W * 0.4, 0, 7); g.stroke();
        g.fillStyle = '#1a4fb0'; g.font = `bold ${W * 0.42}px sans-serif`; g.fillText('60', W / 2, H * 0.53); },
      box: (g, W, H) => { g.fillStyle = '#e9ebec'; g.fillRect(0, 0, W, H); g.strokeStyle = '#9a9ea2'; g.lineWidth = W * 0.03; g.strokeRect(W * 0.02, H * 0.02, W * 0.96, H * 0.96);
        const r = H * 0.38; const gr = g.createRadialGradient(W / 2, H / 2, r * 0.1, W / 2, H / 2, r); gr.addColorStop(0, '#f4f5f6'); gr.addColorStop(1, '#b5b9bd'); g.fillStyle = gr; g.beginPath(); g.arc(W / 2, H / 2, r, 0, 7); g.fill();
        g.fillStyle = '#333'; g.fillRect(W * 0.07, H * 0.1, W * 0.09, H * 0.12); },
    };
    return (k, w, h) => {
      if (cache.has(k)) return cache.get(k);
      const [kind, ...args] = k.split('|');
      const c = document.createElement('canvas'), PX = 128; c.width = Math.round(w * PX); c.height = Math.round(h * PX); const g = c.getContext('2d');
      const W = c.width, H = c.height; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (kind === 'limit') g.clearRect(0, 0, W, H); else { g.fillStyle = '#1d7a45'; g.fillRect(0, 0, W, H); g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, H * 0.025); g.strokeRect(H * 0.03, H * 0.03, W - H * 0.06, H - H * 0.06); }
      g.fillStyle = '#fff'; draw[kind](g, W, H, ...args);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(k, t); return t;
    };
  })();
  for (const gt of (typeof document === 'undefined' ? [] : data.gantries || [])) {
    const cx = gt.x ?? gt.o.reduce((a, q) => a + q[0], 0) / gt.o.length, cz = gt.z ?? gt.o.reduce((a, q) => a + q[1], 0) / gt.o.length;   // 自動の門は点(x, z)
    const hs = bandsAt(cx, cz); let near = hs.get(0);
    if (!near || near.d > near.half + 8) { near = null; for (const h of hs.values()) if (!near || h.d < near.d) near = h; }
    if (!near) continue;
    const bd = bands[near.bi], A = bd.P[near.i], Q = bd.P[(near.i + 1) % bd.P.length];
    let tx = Q.x - A.x, tz = Q.z - A.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;   // 進む向き
    const ux = -tz, uz = tx, y = near.y;   // u: 運転席から見て右
    const covered = (x, z) => { for (const h of bandsAt(x, z).values()) if (Math.abs(h.y - y) < 2.5 && h.d < h.half + 0.2) return true; return false; };
    const reach = (sg) => { let last = 0; for (let s = 0; s <= 45 && s - last <= 8; s += 0.5) if (covered(cx + ux * s * sg, cz + uz * s * sg)) last = s; return last; };
    const sL = -(reach(-1) + 0.9), sR = reach(1) + 0.9, P = (s, h, f = 0) => [cx + ux * s + tx * f, y + h, cz + uz * s + tz * f];
    const panel = (k, s, hy, w, h, f) => {   // 看板の面(運転席に向ける)と裏の板
      const b = []; box(b, ...P(s, hy, f + 0.07), w, h, 0.1, ux, uz); gFrame.push(...b);
      const c = P(s, hy, f), hw = w / 2, hh = h / 2;
      const LB = [c[0] - ux * hw, c[1] - hh, c[2] - uz * hw], RB = [c[0] + ux * hw, c[1] - hh, c[2] + uz * hw], RT = [c[0] + ux * hw, c[1] + hh, c[2] + uz * hw], LT = [c[0] - ux * hw, c[1] + hh, c[2] - uz * hw];
      gPanels.push({ k, w, h, pos: [...LB, ...RB, ...RT, ...LB, ...RT, ...LT] });
    };
    if (gt.k === 'gore') {   // 分かれ目(高欄が合わさる所)の柱の看板: 〇〇 出口(JCT)と分かれる向きの矢印
      const yb = y, Pg = (h, f = 0) => [cx + tx * f, yb + h, cz + tz * f];
      seg(gFrame, Pg(-0.2), Pg(3.9), 0.22);
      const k = 'gore|' + gt.t[0] + '|' + gt.t[1], c = Pg(3.25, -0.2), hw = 1.05, hh = 0.75;
      { const b = []; box(b, ...Pg(3.25, -0.13), 2.1, 1.5, 0.1, ux, uz); gFrame.push(...b); }
      gPanels.push({ k, w: 2.1, h: 1.5, pos: [c[0] - ux * hw, c[1] - hh, c[2] - uz * hw, c[0] + ux * hw, c[1] - hh, c[2] + uz * hw, c[0] + ux * hw, c[1] + hh, c[2] + uz * hw,
        c[0] - ux * hw, c[1] - hh, c[2] - uz * hw, c[0] + ux * hw, c[1] + hh, c[2] + uz * hw, c[0] - ux * hw, c[1] + hh, c[2] - uz * hw] });
      continue;
    }
    if (gt.k === 'sideNext') {   // 合流して少し先の道ばた(左の高欄の外)の柱の看板: 環状線・次は〇〇
      seg(gFrame, P(sL, 0), P(sL, 7.4), 0.4); seg(gFrame, P(sL, 7.2), P(sL + 4.6, 7.2), 0.18);
      panel('loopNext|' + gt.t[0], sL + 2.7, 6.0, 4.0, 2.4, -0.25);
      continue;
    }
    for (const s of [sL, sR]) { seg(gFrame, P(s, 0), P(s, 7.7), 0.5); seg(gFrame, P(s, 0), P(s, 0.25), 0.9); }
    for (const f of [-0.45, 0.45]) { seg(gFrame, P(sL, 7.2, f), P(sR, 7.2, f), 0.16); seg(gFrame, P(sL, 5.9, f), P(sR, 5.9, f), 0.16); }
    const nb = Math.max(2, Math.round((sR - sL) / 1.6)), st = (sR - sL) / nb;
    for (let k = 0; k <= nb; k++) {
      const s = sL + st * k;
      for (const f of [-0.45, 0.45]) { seg(gFrame, P(s, 5.9, f), P(s, 7.2, f), 0.08); if (k < nb) seg(gFrame, P(s, 5.9, f), P(s + st, 7.2, f), 0.07); }
      seg(gFrame, P(s, 7.2, -0.45), P(s, 7.2, 0.45), 0.08); seg(gFrame, P(s, 5.9, -0.45), P(s, 5.9, 0.45), 0.08);
    }
    const lay = SIGN_LAYOUT[gt.k]; for (const [k, fr, w, h, hy] of (typeof lay === 'function' ? lay(gt.t || []) : lay) || []) {
      const s = sL + (sR - sL) * fr, isBox = k === 'box', f = isBox ? 0 : -0.62;
      if (isBox) { const b = []; box(b, ...P(s, hy, 0), w, h, 1.1, ux, uz); gFrame.push(...b); }
      else if (k !== 'limit') { const b = []; box(b, ...P(s, hy, -0.5), w, h, 0.1, ux, uz); gFrame.push(...b); }
      const c = P(s, hy, isBox ? -0.56 : f), hw = w / 2 - (isBox ? 0.05 : 0), hh = h / 2 - (isBox ? 0.05 : 0);
      const LB = [c[0] - ux * hw, c[1] - hh, c[2] - uz * hw], RB = [c[0] + ux * hw, c[1] - hh, c[2] + uz * hw], RT = [c[0] + ux * hw, c[1] + hh, c[2] + uz * hw], LT = [c[0] - ux * hw, c[1] + hh, c[2] - uz * hw];
      gPanels.push({ k, w, h, pos: [...LB, ...RB, ...RT, ...LB, ...RT, ...LT] });
    }
  }
  if (gFrame.length) {
    mesh(gFrame, 'osaka-gantry', lam({ color: 0xd3d6d8 }), scenery);
    const byK = new Map(); for (const p of gPanels) { if (!byK.has(p.k)) byK.set(p.k, { w: p.w, h: p.h, pos: [] }); byK.get(p.k).pos.push(...p.pos); }
    for (const [k, v] of byK) {
      const geo = new THREE.BufferGeometry(), n6 = v.pos.length / 18, uv = [];
      for (let q = 0; q < n6; q++) uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const tex = signTex(k, v.w, v.h);
      const mat = k.startsWith('board') ? new THREE.MeshBasicMaterial({ map: tex })   // 電光掲示板は自分で光る
        : new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: k === 'box' ? 0.08 : 0.22, transparent: k === 'limit', alphaTest: k === 'limit' ? 0.5 : 0 });   // 案内標識は夜も少し見える(反射材)
      const m = new THREE.Mesh(geo, mat); m.name = 'osaka-gantry-' + k; scenery.add(m);
    }
  }
  const concrete = lam({ color: 0xb9b8b2 });
  // 夜の霞(A): 1.25km 先は霞に隠れるので、その先の高架・線路・低いビルは描かない(高いビルの壁は霞をかけず、遠くの灯りを残す)
  const FAR_NIGHT = 1300;
  const parapet = mesh(wall, 'osaka-parapet', concrete, scenery, null, FAR_NIGHT);
  mesh(girder.concat(endFace), 'osaka-girder', lam({ color: 0x9c9b96 }), scenery, null, FAR_NIGHT);
  mesh(pier, 'osaka-pier', lam({ color: 0xa7a6a0 }), scenery, null, FAR_NIGHT);
  if (tunnelCeil.length) mesh(tunnelCeil, 'osaka-tunnel-ceiling', lam({ color: 0x55575a }), scenery);
  if (tunnelLamp.length) mesh(tunnelLamp, 'osaka-tunnel-lamp', new THREE.MeshBasicMaterial({ color: 0xfff1d6, side: THREE.DoubleSide }), scenery);
  if (tunnelPortal.length) mesh(tunnelPortal, 'osaka-tunnel-portal', concrete, scenery);
  if (railBed.length) {
    mesh(railBed, 'osaka-rail-bed', lam({ color: 0x7a5a3e, polygonOffset: true, polygonOffsetFactor: -0.8, polygonOffsetUnits: -0.8 }), scenery, null, FAR_NIGHT);
    mesh(railSide, 'osaka-rail-viaduct', lam({ color: 0xb3b1ab }), scenery, null, FAR_NIGHT);
    mesh(railPier, 'osaka-rail-pier', lam({ color: 0xa9a7a1 }), scenery, null, FAR_NIGHT);
  }
  if (tollRoof.length) {
    mesh(tollRoof, 'osaka-toll-roof', lam({ color: 0xf1f2ef }), scenery);
    mesh(tollBand, 'osaka-toll-band', lam({ color: 0x2f8a5a }), scenery);
    mesh(tollPost, 'osaka-toll-post', lam({ color: 0xd9dbd8 }), scenery);
  }
  let blocker = null;
  if (cones.length) {
    const coneGeo = new THREE.ConeGeometry(0.2, 0.7, 12).translate(0, 0.35, 0), bandGeo = new THREE.CylinderGeometry(0.115, 0.15, 0.14, 12, 1, true).translate(0, 0.38, 0);
    const baseGeo = new THREE.BoxGeometry(0.42, 0.04, 0.42).translate(0, 0.02, 0);
    for (const [geo, col] of [[coneGeo, 0xe8391f], [bandGeo, 0xf2f2ee], [baseGeo, 0xc82f1a]]) {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: col }), cones.length); im.name = 'osaka-cone';
      const mt = new THREE.Matrix4(); cones.forEach(([x, y, z], k) => im.setMatrixAt(k, mt.makeTranslation(x, y + (geo === bandGeo ? 0.001 : 0), z)));
      scenery.add(im);
    }
    blocker = mesh(blockers, 'osaka-blocker', new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }), scenery);   // 見えない当たりの板(コーンの間を抜けない)
  }

  // ---- 地面(高架の下の街。走れない) ----
  const xs = route.map((p) => p.x), zs = route.map((p) => p.z);
  const minX = Math.min(...xs) - 1500, maxX = Math.max(...xs) + 1500, minZ = Math.min(...zs) - 1500, maxZ = Math.max(...zs) + 1500;
  // 川(data.water: { o: 外周, h: [穴] })の所は地面に穴をあけ、6m 下に水面、ふちに護岸の壁(薄いグレー)
  const RIVER_DEPTH = 6;   // 川の水面は地面の 6m 下(橋のアーチが写真に近い高さになるように)
  const V2 = ([x, z]) => new THREE.Vector2(x, -z);   // ShapeGeometry を rotateX(-90°) すると (x, y) → (x, 0, -y)
  const outer = new THREE.Shape([V2([minX, minZ]), V2([maxX, minZ]), V2([maxX, maxZ]), V2([minX, maxZ])]);
  const waterShapes = [];
  for (const w of data.water || []) {
    outer.holes.push(new THREE.Path(w.o.map(V2)));
    for (const h of w.h || []) waterShapes.push(new THREE.Shape(h.map(V2)));   // 中の島(穴の中の陸)は地面として足す
    const ws = new THREE.Shape(w.o.map(V2)); ws.holes = (w.h || []).map((h) => new THREE.Path(h.map(V2))); w.shape = ws;
  }
  // 凹ませる所(data.pits: 大阪城の空堀): 地面に穴、深さ d の茶色の底と土の壁
  for (const pt of data.pits || []) outer.holes.push(new THREE.Path(pt.o.map(V2)));
  // トンネルの切り通し(路面が地面より下の所)は地面に穴。水に囲まれた陸(中の島)の中にある時は、その島の形に穴をあける
  for (const c of data.cuts || []) {
    const [cx, cz] = c.o[0];
    const isl = (data.water || []).flatMap((w) => w.h || []).findIndex((h) => inPF(cx, cz, h));
    if (isl >= 0) { const sh = waterShapes[isl]; if (sh) { sh.holes.push(new THREE.Path(c.o.map(V2))); continue; } }
    outer.holes.push(new THREE.Path(c.o.map(V2)));
  }
  if (data.pits?.length) {
    const pf = [], pw = [];
    for (const pt of data.pits) {
      const g = new THREE.ShapeGeometry(new THREE.Shape(pt.o.map(V2))).rotateX(-Math.PI / 2).translate(0, -pt.d, 0); g.toNonIndexed && pf.push(g);
      for (let k = 0; k < pt.o.length; k++) { const [x1, z1] = pt.o[k], [x2, z2] = pt.o[(k + 1) % pt.o.length]; pw.push(x1, -pt.d, z1, x2, -pt.d, z2, x2, 0, z2, x1, -pt.d, z1, x2, 0, z2, x1, 0, z1); }
    }
    for (const g of pf) { const m = new THREE.Mesh(g, lam({ color: 0xa47b4f, side: THREE.DoubleSide })); m.name = 'osaka-pit-floor'; scenery.add(m); }
    mesh(pw, 'osaka-pit-wall', lam({ color: 0x9a8f80 }), scenery);
  }
  // 橋(data.bridges: 塗られた形。st は写真を見て決めた形): 路面は地面と同じ高さ、川の上はアーチか桁、欄干、飾り
  const inPolyXZ = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const inWater = (x, z) => (data.water || []).some((w) => inPolyXZ(x, z, w.o) && !(w.h || []).some((h) => inPolyXZ(x, z, h)));
  const WL = -RIVER_DEPTH;   // 水面の高さ
  for (const br of data.bridges || []) {
    const O = br.o, st = br.st || {};
    const dg = new THREE.ShapeGeometry(new THREE.Shape(O.map(V2))).rotateX(-Math.PI / 2).translate(0, 0.03, 0);   // 道と同じ高さ
    const dm = new THREE.Mesh(dg, lam({ color: 0x45474a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));   // 道と同じ色 dm.name = 'osaka-bridge-deck'; scenery.add(dm);
    // 橋の向き(いちばん長い辺の向き)d と、それに直角な e。形を d にそって切って、両わきのふちの点を出す
    let d = br.dir ? { x: br.dir[0], z: br.dir[1] } : null;   // 橋の向き(橋の形を囲む細長い長方形の長い向き)
    if (!d) for (let k = 0; k < O.length; k++) { const a = O[k], b = O[(k + 1) % O.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!d || L > d.L) d = { L, x: (b[0] - a[0]) / L, z: (b[1] - a[1]) / L }; }
    const e = { x: -d.z, z: d.x };
    const cx = O.reduce((s, p) => s + p[0], 0) / O.length, cz = O.reduce((s, p) => s + p[1], 0) / O.length;
    const pr = O.map(([x, z]) => [(x - cx) * d.x + (z - cz) * d.z, (x - cx) * e.x + (z - cz) * e.z]);
    const s0 = Math.min(...pr.map((p) => p[0])) + 0.3, s1 = Math.max(...pr.map((p) => p[0])) - 0.3, K = Math.max(12, Math.round((s1 - s0) / 2));
    const W = (u, v, y) => [cx + d.x * u + e.x * v, y, cz + d.z * u + e.z * v];
    const S = [];   // 切り口ごと: { u, lo, hi(e の向きの両はし), water }
    for (let k = 0; k <= K; k++) {
      const u = s0 + (s1 - s0) * k / K, vs = [];
      for (let i = 0; i < pr.length; i++) { const a = pr[i], b = pr[(i + 1) % pr.length]; if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) vs.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); }
      if (vs.length < 2) continue;
      const lo = Math.min(...vs), hi = Math.max(...vs), mid = W(u, (lo + hi) / 2, 0);
      S.push({ u, lo, hi, water: inWater(mid[0], mid[2]) });
    }
    if (S.length < 2) continue;
    // 川の上の続き(アーチ・桁の区間)と、その中のアーチの区切り
    const runs = []; let r0 = null;
    S.forEach((q, i) => { if (q.water && r0 === null) r0 = i; if ((!q.water || i === S.length - 1) && r0 !== null) { runs.push([r0, q.water ? i : i - 1]); r0 = null; } });
    const bottom = S.map(() => -1.4);   // 橋の横の下のふち(アーチの線)
    const isArch = st.type === 'arch' || st.type === 'openarch';
    const springs = [];   // アーチの付け根(橋脚)の位置 u
    for (const [i0, i1] of runs) {
      const ua = S[Math.max(0, i0 - 1)].u, ub = S[Math.min(S.length - 1, i1 + 1)].u;
      if (isArch) {
        const n = st.n || 1;
        for (let k = 0; k <= n; k++) springs.push(ua + (ub - ua) * k / n);
        for (let i = Math.max(0, i0 - 1); i <= Math.min(S.length - 1, i1 + 1); i++) {
          const f = (S[i].u - ua) / (ub - ua) * n, s = f - Math.floor(f);
          bottom[i] = st.type === 'openarch' ? -1.2 : WL + (WL * -1 - 1.0) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, s))), 0.55);
        }
      } else for (let u = ua + (st.pier || 20); u < ub - 4; u += st.pier || 20) springs.push(u);
    }
    const fascia = [], soffit = [], rail = [], railDark = [], deco = [], decoDark = [], decoGreen = [], decoWhite = [];
    for (const side of [0, 1]) {
      const V = (q) => side ? q.hi : q.lo, out = side ? 1 : -1;
      for (let i = 0; i < S.length - 1; i++) {
        const a = S[i], b = S[i + 1];
        quad(fascia, W(a.u, V(a), bottom[i]), W(b.u, V(b), bottom[i + 1]), W(b.u, V(b), 0.03), W(a.u, V(a), 0.03));
      }
    }
    // 欄干: 元の道の形のふちのうち、両側とも川の上の辺(橋の横)だけ。岸に着く辺は開けて道へつなぐ
    const sgnArea = O.reduce((s, p, k) => { const q = O[(k + 1) % O.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    for (let k = 0; k < O.length; k++) {
      const a = O[k], b = O[(k + 1) % O.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, ix = -tz * sgnArea, iz = tx * sgnArea;   // i: 橋の内側の向き
      const STEP = Math.max(1, Math.ceil(L / 2));
      for (let m = 0; m < STEP; m++) {
        const f0 = m / STEP, f1 = (m + 1) / STEP, mx = a[0] + (b[0] - a[0]) * (f0 + f1) / 2, mz = a[1] + (b[1] - a[1]) * (f0 + f1) / 2;
        if (!inWater(mx - ix * 1.5, mz - iz * 1.5) || !inWater(mx + ix * 1.5, mz + iz * 1.5)) continue;   // 岸の上・岸に着く辺は欄干なし
        if (noRailAt(mx, mz)) continue;   // 利用者が消すように塗った・線を引いた所(道路をふさぐ欄干)
        const P0 = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], P1 = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
        const I0 = [P0[0] + ix * 0.35, P0[1] + iz * 0.35], I1 = [P1[0] + ix * 0.35, P1[1] + iz * 0.35];
        const Y = (p, y) => [p[0], y, p[1]];
        if (st.rail === 'open') {
          quad(rail, Y(I0, 1.05), Y(I1, 1.05), Y(I1, 1.2), Y(I0, 1.2)); quad(rail, Y(I0, 0.5), Y(I1, 0.5), Y(I1, 0.58), Y(I0, 0.58));
          box(rail, I0[0], 0.6, I0[1], 0.12, 1.2, 0.12, tx, tz);
        } else {
          quad(rail, Y(P0, 0.03), Y(P1, 0.03), Y(P1, 1.15), Y(P0, 1.15)); quad(rail, Y(I0, 0.03), Y(I1, 0.03), Y(I1, 1.15), Y(I0, 1.15));
          quad(rail, Y(P0, 1.15), Y(P1, 1.15), Y(I1, 1.15), Y(I0, 1.15));
          if (st.windows) { const c = [(P0[0] + P1[0]) / 2 - ix * 0.02, (P0[1] + P1[1]) / 2 - iz * 0.02], h = [tx * 0.35, tz * 0.35];
            quad(railDark, [c[0] - h[0], 0.35, c[1] - h[1]], [c[0] + h[0], 0.35, c[1] + h[1]], [c[0] + h[0], 0.85, c[1] + h[1]], [c[0] - h[0], 0.85, c[1] - h[1]]); }
        }
      }
    }
    for (let i = 0; i < S.length - 1; i++) {   // 橋の裏(アーチの内側)
      const a = S[i], b = S[i + 1];
      quad(soffit, W(a.u, a.lo, bottom[i]), W(b.u, b.lo, bottom[i + 1]), W(b.u, b.hi, bottom[i + 1]), W(a.u, a.hi, bottom[i]));
    }
    const at = (u) => { let best = S[0]; for (const q of S) if (Math.abs(q.u - u) < Math.abs(best.u - u)) best = q; return best; };
    // 橋脚(アーチの付け根・桁の下)
    for (const u of springs) {
      const q = at(u), w = q.hi - q.lo, c = (q.hi + q.lo) / 2, [x, , z] = W(u, c, 0);
      if (!inWater(x, z)) continue;
      const top = isArch ? WL + 0.8 : -1.4;
      box(isArch ? fascia : decoDark, x, (WL - 0.5 + top) / 2, z, isArch ? 3.2 : 1.6, top - WL + 0.5, w + (isArch ? 1.2 : -1), d.x, d.z);
      if (!isArch) box(decoDark, x, -1.5, z, 1.8, 0.4, w - 0.5, d.x, d.z);
    }
    if (st.type === 'openarch') {   // 天神橋: 白い鉄のアーチ(両わき)と、アーチと桁の間の縦の柱
      for (const [i0, i1] of runs) {
        const ua = S[Math.max(0, i0 - 1)].u, ub = S[Math.min(S.length - 1, i1 + 1)].u, M = 16;
        for (const side of [0, 1]) for (let k = 0; k < M; k++) {
          const t0 = k / M, t1 = (k + 1) / M, y = (t) => WL + 0.2 + (-WL - 1.8) * Math.sin(Math.PI * t);
          const qa = at(ua + (ub - ua) * t0), qb = at(ua + (ub - ua) * t1), va = side ? qa.hi - 1 : qa.lo + 1, vb = side ? qb.hi - 1 : qb.lo + 1;
          const A = W(ua + (ub - ua) * t0, va, y(t0)), B = W(ua + (ub - ua) * t1, vb, y(t1));
          quad(decoWhite, [A[0], A[1] - 0.45, A[2]], [B[0], B[1] - 0.45, B[2]], B, A);
          if (k % 2 === 0 && k) box(decoWhite, A[0], (A[1] - 1.2) / 2 + 0.0, A[2], 0.25, Math.max(0.1, -1.2 - A[1]), 0.25, d.x, d.z);
        }
      }
    }
    // 飾り(両はしの 4 すみ)
    const ends = [S[0], S[S.length - 1]];
    const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const noDeco = (x, z) => (data.noDeco || []).some((P) => inP(P, x, z) || P.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2));   // 利用者が消すように塗った所(通り道に立っていた飾り)
    for (const q of ends) for (const side of [0, 1]) {
      const v = side ? q.hi - 0.6 : q.lo + 0.6, [x, , z] = W(q.u, v, 0);
      if (noDeco(x, z)) continue;
      if (st.deco === 'lantern') {   // 淀屋橋: 石の塔に灯籠
        box(fascia, x, 2.3, z, 1.7, 4.6, 1.7, d.x, d.z); box(decoDark, x, 5.2, z, 1.0, 1.2, 1.0, d.x, d.z); box(fascia, x, 6.0, z, 1.5, 0.4, 1.5, d.x, d.z);
      } else if (st.deco === 'lion') {   // 難波橋: ライオン像の台と像、灯籠の塔
        box(deco, x, 0.9, z, 2.6, 1.8, 1.6, d.x, d.z); box(deco, x, 2.4, z, 1.0, 1.4, 1.9, d.x, d.z); box(deco, x + d.x * 0.0, 3.4, z, 1.1, 1.0, 0.9, d.x, d.z);
        const [x2, , z2] = W(q.u + (q === S[0] ? 4 : -4), v, 0); if (!noDeco(x2, z2)) { box(deco, x2, 3, z2, 1.3, 6, 1.3, d.x, d.z); box(deco, x2, 6.4, z2, 0.9, 0.9, 0.9, d.x, d.z); }
      }
    }
    if (st.deco === 'lion' || st.deco === 'lamp') {   // 街灯(難波橋は緑の柱に白い玉、栴檀木橋は灰色の柱)
      for (let u = S[0].u + 10; u < S[S.length - 1].u - 6; u += 18) for (const side of [0, 1]) {
        const q = at(u), [x, , z] = W(u, side ? q.hi - 0.6 : q.lo + 0.6, 0);
        if (noDeco(x, z)) continue;
        box(st.deco === 'lion' ? decoGreen : decoDark, x, 2.4, z, 0.18, 4.8, 0.18, d.x, d.z);
        for (const o of (st.deco === 'lion' ? [-0.45, 0, 0.45] : [0])) box(decoWhite, x + d.x * o, 5.0 + (o ? 0 : 0.35), z + d.z * o, 0.45, 0.45, 0.45, d.x, d.z);
      }
    }
    if (st.deco === 'pylon') {   // 天神橋: 島の上の白い塔(橋のまん中の片わき)
      const q = at((S[0].u + S[S.length - 1].u) / 2), [x, , z] = W(q.u, q.hi + 2.5, 0);
      for (let k = 0; k < 6; k++) box(decoWhite, x, 2 + k * 4, z, 1.6 - k * 0.22, 4, 1.6 - k * 0.22, d.x, d.z);
    }
    const nm = 'osaka-bridge-';
    mesh(fascia, nm + 'side', lam({ color: st.fascia ?? 0xa8a49b }), scenery);
    mesh(soffit, nm + 'under', lam({ color: new THREE.Color(st.fascia ?? 0xa8a49b).multiplyScalar(0.6) }), scenery);
    if (rail.length) mesh(rail, nm + 'rail', lam({ color: st.railc ?? 0xb0b0b0 }), scenery);
    if (railDark.length) mesh(railDark, nm + 'rail-window', lam({ color: 0x3a3a38 }), scenery);
    if (deco.length) mesh(deco, nm + 'deco', lam({ color: 0xb7b0a2 }), scenery);
    if (decoDark.length) mesh(decoDark, nm + 'deco-dark', lam({ color: 0x55585c }), scenery);
    if (decoGreen.length) mesh(decoGreen, nm + 'deco-green', lam({ color: 0x3d6e52 }), scenery);
    if (decoWhite.length) mesh(decoWhite, nm + 'deco-white', lam({ color: 0xf2f2ee }), scenery);
  }
  // 湾岸線: 地面(data.land)と水面(data.waterTiles)は 300m 四方に切った形でもらう(大きな形を三角に分けると、はみ出す三角が出るため)
  const tileShapes = (L) => L.map((t) => { const sh = new THREE.Shape(t.o.map(V2)); for (const h of t.h || []) sh.holes.push(new THREE.Path(h.map(V2))); return sh; });
  const groundGeo = new THREE.ShapeGeometry(data.land ? tileShapes(data.land) : [outer, ...waterShapes]).rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, lam({ name: 'GunmaGrass', color: 0x6b6d70, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  ground.name = 'OsakaGround';
  if (data.water?.length) {
    const wg = new THREE.ShapeGeometry(data.waterTiles ? tileShapes(data.waterTiles) : data.water.map((w) => w.shape)).rotateX(-Math.PI / 2).translate(0, -RIVER_DEPTH, 0);
    const wm = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: 0x3e6878, side: THREE.DoubleSide })); wm.name = 'osaka-river'; scenery.add(wm);
    const bank = [];
    for (const w of data.water) for (const ringPts of [w.o, ...(w.h || [])]) for (let k = 0; k < ringPts.length; k++) {
      const [x1, z1] = ringPts[k], [x2, z2] = ringPts[(k + 1) % ringPts.length];
      bank.push(x1, -RIVER_DEPTH - 0.2, z1, x2, -RIVER_DEPTH - 0.2, z2, x2, 0, z2, x1, -RIVER_DEPTH - 0.2, z1, x2, 0, z2, x1, 0, z1);
    }
    mesh(bank, 'osaka-river-bank', lam({ color: 0xc9cbcc }), scenery);   // 岸壁は薄いグレー
  }

  // ---- 建物(PLATEAU、16m 以上)。窓の模様は壁の uv(横 3m・縦 3.6m で 1 つ) ----
  const winTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#5d6a78'; g.fillRect(8, 14, 48, 30);   // 白い壁に窓 1 つ
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  // 壁の見た目(b.s): 0 窓あり、1 窓なし(階の境の細い線だけ)、2 ガラス張り(青みのガラスに細い枠)
  const plainTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#e2e2e2'; g.fillRect(0, 60, 64, 4);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const glassTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, '#9fb7cc'); gr.addColorStop(1, '#6f8aa3'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#d8e0e6'; g.fillRect(0, 60, 64, 4); g.fillRect(31, 0, 2, 64);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const BLDG_GRAY = 0x55585c;   // ビルの色(濃いグレー。利用者の指示)
  const PAL = [0xd3d5d7, 0xc7c9cc, 0xb8bcc2, 0xdcdedf, 0xa9b4bf, 0xcdd0d3, 0x9aa5ad, 0xd7d9db];   // 薄いグレーが中心(クリーム色はやめた。色を塗り分けたビルは b.c)
  const GPAL = [0xffffff, 0xe6eef5, 0xcfd9e2, 0xf2f2f2];   // ガラス張りの色の幅(模様にかける)
  const WS = [0, 1, 2, 3, 4, 5].map(() => ({ v: [], c: [], u: [], l: [] }));   // l: 夜の灯り(種類 L、ビルごとの乱数)   // 見た目ごとの壁(0〜2: 高い建物、3〜5: 40m 未満の建物 = 遠くでは描かない)
  const rvL = [], rcL = [];
  const topRow = (y) => 8 * Math.max(0, Math.floor(y / 3.6 - 0.78));   // 最上階(窓がまるごと入る、いちばん上の段)の番号。灯りの種類 L(0〜5)といっしょに 1 つの数に入れる
  const wv = WS[0].v, wc = WS[0].c, wu = WS[0].u, rv = [], rc = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const b of data.buildings || []) {
    let P = b.p; if (P.length < 3) continue;
    // 向きをそろえる(外から見て反時計回り)
    let area = 0; for (let k = 0; k < P.length; k++) { const [x1, z1] = P[k], [x2, z2] = P[(k + 1) % P.length]; area += x1 * z2 - x2 * z1; }
    const rev = area < 0; if (rev) P = P.slice().reverse();
    const hid = b.x ? new Set(b.x) : null, nP = P.length;   // b.x: 本コースから絶対に見えない壁(元の順の辺の番号。tools/osaka/hidden_faces.py)
    const st = 1, low = b.h < 40, W = WS[st + (low ? 3 : 0)], RV = low ? rvL : rv, RC = low ? rcL : rc;   // 窓・ガラス張りはなし(すべてベタ塗り。利用者の指示)
    const y0 = Math.min(b.g || 0, 0) - 0.5, y1 = (b.g || 0) + b.h, col = new THREE.Color(BLDG_GRAY).multiplyScalar(0.94 + rnd() * 0.12);   // ビルはすべて濃いグレー(利用者の指示)
    let u0 = 0; const litSeed = Math.floor(rnd() * 97);   // ビルごとの乱数(整数)
    for (let k = 0; k < P.length; k++) {
      const [x1, z1] = P[k], [x2, z2] = P[(k + 1) % P.length], L = Math.hypot(x2 - x1, z2 - z1), u1 = u0 + L / 3;
      if (hid && hid.has(rev ? (2 * nP - 2 - k) % nP : k)) { u0 = u1; continue; }   // 見えない壁は作らない
      W.v.push(x1, y0, z1, x2, y0, z2, x2, y1, z2, x1, y0, z1, x2, y1, z2, x1, y1, z1);
      W.u.push(u0, y0 / 3.6, u1, y0 / 3.6, u1, y1 / 3.6, u0, y0 / 3.6, u1, y1 / 3.6, u0, y1 / 3.6);
      for (let r = 0; r < 6; r++) { W.c.push(col.r, col.g, col.b); W.l.push((b.L || 0) + topRow(y1), litSeed); }
      u0 = u1;
    }
    const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
    const rcol = col.clone().multiplyScalar(0.85);   // b.rc: 屋上の色(阪急の土台の緑地など)
    if ((y1 <= 26 || b.rc != null) && !b.xr) for (const t of tris) for (const k of t) { RV.push(P[k][0], y1, P[k][1]); RC.push(rcol.r, rcol.g, rcol.b); }   // 高架(路面から見る高さ約 25m)より高いビルの屋上は見えないので描かない(E)。阪急の緑の屋上は残す
  }
  // 名のある高層ビル(data.landmarks): 詳しい形(PLATEAU LOD2)の壁(w: 窓の模様)と屋根など(r)の面。k: 濃い色の帯、c: 壁の色(あべのハルカスは写真を見て作った形)
  const flatTris = (poly) => {   // 3 次元の平らな多角形を三角形に分ける(いちばん広く見える向きに映して分ける)
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), l = Math.hypot(nx, ny, nz) || 1;
    const to2 = ax >= ay && ax >= az ? (p) => new THREE.Vector2(p[1], p[2]) : ay >= az ? (p) => new THREE.Vector2(p[0], p[2]) : (p) => new THREE.Vector2(p[0], p[1]);
    return { tris: THREE.ShapeUtils.triangulateShape(poly.map(to2), []), n: [nx / l, ny / l, nz / l] };
  };
  // 文字の看板(通天閣の HITACHI など): 濃い色の板に白い字を縦書き。角は 見る人から見て 左下・右下・右上・左上
  for (const sg of (data.landmarks || []).flatMap((l) => l.parts || []).filter((p) => p.sign).map((p) => p.sign)) {
    if (typeof document === 'undefined') break;
    // 字は立てたまま上から下へ 1 字ずつ積む(H / I / T / A / C / H / I。利用者の指示)
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 1024; const g = cv.getContext('2d');
    g.fillStyle = '#2b3038'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#ffffff'; g.font = 'bold 100px Arial, Helvetica, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
    const n = sg.text.length, step = (cv.height - 60) / n;   // 字を板いっぱいに等しく並べる
    for (let k = 0; k < n; k++) g.fillText(sg.text[k], cv.width / 2, 30 + step * (k + 0.5) + 4);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    const pos = [], uv = [];
    for (const [bl, br, tr, tl] of sg.quads) {   // 字の頭が上
      pos.push(...bl, ...br, ...tr, ...bl, ...tr, ...tl); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
    const sgGeo = new THREE.BufferGeometry(); sgGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sgGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const sm = new THREE.Mesh(sgGeo, new THREE.MeshBasicMaterial({ map: tex, color: 0xe8e8e8 })); sm.name = 'osaka-sign'; scenery.add(sm);   // 表だけ(反対側の看板の裏が透けて、裏返しの字に見えないように)
  }
  const NOT_BLDG = /天守閣|櫓|通天閣|中央公会堂/;   // 元の色のまま(中央公会堂: 赤れんがと緑の屋根。利用者の写真)
  const glowV = [], glowC = [];   // 夜に光る形(通天閣の照明など。part.glow: 光る色)
  const TOWER_GLOW_A = new THREE.Color(0xb89cf0), TOWER_GLOW_B = new THREE.Color(0x3fe6d6), towerGlow = TOWER_GLOW_A.clone();   // 通天閣の光: 薄紫 と 水緑色
  const frV = [], frU = [], frS = [], frC = [], frT = [];   // 辺だけ光る形(面は黒)
  const liV = [], liC = [];   // 決まった所が光る窓(part.lights: [{c: 色, q: 四角の 4 つの角}]。大証ビルの窓など、利用者の絵のとおり)
  for (const lm of (data.landmarks || []).flatMap((l) => (l.parts || [l]).map((p) => (NOT_BLDG.test(l.name) ? { ...p, _keep: true } : p))).filter((p) => !p.sign)) {   // parts: 色ごとに分けた手作りの形(tools/osaka/handmade.py)
    if (lm.lights) {
      for (const { c, q } of lm.lights) { const lc = new THREE.Color(c); for (const k of [0, 1, 2, 0, 2, 3]) { liV.push(...q[k]); liC.push(lc.r, lc.g, lc.b); } }
      if (!lm.w?.length && !lm.r?.length) continue;
    }
    if (lm.glow != null) {
      const gc = new THREE.Color(lm.glow);
      if (lm.rc == null) {   // 鉄骨: 光る色のまま
        for (const poly of [...lm.w, ...(lm.r || [])]) { const { tris } = flatTris(poly); for (const t of tris) for (const k of t) { glowV.push(...poly[k]); glowC.push(gc.r, gc.g, gc.b); } }
        continue;
      }
      // 建物・展望台: 面は黒、辺だけ光る線。土台は窓のような縦横の線、展望台は黒い縁のオレンジの窓(利用者の写真)
      const sty = lm.glow === 0x5ec8ec ? 1 : 2;
      for (const poly of lm.w) {
        const { tris } = flatTris(poly), a = poly[0], b = poly[1], hx = b[0] - a[0], hz = b[2] - a[2], L = Math.hypot(hx, hz) || 1;
        const ys = poly.map((q) => q[1]), y0 = Math.min(...ys), H = Math.max(...ys) - y0;
        const st2 = sty === 2 ? (y0 < 94.5 ? 2 : 3) : sty;   // 展望台(86〜95m)は縁と横の光る帯。最上部(95m より上)は黒に縁の線だけ、窓の光なし(利用者の写真)
        for (const t of tris) for (const k of t) { const q = poly[k]; frV.push(...q); frU.push(((q[0] - a[0]) * hx + (q[2] - a[2]) * hz) / L, q[1] - y0); frS.push(L, H); frC.push(gc.r, gc.g, gc.b); frT.push(st2); }
      }
      for (const poly of lm.r || []) { const { tris } = flatTris(poly); for (const t of tris) for (const k of t) { frV.push(...poly[k]); frU.push(0, 0); frS.push(0, 0); frC.push(0, 0, 0); frT.push(0); } }   // ふた: 黒
      continue;
    }
    const keepColor = lm._keep;   // 大阪城・通天閣など、ビルでない物は元の色
    const col = keepColor ? new THREE.Color(lm.c ?? 0xdcdde0) : new THREE.Color(BLDG_GRAY).multiplyScalar(0.94 + rnd() * 0.12), rcol = keepColor ? (lm.rc != null ? new THREE.Color(lm.rc) : col.clone().multiplyScalar(0.82)) : col.clone().multiplyScalar(0.85), kcol = new THREE.Color(0x4a5258);
    for (const poly of lm.k || []) { const { tris } = flatTris(poly); for (const t of tris) for (const k of t) { rv.push(...poly[k]); rc.push(kcol.r, kcol.g, kcol.b); } }   // 濃い色の帯(窓なし)
    const xw = lm.xw ? new Set(lm.xw) : null, xr = lm.xr ? new Set(lm.xr) : null;   // 見えない面・底面(tools/osaka/hidden_faces.py)
    const floatOut = (poly) => { const cx = poly.reduce((a, q) => a + q[0], 0) / poly.length, cz = poly.reduce((a, q) => a + q[2], 0) / poly.length; return (data.floatRemove || []).some((F) => inPF(cx, cz, F)); };   // 利用者が塗った、宙に浮いた残りの面
    for (const [pi, poly] of lm.w.entries()) {
      if (xw?.has(pi) || floatOut(poly)) continue;
      const { tris, n } = flatTris(poly), hl = Math.hypot(n[0], n[2]) || 1, tx = -n[2] / hl, tz = n[0] / hl;   // 壁の横の向き(窓を横に並べる)
      const Wt = lm._keep ? WS[0] : WS[1], lmSeed = lm._seed ?? (lm._seed = Math.floor(rnd() * 97));   // 城・塔は元のまま(窓の模様の壁は城では使わない)   // 窓はなし(大阪は夕方・夜・夜明けだけで、ビルは常に薄暗い。利用者の指示)
      const lit = (lm.L || 0) + topRow(Math.max(...poly.map((q) => q[1])));
      for (const t of tris) for (const k of t) { const [x, y, z] = poly[k]; Wt.v.push(x, y, z); Wt.u.push((x * tx + z * tz) / 3, y / 3.6); Wt.c.push(col.r, col.g, col.b); Wt.l.push(lit, lmSeed); }
    }
    for (const [pi, poly] of lm.r.entries()) { if (xr?.has(pi) || floatOut(poly)) continue; const { tris } = flatTris(poly); for (const t of tris) for (const k of t) { rv.push(...poly[k]); rc.push(rcol.r, rcol.g, rcol.b); } }
  }
  if (liV.length) { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(liV, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(liC, 3));
    const lmh = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); lmh.name = 'osaka-landmark-lights'; scenery.add(lmh); }
  if (glowV.length) { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glowV, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(glowC, 3));
    const gm = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: towerGlow, side: THREE.DoubleSide, fog: false })); gm.name = 'osaka-landmark-glow'; scenery.add(gm);
    gm.onBeforeRender = () => { towerGlow.copy(Math.floor(performance.now() / 3000) % 2 ? TOWER_GLOW_B : TOWER_GLOW_A); gm.material.color.copy(towerGlow); };   // 3 秒ごとに薄紫と水緑色を入れかえる(利用者の指示)
  }
  if (frV.length) {
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(frV, 3)); fg.setAttribute('fuv', new THREE.Float32BufferAttribute(frU, 2));
    fg.setAttribute('fsz', new THREE.Float32BufferAttribute(frS, 2)); fg.setAttribute('fcol', new THREE.Float32BufferAttribute(frC, 3)); fg.setAttribute('fsty', new THREE.Float32BufferAttribute(frT, 1));
    const fm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { orange: { value: new THREE.Color(0xffa21a) }, glowCol: { value: towerGlow } },
      vertexShader: `attribute vec2 fuv; attribute vec2 fsz; attribute vec3 fcol; attribute float fsty; varying vec2 vU; varying vec2 vS; varying vec3 vC; varying float vT;
        void main() { vU = fuv; vS = fsz; vC = fcol; vT = fsty; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 orange; uniform vec3 glowCol; varying vec2 vU; varying vec2 vS; varying vec3 vC; varying float vT;
        void main() {
          vec3 c = vec3(0.0);
          if (vT > 0.5) {
            float lw = 0.28, u = vU.x, v = vU.y, L = vS.x, H = vS.y;
            bool edge = u < lw || u > L - lw || v < lw || v > H - lw;
            if (edge) c = glowCol;
            else if (vT < 1.5) {   // 土台: 窓のような縦横の線
              float nu = max(1.0, floor(L / 2.2 + 0.5)), nv = max(1.0, floor(H / 1.8 + 0.5));
              float fu = fract(u / L * nu), fv = fract(v / H * nv), wu = 0.07 * nu / L * 2.2, wv = 0.07 * nv / H * 1.8;
              if (fu < wu || fu > 1.0 - wu || fv < wv || fv > 1.0 - wv) c = glowCol * 0.85;
            } else if (vT < 2.5) {   // 展望台: 横に光る帯(写真のように)
              if (abs(v - H * 0.5) < 0.22) c = glowCol;
            }
          }
          gl_FragColor = vec4(c, 1.0);
          #include <encodings_fragment>
        }` });
    const fmh = new THREE.Mesh(fg, fm); fmh.name = 'osaka-landmark-frame'; scenery.add(fmh);
  }
  {
    // 夜の灯り: 壁の uv(横 3m・縦 3.6m ごとに 1 つの窓)から窓の場所を決め、灯りの種類(lit.x)と乱数(lit.y)で点ける窓を選ぶ。
    // 1 フロアごと全部 / 2 窓がまばら / 3 フロアの 3 分の 1 / 4 遠くの大きなビルのまばら(少なめ) / 5 2 フロアだけ全部。光る色は照明に関係なく足す
    const litShader = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lit; varying vec2 vLit; varying vec2 vWinUv; varying vec3 vWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vWinUv = uv; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vLit; varying vec2 vWinUv; varying vec3 vWPos;
        float lh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float top = floor((vLit.x + 0.5) / 8.0), L = floor(vLit.x + 0.5) - 8.0 * top, sd = floor(vLit.y + 0.5); vec2 c = floor(vWinUv), f = fract(vWinUv);   // sd: ビルごとの乱数(整数に戻して、画面の点ごとのずれで窓の中が点々にならないように)
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.28, f.y) * step(f.y, 0.78);
          float fl = lh(vec3(c.y, sd, 1.7)), wn = lh(vec3(c.x, c.y, sd));
          float rate = 0.10 + 0.10 * fract(sd * 0.6180339);   // 点く窓の割合: ビルごとに 10〜20%(利用者の指示)
          float on = 0.0;
          if (L > 0.5 && L < 1.5) {                                                       // フロアごと全部(半分のフロアは、ひとつの面だけ。利用者の指示)
            on = step(fl, rate);
            if (on > 0.5 && lh(vec3(c.y, sd, 4.1)) < 0.5) {
              vec3 wn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
              float bin = mod(floor((atan(wn.z, wn.x) + 3.14159265) / 1.5707963 + fract(sd * 0.137)), 4.0);   // 面の向き(4 つに分ける。ビルごとに少しずらす)
              on *= step(abs(bin - floor(lh(vec3(c.y, sd, 7.3)) * 4.0)), 0.5);
            }
          }
          else if (L > 1.5 && L < 2.5) on = step(wn, rate * 0.5);                        // 窓がまばら(半分の量)
          else if (L > 2.5 && L < 3.5) on = step(fl, rate * 3.0) * step(mod(c.x + floor(fl * 40.0), 9.0), 2.5);   // フロアの 3 分の 1
          else if (L > 3.5 && L < 4.5) on = step(wn, rate);                             // 遠くの大きなビルのまばら
          else if (L > 4.5) { float A = 3.0 + mod(sd, 5.0), B = A + 2.0 + mod(sd * 3.0, 3.0); on = (abs(c.y - A) < 0.5 || abs(c.y - B) < 0.5) ? 1.0 : 0.0; }   // 2 フロアだけ全部(利用者の指示: 大阪市役所)
          on *= step(1.0, c.y) * step(c.y, top - 0.5) * win;                                                   // 1 階より上で、最上階より下の窓だけ(最上階は点けない。利用者の指示)
          vec3 lc = fract(sd * 0.3819660 + 0.11) < 0.2 ? vec3(1.0, 0.8, 0.52) : vec3(0.95, 0.97, 1.0);   // 色はビルごと: 白 8 割・暖色 2 割
          ${opt.real ? `
          float roomy = lh(vec3(c.x, c.y, sd + 3.3)); lc *= mix(0.30, 1.0, roomy * roomy) * mix(0.62, 1.0, smoothstep(0.28, 0.72, f.y));   // 部屋ごとの明るさの差と、天井側が明るい室内
          totalEmissiveRadiance += (1.0 - win) * diffuseColor.rgb * vec3(1.0, 0.72, 0.46) * 0.24 * exp(-max(0.0, vWPos.y - 2.0) / 16.0);   // 通りの明かりが、ビルの足元を照らす` : ''}
          totalEmissiveRadiance += on * lc * 0.9;
        }`);
    };
    const wallMats = [winTex, plainTex, glassTex].map((tex) => { const m = lam({ map: tex, vertexColors: true }); m.onBeforeCompile = litShader; return m; });
    const wallMatsTall = [winTex, plainTex, glassTex].map((tex) => { const m = lam({ map: tex, vertexColors: true, fog: false }); m.onBeforeCompile = litShader; return m; });   // 高いビルは霞をかけない(遠くの灯りの街並み)
    WS.forEach((W, k) => {
      if (!W.v.length) return;
      tiled({ position: W.v, color: W.c, uv: W.u, lit: W.l }, ['osaka-building-walls', 'osaka-building-walls-plain', 'osaka-building-walls-glass'][k % 3], k >= 3 ? wallMats[k % 3] : wallMatsTall[k % 3], scenery, k >= 3 ? FAR_NIGHT : 0);   // 40m 未満の建物は霞の先(1.3km)を描かない
    });
    if (rvL.length) mesh(rvL, 'osaka-building-roofs', lam({ vertexColors: true }), scenery, rcL, FAR_NIGHT);
    mesh(rv, 'osaka-building-roofs', lam({ vertexColors: true }), scenery, rc);
  }

  // ---- 地面の道(PLATEAU 道路の形)。地面より少し上に描くだけ(走る高さは地面と同じ 0) ----
  if (data.streets?.length) {
    const shapes = data.streets.map((w) => { const sh = new THREE.Shape(w.o.map(V2)); sh.holes = (w.h || []).map((h) => new THREE.Path(h.map(V2))); return sh; });
    const sg = new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
    const sm = new THREE.Mesh(sg, lam({ color: 0x45474a, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); sm.name = 'osaka-street'; scenery.add(sm);
  }

  // ---- 絵の看板(data.picSigns: 利用者の絵をそのまま貼る)。a→b の下の辺に立てる板。夜も見えるように自分で光る(少し暗め)。裏と枠は濃い灰色 ----
  for (const sg of (typeof document === 'undefined' ? [] : data.picSigns || [])) {
    const [ax, az] = sg.a, [bx, bz] = sg.b, w = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, y = sg.y0 + sg.h / 2;
    const tex = new THREE.TextureLoader().load(sg.img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, sg.h), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));   // 絵を枠より手前に描く
    const ang = Math.atan2(bx - ax, bz - az);   // 板の横の向き a→b
    face.position.set(mx, y, mz); face.rotation.y = ang - Math.PI / 2; face.name = 'osaka-picture-sign'; scenery.add(face);
    if (sg.img2) {   // 2 枚の絵を sg.blink 秒おきに入れかえる(利用者の指示)
      const tex2 = new THREE.TextureLoader().load(sg.img2); tex2.colorSpace = THREE.SRGBColorSpace; tex2.anisotropy = 4;
      face.onBeforeRender = () => { const t = Math.floor(performance.now() / 1000 / sg.blink) % 2 ? tex2 : tex; if (face.material.map !== t) { face.material.map = t; } };
    }
    const nx = -(bz - az) / w, nz = (bx - ax) / w;   // 表の向き
    const back = []; box(back, mx - nx * 0.5, y, mz - nz * 0.5, w + 0.4, sg.h + 0.4, 0.45, (bx - ax) / w, (bz - az) / w);   // 枠の前の面を絵の 27cm 後ろに(近すぎると遠くから見て枠が絵の上にちらつく)
    box(back, mx - nx * 0.6, sg.y0 / 2, mz - nz * 0.6, 0.6, sg.y0, 0.6, (bx - ax) / w, (bz - az) / w);   // 支え
    mesh(back, 'osaka-picture-sign-frame', lam({ color: 0x2c2e31 }), scenery);
  }
  // ---- 足した道(data.roadAdd: 利用者が塗った形のまま。緑地・地面の道の上に塗る) ----
  if (data.roadAdd?.length) {
    const g = new THREE.ShapeGeometry(data.roadAdd.map((o) => new THREE.Shape(o.map(V2)))).rotateX(-Math.PI / 2).translate(0, 0.04, 0);
    const m = new THREE.Mesh(g, lam({ color: 0x45474a, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.name = 'osaka-road-add'; scenery.add(m);
  }
  // ---- 細い橋(data.footbridges: 塗った形のまま)。床は地面の高さ、厚さ 0.9m の横の面、長い 2 辺に柱と手すり ----
  for (const O of data.footbridges || []) {
    const top = 0.05, bot = -0.9, deck = [], side = [], rl = [];
    const g = new THREE.ShapeGeometry(new THREE.Shape(O.map(V2))).rotateX(-Math.PI / 2).translate(0, top, 0);
    const dm = new THREE.Mesh(g, lam({ color: 0x55575a, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); dm.name = 'osaka-footbridge-deck'; scenery.add(dm);
    const gb = new THREE.ShapeGeometry(new THREE.Shape(O.map(V2))).rotateX(-Math.PI / 2).translate(0, bot, 0);
    deck.push(...gb.toNonIndexed().attributes.position.array);   // 床の裏
    const E = O.map((a, k) => { const b = O[(k + 1) % O.length]; return { a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
    for (const { a, b } of E) quad(side, [a[0], bot, a[1]], [b[0], bot, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]);
    const cx = O.reduce((s2, p) => s2 + p[0], 0) / O.length, cz = O.reduce((s2, p) => s2 + p[1], 0) / O.length;
    const longE = [...E].sort((p, q) => q.L - p.L).slice(0, 2);   // 長い 2 辺 = 橋の両わき
    for (const { a, b, L } of longE) {
      let ix = -(b[1] - a[1]) / L, iz = (b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if ((cx - mx) * ix + (cz - mz) * iz < 0) { ix = -ix; iz = -iz; }   // 内向き
      const P0 = [a[0] + ix * 0.15, a[1] + iz * 0.15], P1 = [b[0] + ix * 0.15, b[1] + iz * 0.15], n = Math.max(2, Math.round(L / 2.5));
      for (let k = 0; k <= n; k++) { const t = k / n, x = P0[0] + (P1[0] - P0[0]) * t, z = P0[1] + (P1[1] - P0[1]) * t; box(rl, x, top + 0.55, z, 0.1, 1.1, 0.1, (b[0] - a[0]) / L, (b[1] - a[1]) / L); }
      box(rl, (P0[0] + P1[0]) / 2, top + 1.1, (P0[1] + P1[1]) / 2, L, 0.08, 0.12, (b[0] - a[0]) / L, (b[1] - a[1]) / L);   // 手すり
      box(rl, (P0[0] + P1[0]) / 2, top + 0.55, (P0[1] + P1[1]) / 2, L, 0.05, 0.06, (b[0] - a[0]) / L, (b[1] - a[1]) / L);   // 中の横棒
    }
    mesh(side.concat(deck), 'osaka-footbridge-side', lam({ color: 0xb9b6ad }), scenery);
    mesh(rl, 'osaka-footbridge-rail', lam({ color: 0x8a8f94 }), scenery);
  }

  // ---- 緑地(公園・芝生は明るい緑、林・森は濃い緑)。地面の道より下に塗る ----
  for (const [kind, color] of [['grass', 0x7f9f5c], ['wood', 0x587a41]]) {
    const ws = (data.green || []).filter((w) => w.k === kind);
    if (!ws.length) continue;
    const shapes = ws.map((w) => { const sh = new THREE.Shape(w.o.map(V2)); sh.holes = (w.h || []).map((h) => new THREE.Path(h.map(V2))); return sh; });
    const gg = new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2).translate(0, 0.015, 0);
    const gm = new THREE.Mesh(gg, lam({ color, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 })); gm.name = 'osaka-green-' + kind; scenery.add(gm);
  }

  // ---- 街路樹(data.trees: [x, z, 高さ, 葉の幅]。利用者が黄緑で塗った所)。こんもりした木の絵を、十字に組んだ 2 枚の板に貼る(2D。道から見えればいい) ----
  if (data.trees?.length && typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
    let sd = 7; const rn = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#4a3626'; g.fillRect(121, 150, 14, 106);   // 幹
    g.strokeStyle = '#4a3626'; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 175); g.lineTo(95, 135); g.moveTo(128, 165); g.lineTo(160, 128); g.stroke();   // 枝
    const blobs = [];
    for (let k = 0; k < 70; k++) { const t = rn() * Math.PI * 2, q = Math.sqrt(rn()); blobs.push([128 + Math.cos(t) * q * 92, 98 + Math.sin(t) * q * 72, 16 + rn() * 20]); }
    blobs.sort((a, b) => (a[0] - a[1]) - (b[0] - b[1]));   // 右下(影)から左上(光)へ
    for (const [x, y, r] of blobs) {
      const lit = Math.max(0, Math.min(1, 0.55 - (x - 128) / 260 - (y - 98) / 200 + (rn() - 0.5) * 0.25));
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      gr.addColorStop(0, `rgb(${Math.round(70 + 60 * lit)},${Math.round(110 + 70 * lit)},${Math.round(45 + 30 * lit)})`);
      gr.addColorStop(1, `rgb(${Math.round(28 + 25 * lit)},${Math.round(55 + 35 * lit)},${Math.round(24 + 14 * lit)})`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const P = [], U = [], N = [];
    for (const [x, z, h, w] of data.trees) {
      const a0 = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1) * Math.PI;   // 木ごとに向きを変える
      for (const a of [a0, a0 + Math.PI / 2]) {
        const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2;
        const v = [[x - dx, 0, z - dz, 0, 0], [x + dx, 0, z + dz, 1, 0], [x + dx, h, z + dz, 1, 1], [x - dx, h, z - dz, 0, 1]];
        for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { P.push(v[k][0], v[k][1], v[k][2]); U.push(v[k][3], v[k][4]); N.push(0, 1, 0); }   // 表と裏を別の三角で作る。光の当たり方は上向きの面と同じ(板の向きや裏表で明るさが変わらない)
      }
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    const tm = new THREE.Mesh(tg, lam({ map: tex, alphaTest: 0.5, side: THREE.FrontSide })); tm.name = 'osaka-street-trees'; scenery.add(tm);
  }

  // ---- 高さ ----
  // 地面(床): ふつうは 0、川の中は水面の下(-6)。地面の道が川をまたぐ所(橋)は 0
  const floorHeightAt = (() => {
    if (!data.water?.length || typeof document === 'undefined') return () => 0;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const w of data.water) for (const [x, z] of w.o) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const R = 2, W = Math.ceil((x1 - x0) / R) + 1, Hh = Math.ceil((z1 - z0) / R) + 1;
    const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
    const path = (pts) => { g.moveTo((pts[0][0] - x0) / R, (pts[0][1] - z0) / R); for (const [x, z] of pts) g.lineTo((x - x0) / R, (z - z0) / R); g.closePath(); };
    g.fillStyle = '#fff'; g.beginPath(); for (const w of data.water) { path(w.o); for (const h of w.h || []) path(h); } g.fill('evenodd');
    g.fillStyle = '#000'; g.beginPath(); for (const w of data.streets || []) path(w.o); for (const br of data.bridges || []) path(br.o); g.fill();   // 道・橋の上は地面の高さ
    const px = g.getImageData(0, 0, W, Hh).data;
    const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    return (x, z) => {
      for (const pt of data.pits || []) if (inPoly(x, z, pt.o)) return -pt.d;   // 空堀の底
      for (const c of data.cuts || []) if (inPoly(x, z, c.o)) return -40;   // トンネルの切り通し: 地面の床はない(下の路面で走る)
      const i = Math.floor((x - x0) / R), k = Math.floor((z - z0) / R); return i >= 0 && k >= 0 && i < W && k < Hh && px[(k * W + i) * 4] > 127 ? -RIVER_DEPTH : 0;
    };
  })();
  // 道の上(環状線を先に、なければ分岐・ランプのいちばん高い路面)、それ以外は地面
  const groundHeightAt = (x, z) => {
    const hs = bandsAt(x, z), l = hs.get(0);
    if (l && l.d < l.half + 0.6) return l.y;
    let y = null; for (const h of hs.values()) if (h.d < h.half + 0.6 && (y === null || h.y > y)) y = h.y;
    return y ?? floorHeightAt(x, z);
  };
  const groundNormalAt = () => new THREE.Vector3(0, 1, 0);
  const terrainHeightAt = (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ ? -Infinity : groundHeightAt(x, z));
  const climb = Math.max(...route.map((p) => p.y)) - Math.min(...route.map((p) => p.y));
  const startPoint = route[data.start || 0], startNext = route[ring((data.start || 0) + 1)];
  const start = { x: startPoint.x, z: startPoint.z, heading: Math.atan2(startNext.x - startPoint.x, startNext.z - startPoint.z) };
  // ---- 街灯: 高欄の外側の面にぴったり付けた柱(路面から 10m)と、道路側へ出る腕、灯具。夜は光の玉と路面の光だまり ----
  // 本コース: 左右に約 34m おき。降り口・登り口(下の道へつながる道): 外側(環状線から遠い側)だけ。
  // ほかの路線の高架: 本コースから 200m 以内は左右、その先は片側(左)だけ(利用者の指示)。高欄のない所(分かれ目)には付けない
  // 穴をふさぐ路面(data.deckFill): 形の点ごとの高さは、いちばん近い道の路面の高さ(走れる面)
  for (const P of data.deckFill || []) {
    const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    const pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) {
      const x = pa.getX(k), z = pa.getZ(k); let best = null;
      for (const hh of bandsAt(x, z).values()) { const e = hh.d - hh.half; if (!best || e < best.e) best = { e, y: hh.y }; }
      pa.setY(k, (best ? best.y : 0) + 0.005);
    }
    g.computeVertexNormals();
    const fm = new THREE.Mesh(g, mats.road); fm.name = 'osaka-deck-fill'; group.add(fm);
  }
  const mergeGeoUV = (geos) => {   // 形をまとめる(位置・法線・uv)
    const P = [], N = [], U = [];
    for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); for (let i = 0; i < N.length / 3; i++) if (Math.abs(N[i * 3 + 1]) > 0.9) { U[i * 2] = 0.5; U[i * 2 + 1] = 0.03; }   // ふた(上・下の面)は黄色の所
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
  };
  // ---- 分かれ目・合流の三角(利用者の指示・写真): 白いしま模様の緩衝地帯(ゼブラ)、赤いポール、先端の黄色と紅白のクッションドラム ----
  // 三角 = 本コースの端の白線と、脇道の本コース側の白線のあいだ(2 本が離れ始める所から、高欄が合わさる所まで)
  const goreInfo = [];
  {
    const zeb = [];
    for (const M of mainIdx) { const ring0 = bands[M];   // 本線ごと(湾岸線は上り・下り)
    for (let bi = 0; bi < bands.length; bi++) { if (bands[bi].main) continue;
      const bd = bands[bi], P = bd.P, m = P.length;
      const r0 = bandsAt(P[0].x, P[0].z).get(M); if (!r0 || r0.d > 3 || Math.abs(r0.y - P[0].y) > 1.5) continue;   // 本コースから出る・入る道だけ
      const L = [], Rr = [], W = [];
      let started = false, done = false, prevR = null, prevW = 0;
      for (let j = 1; j < m && !done; j++) {
        const r = bandsAt(P[j].x, P[j].z).get(M); if (!r || Math.abs(r.y - P[j].y) > 2.5) break;
        const hr = r.half, hs = bd.half(j), RN = ring0.N[r.i], A = ring0.P[r.i], B = ring0.P[(r.i + 1) % ring0.P.length];
        // 本コースの中心の、いちばん近い点
        const dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((P[j].x - A.x) * dx + (P[j].z - A.z) * dz) / (dx * dx + dz * dz || 1)));
        const cx = A.x + dx * t, cz = A.z + dz * t, cy = A.y + (B.y - A.y) * t;
        const sd = Math.sign((P[j].x - cx) * RN.x + (P[j].z - cz) * RN.z) || 1;   // 脇道は本コースのどちら側か
        const SN = bd.N[j], ss = Math.sign((cx - P[j].x) * SN.x + (cz - P[j].z) * SN.z) || 1;   // 脇道から見た本コースの側
        if (r.d > hr + hs + 0.3) { done = true; break; }   // 高欄が合わさった(三角の先端)
        // 脇道の本コース側の白線の点 R と、そこからいちばん近い本コースの端の白線の点 Lp(2 本の線を同じ所で比べる)
        const Rp = [P[j].x + SN.x * ss * (hs - SHOULDER), P[j].y + 0.03, P[j].z + SN.z * ss * (hs - SHOULDER)];
        const rr = bandsAt(Rp[0], Rp[2]).get(M); if (!rr) break;
        const A2 = ring0.P[rr.i], B2 = ring0.P[(rr.i + 1) % ring0.P.length], ex = B2.x - A2.x, ez = B2.z - A2.z, t2 = Math.max(0, Math.min(1, ((Rp[0] - A2.x) * ex + (Rp[2] - A2.z) * ez) / (ex * ex + ez * ez || 1)));
        const qx = A2.x + ex * t2, qz = A2.z + ez * t2, ql = Math.hypot(Rp[0] - qx, Rp[2] - qz) || 1, he = rr.half - SHOULDER;
        const Lp = [qx + (Rp[0] - qx) / ql * he, Rp[1], qz + (Rp[2] - qz) / ql * he], w = rr.d - he;   // 2 本の白線のあいだ
        if (w < 0) { if (started) break; prevR = Rp; prevW = w; continue; }
        if (!started && prevR) {   // 頂点: 2 本の線が交わる所(w = 0)を前の点とのあいだで求めて、1 点にそろえる
          const f = -prevW / (w - prevW), ap = [0, 1, 2].map((c) => prevR[c] + (Rp[c] - prevR[c]) * f);
          L.push(ap); Rr.push(ap); W.push(0);
        }
        started = true;
        L.push(Lp); Rr.push(Rp);
        W.push(w);
      }
      if (!done || L.length < 4) continue;
      { const gp = (data.goreAdd || []).map((G) => Array.isArray(G) ? G : G.o); 
        if (gp.some((T) => T.some((q) => L.some((e) => Math.hypot(q[0] - e[0], q[1] - e[2]) < 12)))) continue; }
      { const nearLine = (x, z) => (data.goreRemove || []).some((Ln) => { for (let k = 0; k + 1 < Ln.length; k++) { const [ax, az] = Ln[k], [bx, bz] = Ln[k + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 3) return true; } return false; });
        if (L.some((e) => nearLine(e[0], e[2]))) continue; }   // 利用者が消すように線を引いた三角   // 塗った三角がある所は、自動の三角を置かない
      { const e = L[L.length - 1]; if ((data.deckFill || []).some((F) => inPF(e[0], e[2], F) || F.some((q) => Math.hypot(q[0] - e[0], q[1] - e[2]) < 8))) continue; }   // 穴をふさいで一体にした所は、三角も置かない
      const n = L.length;
      // ふちの白線(2 本)
      const edge = (Q) => { for (let k = 0; k + 1 < n; k++) { const a = Q[k], b = Q[k + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ox = -(b[2] - a[2]) / l * 0.09, oz = (b[0] - a[0]) / l * 0.09;
        quad(zeb, [a[0] - ox, a[1], a[2] - oz], [b[0] - ox, b[1], b[2] - oz], [b[0] + ox, b[1], b[2] + oz], [a[0] + ox, a[1], a[2] + oz]); } };
      edge(L); edge(Rr);
      // しま: 3m おきに、ななめ(進む向きに 45°)の太い白線
      const at3 = (Q, u) => { const k = Math.max(0, Math.min(n - 1.001, u)), k0 = Math.floor(k), f = k - k0; return [0, 1, 2].map((c) => Q[k0][c] + (Q[k0 + 1][c] - Q[k0][c]) * f); };
      for (let u = 0.5; u < n - 1.2; u += 0.5) {   // 1.5m おき(点は 3m おき)。写真のように V 字を詰めて並べる
        const wu = W[Math.min(n - 1, Math.round(u))]; if (wu < 0.35) continue;
        // V 字(利用者の絵): まん中が細い先端の側、両はしがひろい側へ 45° に開く
        const sk = wu / 6;   // 片側の腕の、進む向きのずれ(点の数。1 点 = 3m)
        const T = 0.11, c1 = at3(L, u).map((v, c) => (v + at3(Rr, u)[c]) / 2), c2 = at3(L, u + T).map((v, c) => (v + at3(Rr, u + T)[c]) / 2);   // 太さ 0.33m
        quad(zeb, c1, at3(L, u + sk), at3(L, u + sk + T), c2);
        quad(zeb, c1, c2, at3(Rr, u + sk + T), at3(Rr, u + sk));
      }
      // 先端(高欄が合わさる所の手前)と、ポールを置く所
      const last = n - 1, tipK = Math.max(0, last - 1);
      const mid = (k) => { const a = L[k], b = Rr[k]; return [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.03, (a[2] + b[2]) / 2]; };
      const poles = [];
      for (let k = tipK - 1; k > 0 && poles.length < 8; k -= 1) if (W[k] > 0.5) poles.push(mid(k));
      // ドラムは分かれ目の壁のすぐ手前(衝撃をやわらげるため。利用者の指示): 白線のあいだが 2.0m(壁が合わさる直前)になる所
      let ku = last; for (let k = 1; k <= last; k++) if (W[k] >= 2.0) { ku = k - 1 + (2.0 - W[k - 1]) / ((W[k] - W[k - 1]) || 1); break; }
      const k0 = Math.min(last - 1, Math.floor(ku)), fk = Math.min(1, ku - k0), ma = mid(k0), mb = mid(k0 + 1), drum = [0, 1, 2].map((c) => ma[c] + (mb[c] - ma[c]) * fk);
      // 合流(とがった先が本コースの進む向き = わき道から入ってくる所)は、壁にぶつかる向きではないのでドラムなし(利用者の指示)
      const ap = L[0], rA = bandsAt(ap[0], ap[2]).get(M), q0 = ring0.P[rA.i], q1 = ring0.P[(rA.i + 1) % ring0.P.length];
      const merge = (ap[0] - drum[0]) * (q1.x - q0.x) + (ap[2] - drum[2]) * (q1.z - q0.z) > 0;
      goreInfo.push({ drum: merge ? null : drum, poles: merge ? poles : poles.filter((p) => Math.hypot(p[0] - drum[0], p[2] - drum[2]) > 1.5) });   // ドラムは看板の柱と重ならないよう 3m 手前
    }
    }
    const ring0 = bands[0];
    // 利用者が塗った三角(data.goreAdd): 塗った形のまま。いちばん短い辺の向かいが先端、短い辺が高欄の合わさる側(ドラム)
    for (const G of data.goreAdd || []) {
      const T = Array.isArray(G) ? G : G.o, wantDrum = Array.isArray(G) ? null : !!G.d;   // d: 1 = 出口(ドラムあり)、0 = 合流(なし)
      const Y = (x, z) => { let b = null; for (const hh of bandsAt(x, z).values()) { const e = hh.d - hh.half; if (!b || e < b.e) b = { e, y: hh.y }; } return (b ? b.y : 0) + 0.03; };
      const V = T.map(([x, z]) => [x, Y(x, z), z]), nV = V.length;
      // 形のふちの白線
      for (let k = 0; k < nV; k++) { const a = V[k], b = V[(k + 1) % nV], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ox = -(b[2] - a[2]) / l * 0.09, oz = (b[0] - a[0]) / l * 0.09;
        quad(zeb, [a[0] - ox, a[1], a[2] - oz], [b[0] - ox, b[1], b[2] - oz], [b[0] + ox, b[1], b[2] + oz], [a[0] + ox, a[1], a[2] + oz]); }
      if (nV !== 3) continue;
      let sk = 0, sl = 1e9; for (let k = 0; k < 3; k++) { const a = V[(k + 1) % 3], b = V[(k + 2) % 3], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < sl) { sl = l; sk = k; } }
      const tip = V[sk], bA = V[(sk + 1) % 3], bB = V[(sk + 2) % 3], bm = [0, 1, 2].map((c) => (bA[c] + bB[c]) / 2), Lx = Math.hypot(bm[0] - tip[0], bm[2] - tip[2]);
      const lerp = (p, q, f) => [0, 1, 2].map((c) => p[c] + (q[c] - p[c]) * f);
      for (let t = 1.5; t < Lx - 0.3; t += 1.5) {   // V 字(頂点は先端の側)
        const f = t / Lx, wHalf = sl / 2 * f, f2 = Math.min(1, (t + wHalf) / Lx), T2 = 0.33 / Lx;
        const c1 = lerp(tip, bm, f), c2 = lerp(tip, bm, f + T2);
        quad(zeb, c1, lerp(tip, bA, f2), lerp(tip, bA, Math.min(1, f2 + T2)), c2);
        quad(zeb, c1, c2, lerp(tip, bB, Math.min(1, f2 + T2)), lerp(tip, bB, f2));
      }
      const poles = []; for (let t = Lx - 3.5; t > 2 && poles.length < 6; t -= 3) if (sl * t / Lx > 0.5) { const q = lerp(tip, bm, t / Lx); q[1] -= 0.03; poles.push(q); }
      const dq = lerp(tip, bm, Math.max(0, (Lx - 0.7) / Lx)); dq[1] -= 0.03;
      const rT = bandsAt(tip[0], tip[2]).get(0), mergeT = rT && ((tip[0] - dq[0]) * (ring0.P[(rT.i + 1) % ring0.P.length].x - ring0.P[rT.i].x) + (tip[2] - dq[2]) * (ring0.P[(rT.i + 1) % ring0.P.length].z - ring0.P[rT.i].z) > 0);
      goreInfo.push({ drum: (wantDrum ?? !mergeT) ? dq : null, poles });   // 合流の向きはドラムなし(塗った色で決めた所はそのとおり)
    }
    if (zeb.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(zeb, 3)); g.computeVertexNormals();
      const zm = new THREE.Mesh(g, lineMat); zm.name = 'osaka-gore-zebra'; scenery.add(zm);
    }
    // クッションドラム(黄色の筒に紅白の市松模様)と赤いポール(白い帯 2 本)
    if (goreInfo.length && typeof document !== 'undefined') {
      // 写真のとおり: 黄色の筒(高さ 1.1m・直径 0.8m)。まん中に赤白の大きな市松模様 3 段(1 周 10 マス)、上下は黄色。上にふたのふち
      const cv = document.createElement('canvas'); cv.width = 200; cv.height = 110; const g2 = cv.getContext('2d');
      g2.fillStyle = '#f2c418'; g2.fillRect(0, 0, 200, 110);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) { g2.fillStyle = (r + c) % 2 ? '#f6f6f2' : '#d8202a'; g2.fillRect(c * 20, 16 + r * 25, 20, 25); }
      g2.fillStyle = 'rgba(0,0,0,0.12)'; g2.fillRect(0, 12, 200, 2); g2.fillRect(0, 93, 200, 2);   // 段の境のみぞ
      const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping;
      const dGeo = mergeGeoUV([new THREE.CylinderGeometry(0.4, 0.42, 1.1, 20).translate(0, 0.55, 0), (() => { const lid = new THREE.CylinderGeometry(0.36, 0.4, 0.08, 20, 1, false).translate(0, 1.14, 0), uv = lid.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.03); return lid; })()]);   // ふたは全部黄色
      const dMesh = new THREE.InstancedMesh(dGeo, new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45 })   /* 夜も色が分かるように(反射材) */, goreInfo.length);
      const np = goreInfo.reduce((a, q) => a + q.poles.length, 0);
      const pGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8).translate(0, 0.4, 0), bGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.08, 8);
      const bGeo2 = mergeBox([bGeo.clone().translate(0, 0.55, 0), bGeo.clone().translate(0, 0.68, 0)]);
      const pMesh = new THREE.InstancedMesh(pGeo, new THREE.MeshLambertMaterial({ color: 0xe8452a, emissive: 0x3a0c06 }), Math.max(1, np));
      const wMesh = new THREE.InstancedMesh(bGeo2, new THREE.MeshLambertMaterial({ color: 0xf4f4f0, emissive: 0x333333 }), Math.max(1, np));
      const mt = new THREE.Matrix4(); let k = 0;
      let nd = 0; goreInfo.forEach((q, i) => { if (q.drum) dMesh.setMatrixAt(nd++, mt.makeTranslation(...q.drum)); for (const p of q.poles) { mt.makeTranslation(...p); pMesh.setMatrixAt(k, mt); wMesh.setMatrixAt(k, mt); k++; } });
      pMesh.count = wMesh.count = np; dMesh.count = nd;
      dMesh.name = 'osaka-gore-drum'; pMesh.name = 'osaka-gore-pole'; wMesh.name = 'osaka-gore-pole-band'; scenery.add(dMesh, pMesh, wMesh);
    }
  }
  // 街灯(柱・腕・灯具)が、ほかの道路(路面・高欄・桁)にめり込むか: 柱の位置と腕の先で、上下に重なる道路を調べる
  // 柱を立てられる高さ(上に別の道路がかぶる所は、その桁の下まで。横・すぐ下に道路がある所は 0)
  const lampClear = (p, n, sd, h, self) => {
    let lim = 10;
    for (const o of [h + 0.51, h + 0.51 + 0.2, h + 0.51 - 1.6, h - 0.6]) {
      const x = p.x + n.x * sd * o, z = p.z + n.z * sd * o;
      for (const b of bandsAt(x, z).values()) {
        if (b.bi === self || b.d > b.half + 1.5) continue;
        if (b.y > p.y - 3.5 && b.y <= p.y + 2.5) return 0;
        if (b.y > p.y + 2.5 && b.y < p.y + 12.5) lim = Math.min(lim, b.y - p.y - 2.4);
      }
    }
    return lim;
  };
  const lampHits = (p, n, sd, h, self) => {
    const pts = [[h + 0.51, 0], [h + 0.51 + 0.2, 0], [h + 0.51 - 1.6, 0], [h - 0.6, 0]];   // 柱・柱の外側・腕の先・灯具
    for (const [o] of pts) {
      const x = p.x + n.x * sd * o, z = p.z + n.z * sd * o;
      for (const b of bandsAt(x, z).values()) {
        if (b.bi === self || b.d > b.half + 1.5) continue;   // 高欄・すき間を見て 1.5m あける
        if (b.y > p.y - 3.5 && b.y < p.y + 12.5) return true;   // 柱の下の端(桁の下)から灯具の上まで
      }
    }
    return false;
  };
  // 今いる区間の名前(地図の上に出す。利用者の指示): 本コースの上の出口・JCT の分かれ目(看板)を、本コースの順に並べる
  const nearRouteIdx = (x, z, hint = -1) => { let b = -1, bd = 1e18; const n = route.length;
    const scan = (k) => { const p = route[(k + n) % n], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = (k + n) % n; } };
    if (hint >= 0) { for (let k = hint - 40; k <= hint + 40; k++) scan(k); if (bd < 400) return b; }
    for (let k = 0; k < n; k++) scan(k); return b; };
  const secMarks = [];
  for (const g of data.gantries || []) if (g.k === 'gore') secMarks.push({ i: nearRouteIdx(g.x, g.z), name: g.t[0].replace(/出口$/, '') });
  secMarks.sort((a, b) => a.i - b.i);
  for (let k = secMarks.length - 1; k > 0; k--) if (secMarks[k].name === secMarks[k - 1].name) secMarks.splice(k, 1);
  let secHint = -1;
  const sectionAt = (x, z) => {
    if (secMarks.length < 2) return '';
    const i = nearRouteIdx(x, z, secHint); secHint = i;
    let k = secMarks.length - 1; for (let q = 0; q < secMarks.length; q++) if (secMarks[q].i <= i) k = q;
    return secMarks[k].name + '〜' + secMarks[(k + 1) % secMarks.length].name;
  };
  // 本コース(環状線)の上にいるか: 中心線からの横のずれが路面の半分 + 1m 以内、高さが 3m 以内(利用者の指示: 外れたら Out of course!)
  let loopHint = -1;
  const onLoop = (x, y, z) => {
    const i = nearRouteIdx(x, z, loopHint); loopHint = i; const n = route.length;
    let best = 1e9, by = 0, bi = i;
    for (const k of [i - 1, i]) { const A = route[(k + n) % n], B = route[(k + 1 + n) % n], dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(A.x + dx * t - x, A.z + dz * t - z); if (d < best) { best = d; by = A.y + (B.y - A.y) * t; bi = (k + n) % n; } }
    return best <= half(bi) + 1 && Math.abs(y - by) < 3;
  };
  const lamps = [];
  {
    const SP = 51, /* 街灯の間かく 34m → 51m(本数を 2/3 に。利用者の指示) */ loopNear = (x, z) => { let b = 1e18; for (const mi of mainIdx) for (let k = 0; k < bands[mi].P.length; k += 3) { const p = bands[mi].P[k], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
    bands.forEach((bd, bi) => {
      const P = bd.P, Nn = bd.N, m = P.length, cnt = bd.closed ? m : m - 1;
      let acc = SP / 2;
      for (let i = 0; i < cnt; i++) {
        const j = (i + 1) % m; acc += Math.hypot(P[j].x - P[i].x, P[j].z - P[i].z);
        if (acc < SP) continue; acc = 0;
        if ((isSpur(bi) && P[i].y < 2) || below(P[i].y)) continue;   // 地面の近く(ランプの下のほう)・トンネルの中は付けない
        const h = bd.half(i);
        let sides = [-1, 1];
        if (isSpur(bi)) {   // 本コース以外は、どこも片側だけ(利用者の指示)。外側(本コースから遠い側)に、道ごとに 1 つの側に決める(途中で入れかわらない)
          if (bd.outerSide == null) {
            let vote = 0;
            for (let k = 0; k < m; k += 3) { const hk = bd.half(k), dl = loopNear(P[k].x + Nn[k].x * hk, P[k].z + Nn[k].z * hk), dr = loopNear(P[k].x - Nn[k].x * hk, P[k].z - Nn[k].z * hk);
              if (Math.min(dl, dr) < 150) vote += dl > dr ? 1 : -1; }
            bd.outerSide = vote >= 0 ? 1 : -1;
          }
          sides = [bd.outerSide];
          // 出口・入口・分かれ道の、本コースに面した側(本コースのすぐそば)には付けない(利用者の指示)
          sides = sides.filter((sd) => { const dIn = loopNear(P[i].x + Nn[i].x * sd * h, P[i].z + Nn[i].z * sd * h), dOut = loopNear(P[i].x - Nn[i].x * sd * h, P[i].z - Nn[i].z * sd * h); return !(dIn < dOut && dIn < 40); });
        }
        for (let sd of sides) {
          // ほかの道路にめり込む・かぶる所は、前後(最大 ±36m)の空いている所へずらす(利用者の指示)
          const tryPut = (sd) => { for (let t = 0; t <= 12; t++) for (const q of t ? [i + t, i - t] : [i]) {
            if (q < 0 || q >= m) continue;
            const hq = bd.half(q);
            if (onOther(P[q].x + Nn[q].x * sd * (hq + 0.2), P[q].y, P[q].z + Nn[q].z * sd * (hq + 0.2), bi)) continue;   // 高欄のない所
            if (lampHits(P[q], Nn[q], sd, hq, bi)) continue;
            return q;
          } return -1; };
          let put = tryPut(sd);
          if (put < 0 && bi && sides.length === 1) { put = tryPut(-sd); if (put >= 0) sd = -sd; }   // 片側だけの道: 置けない時は反対側に(上の道路にかぶる所など。利用者の指示)
          let hgt = 10;
          if (put < 0 && bi) {   // それでも置けない(上に道路がかぶる)所: 上の桁の下に収まる低い街灯(3.5m 以上あく所だけ)
            for (const s2 of sides.length === 1 ? [sd, -sd] : [sd]) { const hq = bd.half(i), c = lampClear(P[i], Nn[i], s2, hq, bi);
              if (c >= 3.5 && !onOther(P[i].x + Nn[i].x * s2 * (hq + 0.2), P[i].y, P[i].z + Nn[i].z * s2 * (hq + 0.2), bi)) { put = i; sd = s2; hgt = c; break; } }
          }
          if (put < 0) continue;
          const hp = bd.half(put), ox = P[put].x + Nn[put].x * sd * (hp + 0.51), oz = P[put].z + Nn[put].z * sd * (hp + 0.51);   // 柱の内側の面を高欄の外側の面(h + 0.4)にぴったり付ける
          lamps.push({ x: ox, y: P[put].y + bankOf(bi, put) * sd * (hp + 0.51) + liftOf(bi, put), z: oz, ix: -Nn[put].x * sd, iz: -Nn[put].z * sd, bi, i: put, hgt });   // i: 道路側の向き、hgt: 柱の高さ
        }
      }
    });
    if (lamps.length) {
      const POLE = 10, ARM = 1.6;
      const poleGeo = new THREE.BoxGeometry(0.22, POLE + 1.9, 0.22).translate(0, (POLE - 1.9) / 2, 0);   // 桁の下のふちから柱を立てる(高欄の外の面に付く)
      const armGeo = new THREE.BoxGeometry(ARM, 0.14, 0.14).translate(ARM / 2, POLE, 0);
      const headGeo = new THREE.BoxGeometry(0.9, 0.16, 0.42).translate(ARM - 0.1, POLE - 0.12, 0);
      const poleMesh = new THREE.InstancedMesh(mergeBox([poleGeo, armGeo]), lam({ color: 0x5a5f66 }), lamps.length);
      const headMesh = new THREE.InstancedMesh(headGeo, new THREE.MeshBasicMaterial({ color: 0xffc27a }), lamps.length);
      const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
      const haloPos = [];
      lamps.forEach((L, k) => {
        const H = L.hgt ?? POLE, ks = (H + 1.9) / (POLE + 1.9);   // 低い街灯: 柱を縮め、灯具を下げる
        q.setFromAxisAngle(up, Math.atan2(-L.iz, L.ix));
        mt.compose(v.set(L.x, L.y, L.z), q, one).multiply(new THREE.Matrix4().makeTranslation(0, -1.9, 0)).multiply(new THREE.Matrix4().makeScale(1, ks, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 1.9, 0));
        poleMesh.setMatrixAt(k, mt);
        mt.compose(v.set(L.x, L.y - (POLE - H), L.z), q, one); headMesh.setMatrixAt(k, mt);
        const hx = L.x + L.ix * (ARM - 0.1), hz = L.z + L.iz * (ARM - 0.1);
        haloPos.push(hx, L.y + H - 0.3, hz);
      });
      poleMesh.name = 'osaka-lamp-pole'; headMesh.name = 'osaka-lamp-head'; scenery.add(poleMesh, headMesh);
      const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,240,210,0.45)'); gr.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
      const halos = new THREE.Points(hg, new THREE.PointsMaterial({ map: glow, size: 3.2, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffb060 }));   // オレンジ色の街灯(利用者の写真)
      halos.name = 'osaka-lamp-halo'; scenery.add(halos);
      // 路面の光だまり(半径 28m): 形を作らず、路面と白線の色の計算で足す(三角形 0。重なった道も 1 回だけ光る = 本コースが上に見える所は本コースの光)
      // 街灯の光の中心を 28m の升目に分けて、升目ごとに近い街灯(最大 S 本)を表(テクスチャ)に入れる。点ごとに自分の升目の街灯だけを足す
      const R = 28.08, C = R,   // 照らす半径(20% 減らしたのは取り消し。利用者の指示)
       lc = lamps.map((L) => [L.x + L.ix * 4.5, bands[L.bi].P[L.i].y, L.z + L.iz * 4.5]);
      let gx0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gz1 = -Infinity;
      for (const [x, , z] of lc) { gx0 = Math.min(gx0, x - R); gz0 = Math.min(gz0, z - R); gx1 = Math.max(gx1, x + R); gz1 = Math.max(gz1, z + R); }
      const NX = Math.ceil((gx1 - gx0) / C), NZ = Math.ceil((gz1 - gz0) / C), cells = Array.from({ length: NX * NZ }, () => []);
      lc.forEach(([x, y, z], k) => {
        for (let cx = Math.floor((x - R - gx0) / C); cx <= Math.floor((x + R - gx0) / C); cx++) for (let cz = Math.floor((z - R - gz0) / C); cz <= Math.floor((z + R - gz0) / C); cz++) {
          if (cx < 0 || cz < 0 || cx >= NX || cz >= NZ) continue;
          const dx = Math.max(0, Math.abs(x - (gx0 + (cx + 0.5) * C)) - C / 2), dz = Math.max(0, Math.abs(z - (gz0 + (cz + 0.5) * C)) - C / 2);
          if (dx * dx + dz * dz < R * R) cells[cz * NX + cx].push(k);
        }
      });
      let mxc = 1; for (const c of cells) if (c.length > mxc) mxc = c.length; const S = Math.min(24, mxc);   // 升目が多い地図(湾岸線)でも動くように
      const tex = new Float32Array(NX * S * NZ * 4);
      cells.forEach((c, ci) => { const cx = ci % NX, cz = (ci - cx) / NX; c.slice(0, S).forEach((k, s2) => { const o = ((cz * NX + cx) * S + s2) * 4; tex[o] = lc[k][0]; tex[o + 1] = lc[k][1]; tex[o + 2] = lc[k][2]; tex[o + 3] = 1; }); });
      const lampTex = new THREE.DataTexture(tex, NX * S, NZ, THREE.RGBAFormat, THREE.FloatType); lampTex.needsUpdate = true;
      // lampCol: 前の光だまり(重ねて足す絵)と同じ明るさに合わせた値
      const lampU = { lampTex: { value: lampTex }, lampOn: { value: 1 }, lampGrid: { value: new THREE.Vector4(gx0, gz0, NX, NZ) }, lampCol: { value: new THREE.Color(0xffcc99).multiplyScalar(0.11) } };
      // ---- 実写風(opt.real): 舗装の粒・補修跡・汚れと、粒の凹凸で散る光。光は足さずに、面の色に掛ける ----
      const stone = (() => { const N = 256, b = new Uint8Array(N * N * 4); let st = 97531; const rnd = () => (st = Math.imul(16807, st) >>> 0) / 4294967296;
        for (let i = 0; i < b.length; i++) b[i] = rnd() * 256;
        const t = new THREE.DataTexture(b, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; })();
      const realSurface = (kind) => `
            vec2 rp = vLampW.xz; float rd = length(cameraPosition - vLampW);
            vec4 s1 = texture2D(stone, rp / 2.3), s2 = texture2D(stone, rp / 7.9 + 0.37), s3 = texture2D(stone, rp / 210.0 + 0.11), s4 = texture2D(stone, rp / 900.0);
            float near = 1.0 - smoothstep(5.0, 30.0, rd);
            float grit = (s1.r - 0.5) * near + (s2.g - 0.5) * 0.50, dirt = (s3.b - 0.5) * 0.42 + (s4.r - 0.5) * 0.80;
            vec3 bump = normalize(vec3((s1.g - 0.5) * 1.5 * near + (s2.r - 0.5) * 0.5, 1.0, (s1.b - 0.5) * 1.5 * near + (s2.b - 0.5) * 0.5));   // 砕石の凹凸
            ${kind === 'road' ? `
            float lane = vRoad.x / ${OSAKA_LANE.toFixed(3)}, li = floor(lane), lx = fract(lane) * ${OSAKA_LANE.toFixed(3)}, fw = max(fwidth(vRoad.y), 0.004), fx = max(fwidth(vRoad.x), 0.004);
            // 補修跡: 車線ごと・26 m ごとに、ところどころ色の違う舗装(つなぎ目は黒いシール)
            float ci = floor(vRoad.y / 26.0), h1 = fract(sin(dot(vec2(li, ci), vec2(127.1, 311.7))) * 43758.5453), h2 = fract(h1 * 91.7), h3 = fract(h1 * 57.3), from = 1.5 + h2 * 8.0, len = 6.0 + h3 * 11.0, py = vRoad.y - ci * 26.0;
            float edge = min(min(py - from, from + len - py) / fw, min(lx - 0.12, ${(3.5 - 0.12).toFixed(2)} - lx) / fx), patchOn = step(h1, 0.24) * clamp(edge + 0.5, 0.0, 1.0), seal = step(h1, 0.24) * clamp(1.0 - abs(edge) * min(fw, 1.0) / 0.045, 0.0, 1.0) * step(-3.0, edge) * min(1.0, 0.06 / fw + 0.35);
            // タイヤの通り跡(少し黒く締まる)と、車線のまん中の油じみ
            float worn = exp(-pow((lx - 0.85) / 0.30, 2.0)) + exp(-pow((lx - 2.65) / 0.30, 2.0)), oil = exp(-pow((lx - 1.75) / 0.24, 2.0));
            float tone = (1.0 - 0.17 * worn - 0.13 * oil) * mix(1.0, h2 < 0.6 ? 0.66 : 1.28, patchOn);
            diffuseColor.rgb = vec3(0.060, 0.061, 0.063) * (1.0 + 1.9 * grit + 0.95 * dirt) * tone;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016), seal * 0.8);
            // 高架の継ぎ目(42 m ごと): 黒いゴムと、両わきの鉄
            float jy = abs(mod(vRoad.y + 21.0, 42.0) - 21.0), rubber = clamp((0.17 - jy) / fw + 0.5, 0.0, 1.0) * min(1.0, 0.34 / fw), steel = clamp((0.34 - jy) / fw + 0.5, 0.0, 1.0) * min(1.0, 0.68 / fw);
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.150, 0.146, 0.140) * (1.0 + 0.8 * grit), steel * 0.85), vec3(0.012), rubber * 0.92);
            diffuseColor.rgb += vec3(0.075, 0.073, 0.068) * smoothstep(0.86, 0.97, s1.a) * near;                       // 白っぽい石の粒` : kind === 'line' ? `
            diffuseColor.rgb = mix(vec3(0.075), vec3(0.27, 0.27, 0.262) * (1.0 + 0.35 * grit + 0.35 * dirt), smoothstep(0.16, 0.34, s2.a * 0.55 + s1.r * 0.45 + 0.10));   // 白線: 擦れて下の舗装が少し見える` : `
            diffuseColor.rgb *= 1.0 + 0.35 * grit + 0.55 * dirt;`}`;
      const addRealLight = (mat, kind) => {
        mat.customProgramCacheKey = () => 'osakaReal' + kind + S;
        mat.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, lampU, { stone: { value: stone } });
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampW; varying vec2 vRoad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLampW = (modelMatrix * vec4(transformed, 1.0)).xyz; vRoad = uv;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vLampW; varying vec2 vRoad; uniform highp sampler2D lampTex; uniform sampler2D stone; uniform float lampOn; uniform vec4 lampGrid;`)
            .replace('#include <color_fragment>', '#include <color_fragment>' + realSurface(kind))
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            totalEmissiveRadiance += diffuseColor.rgb * vec3(0.56, 0.62, 0.74) * ${kind === 'wall' ? '0.10' : '0.42'};   // 街ぜんたいの、色のうすい夜の明るさ(街灯の間がグレーに見える)
            if (lampOn > 0.5) {
              ivec2 c = ivec2(floor((vLampW.xz - lampGrid.xy) / ${C.toFixed(2)}));
              if (c.x >= 0 && c.y >= 0 && c.x < int(lampGrid.z) && c.y < int(lampGrid.w)) {
                vec3 face = ${kind === 'road' || kind === 'line' ? 'bump' : 'normalize(cross(dFdx(vLampW), dFdy(vLampW)))'}; float sum = 0.0;
                ${kind === 'road' || kind === 'line' ? '' : 'if (dot(face, vLampW - cameraPosition) > 0.0) face = -face;'}
                for (int s = 0; s < ${S}; s++) {
                  vec4 L = texelFetch(lampTex, ivec2(c.x * ${S} + s, c.y), 0);
                  if (L.w < 0.5) break;
                  float d = length(vLampW.xz - L.xz) / ${R.toFixed(2)};
                  if (d < 1.0 && abs(vLampW.y - L.y) < ${kind === 'road' || kind === 'line' ? '2.5' : '4.0'}) {
                    float a = d < 0.35 ? mix(1.35, 0.45, d / 0.35) : mix(0.45, 0.0, (d - 0.35) / 0.65);
                    vec3 to = normalize(vec3(L.x, L.y + 10.0, L.z) - vLampW);
                    sum += a * ${kind === 'road' || kind === 'line' ? 'clamp(dot(face, to) / max(to.y, 0.25), 0.0, 2.2)' : 'clamp(dot(face, to) * 1.5, 0.0, 1.0)'};   // 粒の、街灯に向いた側だけが明るい
                  }
                }
                totalEmissiveRadiance += diffuseColor.rgb * (mix(vec3(1.0, 0.84, 0.64), vec3(1.0, 0.66, 0.34), smoothstep(0.20, 1.1, sum)) * ${kind === 'wall' ? '0.80' : '1.70'} * sum);   // オレンジ系の光 × 元はグレーの舗装。街灯の近くほど色が濃い
              }
            }`);
        };
        mat.needsUpdate = true;
      };
      const addLampLight = (mat) => {
        mat.customProgramCacheKey = () => 'osakaLampPool' + S;
        mat.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, lampU);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampW;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLampW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vLampW; uniform highp sampler2D lampTex; uniform float lampOn; uniform vec4 lampGrid; uniform vec3 lampCol;`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            if (lampOn > 0.5) {
              ivec2 c = ivec2(floor((vLampW.xz - lampGrid.xy) / ${C.toFixed(2)}));
              if (c.x >= 0 && c.y >= 0 && c.x < int(lampGrid.z) && c.y < int(lampGrid.w)) {
                vec3 sum = vec3(0.0);
                for (int s = 0; s < ${S}; s++) {
                  vec4 L = texelFetch(lampTex, ivec2(c.x * ${S} + s, c.y), 0);
                  if (L.w < 0.5) break;
                  float d = length(vLampW.xz - L.xz) / ${R.toFixed(2)};
                  if (d < 1.0 && abs(vLampW.y - L.y) < 2.5) {   // 同じ高さの路面だけ(下の道・上の高架は照らさない)
                    float a = d < 0.35 ? mix(1.35, 0.45, d / 0.35) : mix(0.45, 0.0, (d - 0.35) / 0.65);   // 前の光だまりの絵と同じ明るさの減り方
                    vec3 tint = vec3(1.0);
                    sum += tint * a;
                  }
                }
                totalEmissiveRadiance += lampCol * sum;
              }
            }`);
        };
        mat.needsUpdate = true;
      };
      if (opt.real) { addRealLight(mats.road, 'road'); addRealLight(mats.spurRoad, 'road'); addRealLight(mats.line, 'line'); addRealLight(concrete, 'wall'); }
      else for (const m of [mats.road, mats.spurRoad, mats.line]) addLampLight(m);
      lampNight = (on) => { halos.visible = on; lampU.lampOn.value = on ? 1 : 0; headMesh.material.color.setHex(on ? 0xffc27a : 0xd8dadc); };
    }
  }
  const colliders = blocker ? [parapet, blocker] : [parapet];   // 高欄と通行止めにぶつかる
  const softGroundAt = () => false;
  return { colliders, softGroundAt, group, ground, scenery, route, tangents, lanes, ext, extTangents, extIndices, seam, climb, start,
    mistColor: new THREE.Color(0xaebdb4), mistTime: { value: 0 }, groundHeightAt, floorHeightAt, groundNormalAt, terrainHeightAt, ringPosition,
    spurs: bands.slice(1).map((bd) => bd.P),
    bank: BANK,   // カーブの傾き(モブの車の高さに使う)
    otherMains: mainIdx.slice(1).map((bi) => ({ route: bands[bi].P, tangents: bands[bi].N, lanes: bands[bi].P.map((_, i) => bands[bi].ln(i)) })),   // 湾岸線の反対車線
    riverY: -RIVER_DEPTH, sectionAt, onLoop, setNight: (on) => lampNight(on), lampCount: lamps.length, open: OPEN, fadeIndex: data.fade ?? -1,   // 街灯の点灯(main.js の街灯の点灯状態に合わせる)
    gridBounds: { minX, maxX, minZ, maxZ } };
}
