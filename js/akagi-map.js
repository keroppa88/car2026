import { gardenWall, harunaRoadside, levelEnd } from './haruna-roadside.js?v=4';
import * as THREE from '../lib/three.module.js';
import { himeyuriEntrance } from './akagi-himeyuri.js?v=1';
import { shinsakaEntrance, ranchSign, maebashiSign } from './akagi-shinsaka.js?v=1';
import { fillSeams } from './akagi-seam.js?v=3';
import { vergeMaker } from './akagi-verge.js?v=4';
import { treeBillboards } from './osm-city.js?v=20261219-st1';

// 赤城山(県道4号 前橋赤城線、赤城山総合観光案内所の前 → 姫百合駐車場の前)。
// map/akagi-course.json(tools/akagi/make_akagi.py)から組み立てる。
// 道の線は OpenStreetMap、起伏は PLATEAU 前橋市の地形。はじめと終わりがある1本道(つなぎ目なし)。
export const AKAGI_ROAD_HALF = 3.6;     // 片側1車線ずつ、幅 7.2m
const SHOULDER = 0.9;                    // 白線の外の路肩(舗装)
const RAIL = AKAGI_ROAD_HALF + SHOULDER + 0.35;   // ガードレールの位置(道の中心から)

// 木陰のある所(1)とない所(0)。道の木陰の模様(createCanopyShade の grove)と同じ式で、木の並びもこれに合わせる
export const akagiGrove = (x, z) => THREE.MathUtils.smoothstep(Math.sin(x * 0.035 + Math.sin(z * 0.048)), -0.4, 0.65);

export function buildAkagiMap(data, { akagi = true, real = akagi, lake = null } = {}) {   // real: 実写風の峠の作り(道わきの斜面・コンクリート・木・低木・草。赤城山と榛名山で共通)。akagi: 赤城山だけにある物
  const nightSwap = [];   // 夜(N)だけ、粗い作りに入れかえる物: [昼の物, 夜の物](夜は暗くて細かさが見えない。軽くするため。利用者の指示)
  const nightHide = [];   // 夜は描かない物
  const lakes = [];   // 湖 [{ pts, y }]
  const swanNightHide = [];   // 夜間モード(N)で消すスワンボート
  const tuftTiles = [];   // 草の株の区画(近くだけ描く)
  const roadsideChunks = [];   // 道わきの斜面の区切り(遠い区切りは粗い作り)
  const updateTufts = (x, z, R = 130, FINE = 260) => { for (const t of tuftTiles) t.visible = Math.hypot(t.userData.cx - x, t.userData.cz - z) < R;
    for (const c of roadsideChunks) { const near = Math.hypot(c.x - x, c.z - z) < FINE; c.fine.visible = near; c.coarse.visible = !near && (!verge || Math.hypot(c.x - x, c.z - z) < 900); } };   // 道わきの斜面: 区切りの中心から 260m(= 車から 200m くらい)までは細かい作り   // 区画の中心から 130m(区画の半分 + 100m)
  // 山の地面の色。赤城山はもとの暗い森の影。ほかの峠(榛名山など)は、草地の色より少し暗いくらい(木々の色となじむ)
  const AKAGI_FOREST = real ? [0.02, 0.035, 0.015] : [0.09, 0.14, 0.042], AKAGI_BUSH = real ? [0.035, 0.055, 0.02] : [0.105, 0.16, 0.048];   // akagi=false: 筑波山など、赤城山だけの物(トイレ・自販機・街灯)を置かない
  const route = data.route.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  // ふもと側の終わりの先に、まっすぐな道を 250m 足す(のぼりのループは、この直線の上に戻ってくる)。向きと下りの傾きは、終わりの 30m と同じ
  const closed = !!data.closed;   // 一周の輪(榛名湖): 終わりの先に道を足さない。最後の点の次は最初の点
  const BOTTOM_EXT = closed ? 0 : 84;
  if (!closed) {
    const e = route[route.length - 1], q = route[route.length - 11], dx = (e.x - q.x) / 10, dz = (e.z - q.z) / 10, dy = THREE.MathUtils.clamp((e.y - q.y) / 10, -0.2, 0);
    for (let k = 1; k <= BOTTOM_EXT; k++) route.push(new THREE.Vector3(e.x + dx * k, e.y + dy * k, e.z + dz * k));
  }
  const bottomStraight = route.length - BOTTOM_EXT - 1;   // ふもと側のまっすぐな道のはじまり(もとの道の終わり)
  const akagiNightLights = []; // [発光材質, 光だまり]
  const n = route.length;
  const clampI = closed ? (i) => ((i % n) + n) % n : (i) => Math.max(0, Math.min(n - 1, i));
  const at = (i) => route[clampI(i)].clone();
  // 進む向きの左(gunma・富士と同じ約束: (dz, -dx))
  const normalAt = (i) => {
    const a = at(i - 1), b = at(i + 1);
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: dz / l, z: -dx / l };
  };
  const tangents = route.map((_, i) => normalAt(i));
  const routeS = new Float64Array(n);
  for (let i = 1; i < n; i++) routeS[i] = routeS[i - 1] + route[i].distanceTo(route[i - 1]);
  const extIndices = route.map((_, i) => i);
  const ext = route.map((p) => p.clone());
  const extTangents = tangents;
  const seam = { offset: { x: 0, z: 0 }, startX: -Infinity, endX: Infinity };   // 1本道: 端で反対側へ移さない
  const ringPosition = (x, z) => [x, z];
  const group = new THREE.Group(); group.name = 'akagi_route4';
  const scenery = new THREE.Group(); scenery.name = 'akagi_scenery';

  // ---- 近くの道の点を速く探す(32m の升目) ----
  const B = 32, bucket = new Map(), GK = (gx, gz) => (gx + 50000) * 100000 + gz + 50000;   // 升目の番号は数(文字列にしない: 速さのため)
  route.forEach((p, i) => { const k = GK(Math.floor(p.x / B), Math.floor(p.z / B)); if (!bucket.has(k)) bucket.set(k, []); bucket.get(k).push(i); });
  const around = new Map(), aroundOf = (bx, bz) => {   // まわり 5×5 升の道の点(升ごとに 1 回だけ集める: 読み込みを速く)
    const key = GK(bx, bz); let c = around.get(key); if (c) return c;
    const list = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const i of bucket.get(GK(bx + a, bz + b)) || []) list.push(i);
    c = { m: list.length, i: Int32Array.from(list), x: Float64Array.from(list, (i) => route[i].x), z: Float64Array.from(list, (i) => route[i].z), d: new Float64Array(list.length) };
    around.set(key, c); return c;
  };
  const nearestRoute = (x, z, reach = 2) => {
    const bx = Math.floor(x / B), bz = Math.floor(z / B);
    let best = Infinity, bi = -1;
    if (reach === 2) { const c = aroundOf(bx, bz), X = c.x, Z = c.z; let bk = -1; for (let k = 0; k < c.m; k++) { const dx = X[k] - x, dz = Z[k] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bk = k; } } return { i: bk < 0 ? -1 : c.i[bk], d: Math.sqrt(best) }; }
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) {
      for (const i of bucket.get(GK(bx + a, bz + b)) || []) { const d = (route[i].x - x) ** 2 + (route[i].z - z) ** 2; if (d < best) { best = d; bi = i; } }
    }
    return { i: bi, d: Math.sqrt(best) };
  };
  // 道の中心線までの距離と、そこでの路面の高さ(前後の点の間でなめらかに)
  const roadAt = (x, z) => {
    const k = nearestRoute(x, z); if (k.i < 0) return null; let best = null;
    for (const [a, b] of [[clampI(k.i - 1), k.i], [k.i, clampI(k.i + 1)]]) {
      if (a === b) continue;
      const A = route[a], Bq = route[b], dx = Bq.x - A.x, dz = Bq.z - A.z, t = THREE.MathUtils.clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(A.x + dx * t - x, A.z + dz * t - z);
      if (!best || d < best.d) best = { d, y: A.y + (Bq.y - A.y) * t, i: k.i };
    }
    return best;
  };

  // ---- 地面。元の地形(T)を、道ごとに「切り土(山側: 側溝の先はグレーの崖)」と「盛り土(谷側: ゆるい草の斜面)」で削る・盛る(H) ----
  // 高さの表が「となりとの差(10cm 単位)」で書いてあれば(秋名湖)、元の高さに戻す
  // 高さはちょうど -300m(-3000)の所は「コースから見えないので捨てた所」(榛名湖)。sunk に印を付け、その三角形は作らない
  for (const T of [data.ground, data.mid, data.far]) if (T && T.hd && !T.h) { const h = new Float32Array(T.nx * T.nz), sk = new Uint8Array(T.nx * T.nz); let any = false; for (let j = 0; j < T.nz; j++) { let a = 0; for (let i = 0; i < T.nx; i++) { const k = j * T.nx + i; a += T.hd[k]; h[k] = a / 10; if (a === -3000) { sk[k] = 1; any = true; } } } T.h = h; if (any) T.sunk = sk; delete T.hd; }
  const dropSunk = (idx, sk) => { if (!sk) return idx; const out = []; for (let t = 0; t + 2 < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!sk[a] && !sk[b] && !sk[c]) out.push(a, b, c); } return out; };
  if (real && data.roadside?.clear) levelEnd(data, route);   // ふもとの直線の先: 何もない草地に(js/haruna-roadside.js)
  const G = data.ground, cols = G.nx - 1, lines = G.nz - 1;
  const minX = G.x0, minZ = G.z0, maxX = G.x0 + cols * G.cell, maxZ = G.z0 + lines * G.cell;
  const R = AKAGI_ROAD_HALF, EDGE = R + SHOULDER, STRIP = 30;   // STRIP: 道の両わきの細かい地面の幅(路肩の外から)
  const T = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - minX) / G.cell, 0, cols - 1e-6), fz = THREE.MathUtils.clamp((z - minZ) / G.cell, 0, lines - 1e-6);
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, k = iz * (cols + 1) + ix;
    let t = (G.h[k] * (1 - tx) + G.h[k + 1] * tx) * (1 - tz) + (G.h[k + cols + 1] * (1 - tx) + G.h[k + cols + 2] * tx) * tz;
    // 平らにする所(flattenAreas: { pts, y, blend }): 中は高さ y で水平、外へ blend m かけて元の地形へなめらかな斜面でつなぐ(地形そのものを変える。板は使わない)
    for (const A of flattenAreas) { if (x < A.x0 - A.blend || x > A.x1 + A.blend || z < A.z0 - A.blend || z > A.z1 + A.blend) continue; const e = inPoly(A, x, z) ? 0 : edgeDist(A, x, z); if (e < A.blend) t = THREE.MathUtils.lerp(A.y, t, THREE.MathUtils.smoothstep(e, 0, A.blend)); }
    return t;
  };
  let flattenAreas = [];
  // 近くを通る道の「区間」ごとの、いちばん近い所(つづら折りでは 2〜3 本の道が近くを通る)
  // (読み込みを速く: 候補を並べ替えず、近い順に 3 本だけ選ぶ。同じ点を続けて聞かれたら前の答えを返す)
  let memoX = NaN, memoZ = NaN, memoLegs = null;
  const legsAt = (x, z) => {
    if (x === memoX && z === memoZ) return memoLegs;
    const near5 = aroundOf(Math.floor(x / B), Math.floor(z / B)), m = near5.m, candD = near5.d, candI = near5.i;
    { const X = near5.x, Z = near5.z; for (let k = 0; k < m; k++) { const dx = X[k] - x, dz = Z[k] - z; candD[k] = dx * dx + dz * dz; } }
    const legs = [];
    while (legs.length < 3) {
      let bi = -1, bd = Infinity;
      for (let k = 0; k < m; k++) {
        if (candD[k] >= bd) continue;
        const i = candI[k]; let near = false;
        for (let q = 0; q < legs.length; q++) { const di = Math.abs(legs[q].i - i); if (di < 25 || (closed && n - di < 25)) { near = true; break; } }
        if (!near) { bd = candD[k]; bi = i; }
      }
      if (bi < 0) break;
      const i = bi; let best = null;
      for (let e = 0; e < 2; e++) {
        const a = e ? i : clampI(i - 1), b = e ? clampI(i + 1) : i;
        if (a === b) continue;
        const A = route[a], Bq = route[b], dx = Bq.x - A.x, dz = Bq.z - A.z, t = THREE.MathUtils.clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(A.x + dx * t - x, A.z + dz * t - z);
        if (!best || d < best.d) best = { d, y: A.y + (Bq.y - A.y) * t, i };
      }
      legs.push(best);
    }
    memoX = x; memoZ = z; memoLegs = legs;
    return legs;
  };
  const CUT = 2.2, FILL = 0.75, DITCH = 1.2;   // 崖の傾き(高さ/横)、盛り土の傾き、崖の下の側溝・草の幅
  // ---- 塗って決めた場所(tools/akagi/apply_top_paint.py): 草原(木なし)・草むら(木なし)・駐車場(平らな舗装)・トイレ ----
  const region = (pts) => { const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]); return { pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };
  const rampAreas = (data.rampAreas || []).map((A) => Object.assign(region(A.pts), { blend: A.blend ?? 4, grade: A.grade }));
  const access = (data.accessRoads || []).map((A) => { const m = A.half + A.blend, xs = A.line.map((p) => p[0]), zs = A.line.map((p) => p[1]); return { ...A, x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m }; });
  flattenAreas = (data.flattenAreas || []).map((A) => Object.assign(region(A.pts), { y: A.y, blend: A.blend ?? 8 }));
  const inPoly = (P, x, z) => {
    if (x < P.x0 || x > P.x1 || z < P.z0 || z > P.z1) return false;
    let c = false; const q = P.pts;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
    return c;
  };
  const edgeDist = (P, x, z) => { const far = Math.max(P.x0 - x, x - P.x1, P.z0 - z, z - P.z1); if (far > 60) return far;   // 遠い時はおおよそでよい(読み込みを速く。くらべる距離はどこも 25m まで)
    let best = Infinity; const q = P.pts;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const ax = q[j][0], az = q[j][1], dx = q[i][0] - ax, dz = q[i][1] - az, t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z)); }
    return best; };
  const meadows = (data.meadows || []).map(region), bushes = (data.bushes || []).map(region), parkings = (data.parkings || []).map(region);
  // 草原の色にしない所(darkAreas: 塗った形): 地面の色だけまわりの森の床と同じ濃い緑(木の生え方などは草原のまま)
  const darkAreas = (data.darkAreas || []).map(region);
  const meadowCol = (x, z) => inAny(meadows, x, z) && !darkAreas.some((A) => x >= A.x0 && x <= A.x1 && z >= A.z0 && z <= A.z1 && inPoly(A, x, z));
  // 真上の絵(tools/topview/apply_paint.py)で決めた所: 道の高さのアスファルトの拡張(aprons)・木々(woods)
  const SIDE = (real && data.roadside?.side) || null;   // 榛名山の実写風: まっすぐに作りなおす脇道 { road: osmRoads の番号, line, w, off: 使わない舗装(aprons)の番号 }
  const aprons = (data.aprons || []).filter((_, k) => !SIDE?.off.includes(k)).map(region), woods = (data.woods || []).map(region);
  const sands = (data.sands || []).map(region);
  const cuts = (data.cuts || []).map(region);   // 塗って消した所: アスファルト・砂・脇道をここには作らない(地面は元のまま)
  const inCut = (x, z) => cuts.some((C) => x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1 && inPoly(C, x, z));   // 砂の待避所・横道(tools/haruna/apply_quarter_paint.py)
  const slabs = (data.slabs || []).map(region);
  // 駐車場の広場(lots): 道路ではない平らなアスファルト(白線なし)。高さは背骨(spine: もとの脇道の点と高さ)のいちばん近い点。まわり 4m で元の地面へ
  // cliff: ふちを崖のように切り立たせる(まわりの地面へなめらかにつながない)。line: 中心線 [[x, z, y], ...] にそって高さを補間(横は水平)。surface: 'grass' なら草の色
  // 地面に直接塗る所(paintAreas: { pts, color }): 板を重ねず、地面そのものの色を塗った形の中だけ変える(浮き・すき間・段差が出ない)
  const paints = (data.paintAreas || []).map((A) => Object.assign(region(A.pts), { color: A.color ?? 0x4a4c4e }));
  const TUFT_LIT = 0.67;   // 草の株の色の倍率(昼の光で、光を受けない色のときと同じ明るさになる値)
  const pierR = (data.piers || []).map((P) => region(P.pts));   // 船着き場・桟橋(木を立てない)
  let paintedAt = () => null, oldAsphAt = () => false;   // oldAsphAt: 目印の絵の古いアスファルト(秋名湖)   // 地面に塗った色(groundPaint)の種類を返す。絵を読みこんだあとに決まる
  const inPaint = (x, z) => paints.some((A) => x >= A.x0 && x <= A.x1 && z >= A.z0 && z <= A.z1 && inPoly(A, x, z));
  const lots = (data.lots || []).map((L) => Object.assign(region(L.pts), { spine: L.spine || [], plane: L.plane, line: L.line, road: !!L.road, cliff: !!L.cliff, surface: L.surface }));
  const lotY = (L, x, z) => { if (L.road) { const r = roadAt(x, z); return r ? r.y - 0.04 : 0; }   // road: いちばん近い道の高さ(道と同じ高さで、横は水平)
    if (L.plane) return L.plane[0] * x + L.plane[1] * z + L.plane[2];   // plane: [a, b, c] = 傾いた平らな面 y = a x + b z + c
    if (L.line || L.lines) { let bd = Infinity, y = 0; for (const q of L.lines || [L.line]) for (let i = 0; i + 1 < q.length; i++) { const dx = q[i + 1][0] - q[i][0], dz = q[i + 1][1] - q[i][1], t = Math.max(0, Math.min(1, ((x - q[i][0]) * dx + (z - q[i][1]) * dz) / (dx * dx + dz * dz || 1))), px = q[i][0] + dx * t, pz = q[i][1] + dz * t, dd = (px - x) ** 2 + (pz - z) ** 2; if (dd < bd) { bd = dd; y = q[i][2] + (q[i + 1][2] - q[i][2]) * t; } } return y; }   // lines: 枝分かれした舗装(中心線を何本も)
 let bd = Infinity, y = 0; for (const [sx, sz, sy] of L.spine) { const dd = (sx - x) ** 2 + (sz - z) ** 2; if (dd < bd) { bd = dd; y = sy; } } return y; };   // 板の駐車場: 中は道と同じ高さで平ら(崖の上へ張り出してよい)。ふちはコンクリートの側面
  const flats = aprons.concat(sands);               // 道の高さにそろえる所(道から 18m より先は元の地面へ寄せる: 長い横道が浮かないように)
  // 一車線の横道(sideRoads: 中心線と幅)。本線の路面の中から始めて、奥へ。形は帯の多角形にして flats に入れる(高さの決め方は同じ)
  const sideRoads = (data.sideRoads || []).map((S) => {
    const [a, b] = [S.pts[0], S.pts[S.pts.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, hw = S.w / 2;
    const st = AKAGI_ROAD_HALF - 0.5, cl = []; for (let t = st; t <= L; t += 2) cl.push([a[0] + ux * t, a[1] + uz * t, t]);
    const poly = cl.map(([x, z]) => [x - uz * hw, z + ux * hw]).concat(cl.slice().reverse().map(([x, z]) => [x + uz * hw, z - ux * hw]));
    return { ...region(poly), cl, ux, uz, hw, L, a };
  });
  flats.push(...sideRoads);
  // OpenStreetMap の、本線以外の道(osmRoads: 見た目だけ。tools/haruna/osm_side_roads.py)。2m おきに区切って、近くを速く探せるように升目へ
  const osmRoads = (data.osmRoads || []).map((r, k) => (SIDE?.road === k ? { ...r, pts: SIDE.line, w: SIDE.w, side: true } : r)).map((r) => {
    const pts = [], ys = r.ys ? [] : null;   // ys: 道の高さ(秋名湖: 作るときに、ならした地形から決めてある)
    for (let k = 0; k + 1 < r.pts.length; k++) { const [ax, az] = r.pts[k], [bx, bz] = r.pts[k + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / 2)); for (let t = 0; t < m; t++) { pts.push([ax + (bx - ax) * t / m, az + (bz - az) * t / m]); if (ys) ys.push(r.ys[k] + (r.ys[k + 1] - r.ys[k]) * t / m); } }
    pts.push(r.pts[r.pts.length - 1]); if (ys) ys.push(r.ys[r.ys.length - 1]);
    // 角をならす(端は動かさない)。OSM の折れ線の角が道の上に出ないように
    for (let it = 0; it < 4; it++) for (let k = 1; k + 1 < pts.length; k++) pts[k] = [(pts[k - 1][0] + 2 * pts[k][0] + pts[k + 1][0]) / 4, (pts[k - 1][1] + 2 * pts[k][1] + pts[k + 1][1]) / 4];
    return ys ? { ...r, pts, prof: ys } : { ...r, pts };
  });
  const osmGrid = new Map();
  osmRoads.forEach((r, ri) => r.pts.forEach(([x, z], k) => { const key = GK(Math.floor(x / 16), Math.floor(z / 16)); if (!osmGrid.has(key)) osmGrid.set(key, []); osmGrid.get(key).push([ri, k]); }));
  // (x, z) が OSM の道の上(幅の半分 + margin)なら、その道。vehicle: 車の道(アスファルト・林道)だけ
  const onOsmRoad = (x, z, margin = 0, vehicle = false) => {
    if (!osmRoads.length) return null;
    const bx = Math.floor(x / 16), bz = Math.floor(z / 16);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ri, k] of osmGrid.get(GK(bx + a, bz + b)) || []) {
      const r = osmRoads[ri]; if (vehicle && r.kind === 'trail') continue;
      const [px, pz] = r.pts[k]; if (Math.hypot(px - x, pz - z) <= r.w / 2 + margin + 1) return r;
    }
    return null;
  };
  // いちばん近い OSM の道の点(reach m 以内): { r, k, d = 中心線からの距離 }
  const osmNearest = (x, z, reach) => {
    if (!osmRoads.length) return null;
    const bx = Math.floor(x / 16), bz = Math.floor(z / 16); let best = null;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ri, k] of osmGrid.get(GK(bx + a, bz + b)) || []) {
      const r = osmRoads[ri]; if (r.kind === 'trail' && !data.osmCliff) continue;   // osmCliff(秋名湖): 山道も道として高さをそろえる
      const [px, pz] = r.pts[k], dd = Math.hypot(px - x, pz - z); if (dd <= reach && (!best || dd < best.d)) best = { r, k, d: dd };
    }
    return best;
  };
  // OSM の道の高さの並び: 地形を前後 6m でならしたもの。本線の近く(12m)は本線の高さへ
  const osmProfile = (r) => {
    if (r.prof) return r.prof;
    const raw = r.pts.map(([x, z]) => H0(x, z));
    r.prof = r.pts.map(([x, z], k) => { let a = 0, c = 0; for (let j = Math.max(0, k - 6); j <= Math.min(r.pts.length - 1, k + 6); j++) { a += raw[j]; c++; }
      let y = a / c; const rd = roadAt(x, z); if (rd && rd.d < EDGE + 12) y = THREE.MathUtils.lerp(rd.y - 0.05, y, THREE.MathUtils.smoothstep(rd.d, EDGE, EDGE + 12));
      for (const L of lots) if (L.plane || L.line || L.lines) { const e = inPoly(L, x, z) ? 0 : edgeDist(L, x, z); if (e < 10) y = THREE.MathUtils.lerp(lotY(L, x, z) - 0.05, y, THREE.MathUtils.smoothstep(e, 0, 10)); }   // 傾いた平らな駐車場へは、段なしでなめらかにつなぐ
      return y; });
    return r.prof;
  };
  // 駐車場の拡張(駐車の向きの枠・看板があるもの)。草むら・芝生の板はここだけ
  const parkAprons = aprons.filter((A) => (data.parkGuides || []).concat(data.signs || []).some((g) => inPoly(A, g[0], g[1]) || edgeDist(A, g[0], g[1]) < 40));
  // 姫百合駐車場だけの境界線。道路側を舗装として残し、反対側を森林へ戻す。
  const parkingBoundaryA = [-1560, 1770], parkingBoundaryB = [-1537, 1818];
  const boundarySide = (x, z) => (parkingBoundaryB[0] - parkingBoundaryA[0]) * (z - parkingBoundaryA[1])
    - (parkingBoundaryB[1] - parkingBoundaryA[1]) * (x - parkingBoundaryA[0]);
  const roadSideSign = Math.sign(boundarySide(route[data.goal ?? n - 1].x, route[data.goal ?? n - 1].z)) || -1;
  const clipParkingToRoadSide = (pts) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const da = boundarySide(a[0], a[1]) * roadSideSign, db = boundarySide(b[0], b[1]) * roadSideSign;
      const ina = da >= 0, inb = db >= 0;
      if (ina) out.push(a);
      if (ina !== inb) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  };
  for (const P of parkings) { P.pts = clipParkingToRoadSide(P.pts); Object.assign(P, region(P.pts)); }
  // 北側を直線で切る(絵の赤線。おおまかな位置)。線の南側(駐車場のまん中の側)だけ残す
  {
    const A = [-1563.7, 1785.9], B = [-1499.3, 1762.9], sideOf = (x, z) => (B[0] - A[0]) * (z - A[1]) - (B[1] - A[1]) * (x - A[0]), keep = Math.sign(sideOf(-1520, 1795));
    for (const P of parkings) {
      const out = [];
      for (let i = 0; i < P.pts.length; i++) {
        const a = P.pts[i], b = P.pts[(i + 1) % P.pts.length], da = sideOf(a[0], a[1]) * keep, db = sideOf(b[0], b[1]) * keep;
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      if (out.length >= 3) { P.pts = out; Object.assign(P, region(P.pts)); }
    }
  }
  // 既存2棟を撤去し、指定座標に新しい木造トイレを1棟だけ設置。
  const toiletPts = akagi ? [[-1538.5, 1796]] : [];   // 絵の赤丸の位置
  const inAny = (list, x, z) => list.some((P) => inPoly(P, x, z));
  // 駐車場の角で道から 10m 以内のものは、道の路肩まで寄せる(道と駐車場の間にすき間を作らない)
  for (const P of parkings) {
    P.pts = P.pts.map(([x, z]) => { const r = roadAt(x, z); if (!r || r.d > EDGE + 10 || r.d < 0.01) return [x, z];
      const q = route[r.i], k = (EDGE - 0.2) / r.d; return [q.x + (x - q.x) * k, q.z + (z - q.z) * k]; });
    Object.assign(P, region(P.pts));
  }
  const PARK_DROP = 0;         // 駐車場の高さ = いちばん近い所の道の高さ(そこが出入口のスロープ)
  const PARK_RAMP_ANGLE = 15;
  for (const P of parkings) {
    let best = null;
    for (const q of P.pts) {
      const r = roadAt(q[0], q[1]);
      if (r && (!best || r.d < best.d)) best = r;
    }
    const roadY = best ? best.y : route[nearestRoute(P.pts[0][0], P.pts[0][1]).i].y;
    P.roadY = roadY;
    P.y = roadY - PARK_DROP;
    // ゴール(姫百合側)に最も近い道路境界を、駐車場の出入口とする。
    const target = route[data.goal ?? n - 1];
    let entrance = null;
    for (const q of P.pts) {
      const r = roadAt(q[0], q[1]);
      if (!r) continue;
      const d = Math.hypot(q[0] - target.x, q[1] - target.z);
      if (!entrance || d < entrance.d) entrance = { d, s: routeS[r.i] };
    }
    P.rampS = entrance ? entrance.s : routeS[nearestRoute(P.pts[0][0], P.pts[0][1]).i];
    // 出入口: 駐車場が道に接している区間の北の端。駐車場の高さは、そこの道の高さに合わせる(スロープの所で段差なし)
    const touch = [];
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) if (inPoly(P, route[i].x + tangents[i].x * sd * (EDGE + 0.8), route[i].z + tangents[i].z * sd * (EDGE + 0.8))) { touch.push(i); break; }
    // 絵の赤枠: 接している区間の北の端(下り側の端)。幅 6m ぶんが入るよう、端から 2 点(6m)手前をまん中にする
    if (touch.length) P.touchEnd = touch[touch.length - 1];
    if (touch.length) { const mid = touch[Math.max(0, touch.length - 3)]; P.rampS = routeS[mid]; P.roadY = route[mid].y; P.y = P.roadY - PARK_DROP; }
  }
  const PARK_ENTRANCE_HALF_LENGTH = 3;  // 出入口のスロープの幅は車 2 台ぶん(6m)。それ以外は段差(コンクリートの壁)
  const rampInfo = (P, x, z) => {
    const r = roadAt(x, z);
    if (!r || Math.abs(routeS[r.i] - P.rampS) > PARK_ENTRANCE_HALF_LENGTH) return null;
    // 姫百合駐車場に面した黄色指定区間だけ。反対側・離れた道路は対象外。
    if (edgeDist(P, x, z) > 2.5) return null;
    const rise = Math.abs(r.y - P.y);
    const length = rise / Math.tan(PARK_RAMP_ANGLE * Math.PI / 180);
    return { r, length };
  };
  const nearParkingEntrance = (x, z) => parkings.some((P) => !!rampInfo(P, x, z));
  const PARK_BLEND = 8;   // 駐車場のまわり 8m で元の地面へなめらかに戻す
  const parkingRampHeight = (P, x, z) => {
    const info = rampInfo(P, x, z);
    if (!info || info.length < 0.02 || info.r.d < EDGE || info.r.d > EDGE + info.length) return null;
    // 低い段差だけ、実際の高低差に応じた15度スロープで接続。
    const t = THREE.MathUtils.clamp((info.r.d - EDGE) / info.length, 0, 1);
    return THREE.MathUtils.lerp(info.r.y - 0.05, P.y - 0.05, t);
  };
  const APRON_BLEND = 6;
  // 横道の高さの並び(2m おき): 入口は本線の高さ、奥は元の地面。坂は 10% まで、前後でならす
  const sideProfile = (S) => {
    if (S.prof) return S.prof;
    const r0 = roadAt(S.cl[0][0], S.cl[0][1]), y0 = r0 ? r0.y - 0.05 : H0(S.cl[0][0], S.cl[0][1]);
    let p = S.cl.map(([x, z, t]) => THREE.MathUtils.lerp(y0, H0(x, z), THREE.MathUtils.smoothstep(t, 8, 30)));
    for (let it = 0; it < 3; it++) {
      for (let k = 1; k < p.length; k++) p[k] = THREE.MathUtils.clamp(p[k], p[k - 1] - 0.2, p[k - 1] + 0.2);
      p = p.map((_, k) => { let s2 = 0, c = 0; for (let j = Math.max(1, k - 4); j <= Math.min(p.length - 1, k + 4); j++) { s2 += p[j]; c++; } return k === 0 ? y0 : s2 / c; });
    }
    p[0] = y0; for (let k = 1; k < p.length; k++) p[k] = THREE.MathUtils.clamp(p[k], p[k - 1] - 0.2, p[k - 1] + 0.2);
    S.prof = p; return p;
  };
  // 足した所(アスファルト・砂の板)の下の地面は少し下げる(升目の地面が板の上へ出て、板が隠れないように)
  // 待避所は「道の幅が広がった所」: 地面そのものを道の高さにする(H)ので下げない。OSM の道の下だけ少し下げる
  // アスファルトを足した所(待避所・つなぎ)の下の地面は少し下げて、板とちらつかないようにする(ほかは下げない)
  // 崖の駐車場(cliff)の中とふちの外 6m は(道のふちの列は除く)、ほかの地面(粗い升目・道わきの地面)を駐車場とまわりの地面の両方より 1m 下へ沈める(上には別に細かい地面と崖の側面を作る)
  const CLIFF_CL = EDGE + DITCH + 0.6;   // 道わきの地面の 4 列目(側溝の外)の線
  const cliffSink = (x, z) => { let s = 0; if (!lots.some((L) => L.cliff)) return 0; const rd0 = roadAt(x, z); if (rd0 && rd0.d < EDGE + 0.3) return 0; if (rd0 && rd0.d < CLIFF_CL + 0.05 && !lots.some((L) => L.cliff && (inPoly(L, x, z) || edgeDist(L, x, z) < 3))) return 0;   // 側溝の所は、駐車場の近く(3m)でなければ下げない
    for (const L of lots) { if (!L.cliff || x < L.x0 - 6 || x > L.x1 + 6 || z < L.z0 - 6 || z > L.z1 + 6) continue; if (inPoly(L, x, z)) s = Math.max(s, 1.3); else if (edgeDist(L, x, z) < 6) s = Math.max(s, Math.max(0, H(x, z) - lotY(L, x, z)) + 1.3); } return s; };
  const underFlat = (x, z) => cliffSink(x, z) || (onOsmRoad(x, z, 0.6, true) ? 0.12 : 0) || (lots.some((A) => x >= A.x0 - 1 && x <= A.x1 + 1 && z >= A.z0 - 1 && z <= A.z1 + 1 && (inPoly(A, x, z) || edgeDist(A, x, z) < 1)) ? 0.3 : slabs.some((A) => x >= A.x0 && x <= A.x1 && z >= A.z0 && z <= A.z1 && inPoly(A, x, z)) ? 0.25 : aprons.some((A) => x >= A.x0 && x <= A.x1 && z >= A.z0 && z <= A.z1 && inPoly(A, x, z)) ? 0.2 : 0);   // 板の駐車場の下の地面は 25cm 下げる
  // 歩道: 塗った紫の線を、道の点ごとの「左・右に歩道あり」に置きかえる(路肩をのばした帯として、道に沿って作る)
  const WALK = 2.0, walk = [new Uint8Array(n), new Uint8Array(n)];   // [左, 右]
  for (const line of [...(data.sidewalks || []), ...(real && data.sidewalksReal || [])]) for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / 1.5));
    for (let t = 0; t <= m; t++) { const x = ax + (bx - ax) * t / m, z = az + (bz - az) * t / m, r = nearestRoute(x, z); if (r.i < 0 || r.d > EDGE + 4) continue;
      const q = route[r.i], nn = tangents[r.i]; walk[(x - q.x) * nn.x + (z - q.z) * nn.z > 0 ? 0 : 1][r.i] = 1; }
  }
  for (const w of walk) {   // 3 点(9m)までのすき間はつなぎ、3 点より短い切れはしは消す
    for (let i = 0; i < n; i++) if (!w[i]) { let j = i; while (j < n && !w[j]) j++; if (i > 0 && j < n && j - i <= 3) for (let k = i; k < j; k++) w[k] = 1; i = j; }
    for (let i = 0; i < n; i++) if (w[i]) { let j = i; while (j < n && w[j]) j++; if (j - i < 3) for (let k = i; k < j; k++) w[k] = 0; i = j; }
  }
  // 道のふちでは道の高さ、grade m 先で元の地形。元の地形の傾きに、ふちの高さの差を均等に足すので、坂の角度が途中で変わらない
  const gradeY = (A, x, z, r) => {
    const e = r.d - EDGE; if (e <= 0) return r.y - 0.05; if (e >= A.grade) return T(x, z);
    const q = route[r.i], nn = tangents[r.i], sd = (x - q.x) * nn.x + (z - q.z) * nn.z > 0 ? 1 : -1;
    return T(x, z) - (T(x - nn.x * sd * e, z - nn.z * sd * e) - (r.y - 0.05)) * (1 - e / A.grade);
  };
  let regradeY = null;   // 榛名湖: 作りなおした地面の高さ(js/harunako-regrade.js)
  const H = (x, z) => {
    if (regradeY) { const y = regradeY(x, z); if (y != null) return y; }
    let h = H0(x, z);
    const lg = legsAt(x, z); if (lg.length && lg[0].d <= EDGE) return h;   // 道路面は一切変更しない
    // 本線から駐車場への進入路(accessRoads: { line: [[x, z, 高さ], ...], half, blend }): 中心線の高さで、横は水平。まわり blend m で元の斜面へ(斜面を削る・盛る)。本線のそばでは本線の高さ
    for (const A of access) { if (x < A.x0 || x > A.x1 || z < A.z0 || z > A.z1) continue; let bd = 1e9, y = 0; for (let k = 0; k + 1 < A.line.length; k++) { const [ax, az, ay] = A.line[k], [bx, bz, by] = A.line[k + 1], dx = bx - ax, dz = bz - az, t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; y = ay + (by - ay) * t; } }
      const e = bd - A.half; if (e >= A.blend) continue; const r = roadAt(x, z); if (r) y = THREE.MathUtils.lerp(r.y - 0.05, y, THREE.MathUtils.smoothstep(r.d - EDGE, 0, 7)); if (e <= 0) return y; h = THREE.MathUtils.lerp(y, h, THREE.MathUtils.smoothstep(e, 0, A.blend)); }
    // 本線とのつなぎ目(rampAreas: { pts, blend }): 中は本線の路面の高さ(側溝・段差なし)、外へ blend m で元の地面へ
    for (const A of rampAreas) { if (x < A.x0 - A.blend || x > A.x1 + A.blend || z < A.z0 - A.blend || z > A.z1 + A.blend) continue; const e = inPoly(A, x, z) ? 0 : edgeDist(A, x, z); if (e >= A.blend) continue; const r = roadAt(x, z); if (!r) continue; const y = A.grade ? gradeY(A, x, z, r) : r.y - 0.05; if (e <= 0) return y; h = THREE.MathUtils.lerp(y, h, THREE.MathUtils.smoothstep(e, 0, A.blend)); }   // grade: 道のふちから grade m かけて、段差を作らずに一定の坂で元の地面へ
    if (lg.length && lg[0].d < EDGE + WALK + 4) {   // 歩道: 路肩の外 2m は道の高さ(歩道の板の下)。その先 4m で元の地面へ
      const i = lg[0].i, q = route[i], nn = tangents[i], sd = (x - q.x) * nn.x + (z - q.z) * nn.z > 0 ? 0 : 1;
      if (walk[sd][i]) { const e = lg[0].d - EDGE - WALK; if (e <= 0) return lg[0].y - 0.05; h = THREE.MathUtils.lerp(lg[0].y - 0.05, h, THREE.MathUtils.smoothstep(e, 0, 4)); }
    }
    for (const L of lots) { if (x < L.x0 - 4 || x > L.x1 + 4 || z < L.z0 - 4 || z > L.z1 + 4) continue; const y = lotY(L, x, z) - 0.05; if (inPoly(L, x, z)) return y; if (L.cliff) continue; const e = edgeDist(L, x, z); if (e < 4) h = THREE.MathUtils.lerp(y, h, THREE.MathUtils.smoothstep(e, 0, 4)); }
    for (const S of slabs) if (x >= S.x0 && x <= S.x1 && z >= S.z0 && z <= S.z1 && inPoly(S, x, z)) { const k = nearestRoute(x, z, 4); if (k.i >= 0) return route[k.i].y + 0.06; }   // 板の駐車場(切った所より先に見る)。高さは板の上面(車が埋まらないように)
    if (inCut(x, z)) return h;
    { // OSM の脇道: 道の上は道の高さ、両わき 4m で元の地面へ
      const o = osmNearest(x, z, 12);
      if (o && !data.osmPaintOnly) { const y = osmProfile(o.r)[o.k], e = o.d - o.r.w / 2 - (data.osmCliff ? 0.55 : 0.6); if (e <= 0) return y; if (e < 4 && !data.osmCliff) h = THREE.MathUtils.lerp(y, h, THREE.MathUtils.smoothstep(e, 0, 4)); }   // osmCliff: 道の外は元の地面のまま(段差)
    }
    for (const S of sideRoads) {   // 一車線の横道: 坂をゆるめた高さの並び(prof)に沿う。まわり 6m で元の地面へ
      if (x < S.x0 - APRON_BLEND || x > S.x1 + APRON_BLEND || z < S.z0 - APRON_BLEND || z > S.z1 + APRON_BLEND) continue;
      const t = (x - S.a[0]) * S.ux + (z - S.a[1]) * S.uz, off = Math.abs(-(x - S.a[0]) * S.uz + (z - S.a[1]) * S.ux);
      if (t < S.cl[0][2] - APRON_BLEND || t > S.L + APRON_BLEND) continue;
      const pr = sideProfile(S), f = THREE.MathUtils.clamp((t - S.cl[0][2]) / 2, 0, pr.length - 1.001), k = Math.floor(f), y = pr[k] + (pr[k + 1] - pr[k]) * (f - k);
      const e = Math.max(off - S.hw, t - S.L, S.cl[0][2] - t);
      if (e <= 0) return y;
      if (e < APRON_BLEND) h = THREE.MathUtils.lerp(y, h, THREE.MathUtils.smoothstep(e, 0, APRON_BLEND));
    }
    for (const A of flats) {   // アスファルト・砂を足した所: いちばん近い道の高さ。まわり 6m で元の地面へなめらかに戻す
      if (A.cl || x < A.x0 - APRON_BLEND || x > A.x1 + APRON_BLEND || z < A.z0 - APRON_BLEND || z > A.z1 + APRON_BLEND) continue;
      const r = roadAt(x, z); if (!r) continue;
      const flat = THREE.MathUtils.lerp(r.y - 0.05, h, THREE.MathUtils.smoothstep(r.d, 18, 32));
      if (inPoly(A, x, z)) return flat;
      const d = edgeDist(A, x, z); if (d < APRON_BLEND) h = THREE.MathUtils.lerp(flat, h, THREE.MathUtils.smoothstep(d, 0, APRON_BLEND));
    }
    for (const P of parkings) {
      if (x < P.x0 - PARK_BLEND || x > P.x1 + PARK_BLEND || z < P.z0 - PARK_BLEND || z > P.z1 + PARK_BLEND) continue;
      if (inPoly(P, x, z)) return parkingRampHeight(P, x, z) ?? (P.y - 0.05);
      const d = edgeDist(P, x, z); if (d < PARK_BLEND) h = THREE.MathUtils.lerp(P.y - 0.05, h, THREE.MathUtils.smoothstep(d, 0, PARK_BLEND));
    }
    return h;
  };
  const H0 = (x, z) => {
    let h = T(x, z);
    const legs = legsAt(x, z);
    for (let k = legs.length - 1; k >= 0; k--) {   // 近い道ほどあとで(強く)効かせる
      const { d, y } = legs[k], e = d - EDGE;
      if (e <= 0) return y - 0.05;
      if (data.roadBlend) { h = THREE.MathUtils.lerp(y - 0.05, h, THREE.MathUtils.smoothstep(e, 0, data.roadBlend)); continue; }   // 秋名湖: 道の高さから roadBlend m かけて元の地形へなめらかに(段差・急な土手を作らない)
      h = THREE.MathUtils.clamp(h, y - 0.1 - FILL * Math.max(0, e - 0.3), y - 0.1 + CUT * Math.max(0, e - DITCH));
    }
    return h;
  };
  const onWalk = (x, z) => { const q = nearestRoute(x, z); return q.i >= 0 && q.d < EDGE + WALK + .4 && walk[(x - route[q.i].x) * tangents[q.i].x + (z - route[q.i].z) * tangents[q.i].z > 0 ? 0 : 1][q.i] === 1; };   // 歩道の上(車道との間もふくむ)
  // 舗装のふちの外の細かい地面(榛名山の実写風)
  const verge = real && !akagi ? vergeMaker({ shapes: [...lots.filter((L) => !L.cliff), ...aprons.map((A) => ({ ...A, holes: true }))], inPoly, edgeDist, H, T, roadAt, EDGE, cuts, inCut,
    blocked: (x, z) => inAny(slabs, x, z) || sideRoads.some((P) => inPoly(P, x, z)) || onOsmRoad(x, z, 0, true) || (data.terraces || []).some((P) => inPoly((P.box ||= region(P.pts)), x, z)) }) : null;
  // 粗い地面(6m 升目)。道の両わき(細かい地面の下)は少し下げて、細かい地面から突き出ないように
  const verts = new Float32Array((cols + 1) * (lines + 1) * 3), colors = new Float32Array(verts.length);
  const dRoad = new Float32Array((cols + 1) * (lines + 1));   // 道からの距離(遠い所の地面を粗くするのに使う)
  const forest = AKAGI_FOREST, bush = AKAGI_BUSH;
  const MEADOW = [0.19, 0.29, 0.085], BUSHY = [0.085, 0.15, 0.04];   // 草原(赤で囲んだ所)、草むら(黄で囲んだ所)   // 道から離れた所: 森の下の暗い影(草は1本ずつ描かず、地面の色だけ)
  // roadBlend(秋名湖): 道わきの細かい地面の下の 6m 升目は、まわり(±6m)のいちばん低い地形まで下げる。
  //   6m 升目の三角形は、どこでも元の地形より下になる(細かい地面を突き抜けて段に見えない)。道の下はさらに 0.5m
  let hRaw = data.roadBlend ? new Float32Array((cols + 1) * (lines + 1)) : null; const _hRawDummy = 0, h0Drop = (d) => 0.5 * (1 - THREE.MathUtils.smoothstep(d, EDGE - 1.5, EDGE));   // 下げない高さ(道の下だけ 0.5m)。細かい地面が無い所はこちらに戻す
  // 6m 升目の面が元の地形より上に出る量(まわり ±6m で、升目の三角形の高さ - 地形 のいちばん大きい値)だけ下げる。平らな斜面ではほとんど下げない
  let rawG = data.roadBlend ? new Float32Array((cols + 1) * (lines + 1)) : null;   // 作るときだけ使う(使い終わったら捨てる)
  if (rawG) for (let iz = 0; iz <= lines; iz++) for (let ix = 0; ix <= cols; ix++) { const x = minX + ix * G.cell, z = minZ + iz * G.cell; if ((legsAt(x, z)[0]?.d ?? 1e9) < EDGE + STRIP + 8) rawG[iz * (cols + 1) + ix] = H(x, z); else rawG[iz * (cols + 1) + ix] = NaN; }
  const rawAt = (x, z) => { const fx = (x - minX) / G.cell, fz = (z - minZ) / G.cell, ix = Math.floor(fx), iz = Math.floor(fz); if (ix < 0 || iz < 0 || ix >= cols || iz >= lines) return NaN; const tx = fx - ix, tz = fz - iz, a = iz * (cols + 1) + ix, b = a + cols + 1, Y = (k) => rawG[k];
    return tx + tz <= 1 ? Y(a) + (Y(a + 1) - Y(a)) * tx + (Y(b) - Y(a)) * tz : Y(b + 1) + (Y(b) - Y(b + 1)) * (1 - tx) + (Y(a + 1) - Y(b + 1)) * (1 - tz); };
  const nbrDrop = (x, z, d) => { if (d > EDGE + STRIP + 1) return 0; let ex = 0; for (let dx = -6; dx <= 6; dx += 1.5) for (let dz = -6; dz <= 6; dz += 1.5) { const L = rawAt(x + dx, z + dz); if (L === L) ex = Math.max(ex, L - H(x + dx, z + dz)); } return ex + 0.15 + 0.5 * (1 - THREE.MathUtils.smoothstep(d, EDGE, EDGE + 1.5)); };
  for (let iz = 0; iz <= lines; iz++) for (let ix = 0; ix <= cols; ix++) {
    const x = minX + ix * G.cell, z = minZ + iz * G.cell, k = iz * (cols + 1) + ix, legs = legsAt(x, z);
    const d = legs.length ? legs[0].d : 1e9;
    dRoad[iz * (cols + 1) + ix] = d;
    // 2 本の道(つづら折りの上と下)の間は、道わきの細かい地面がとちゅうで止まってすき間ができるので、粗い地面を下げない(地面の下が見えないように)
    const between = !real && legs.length > 1 && legs[1].d < EDGE + STRIP + 4;
    // 傾いた平らな駐車場(plane)のまわり 8m は下げない(道わきの細かい地面が駐車場のふちで止まるので、下げると穴に見える)
    const byLot = lots.some((L) => L.plane && !L.cliff && x > L.x0 - 8 && x < L.x1 + 8 && z > L.z0 - 8 && z < L.z1 + 8 && (inPoly(L, x, z) || edgeDist(L, x, z) < 8));
    const h = H(x, z) - (byLot ? 0 : data.shallowDrop ? (data.roadBlend ? nbrDrop(x, z, d) : THREE.MathUtils.lerp(6, 0.6, between ? THREE.MathUtils.smoothstep(d, EDGE + 2, EDGE + 6) : THREE.MathUtils.smoothstep(d, EDGE + 8, EDGE + 14))) : 6) * (1 - (between ? THREE.MathUtils.smoothstep(d, EDGE + 6, EDGE + 12) : THREE.MathUtils.smoothstep(d, EDGE + STRIP - 8, EDGE + STRIP - 1))) - Math.max(underFlat(x, z), aprons.some((A) => x >= A.x0 - 7 && x <= A.x1 + 7 && z >= A.z0 - 7 && z <= A.z1 + 7 && edgeDist(A, x, z) < 6.5) ? 0.2 : 0);   // 間の所は道の近く(12m まで)だけ下げる。アスファルトを足した所のふち(升目 1 つ分)も下げる(粗い地面がふちからのぞかない)
    // shallowDrop(秋名湖): 道から 14m より先は 0.6m だけ下げる。roadBlend(地形を道へなめらかにつないだ所)では、道の下だけ 0.5m 下げ、道の外は下げない(段差の線が見えないように)。道わきの細かい地面がとちゅうで終わる所に、6m の溝ができて道や木が浮いて見えないように
    // 白線なし(plain)の脇道の近く(升目 1.5 個分)は、路面より下げる(6m 升目の地面が路面の上に四角く出ない)
    const on = osmNearest(x, z, 12); let hh = h;
    // 傾いた平らな駐車場(plane)の中は、駐車場の面より下げる(6m 升目の地面が駐車場の上に出ない)。ふちは駐車場の側面(草の色)でふさぐ
    for (const L of lots) if (L.plane && x > L.x0 - 7 && x < L.x1 + 7 && z > L.z0 - 7 && z < L.z1 + 7 && inPoly(L, x, z)) hh = Math.min(hh, lotY(L, x, z) - 0.35);
    if (on && on.r.plain && !data.osmPaintOnly) hh = Math.min(h, H(on.r.pts[on.k][0], on.r.pts[on.k][1]) - 0.25);
    // 道を先に作り、高さの差は段差(崖)にする所(osmCliff: 秋名湖)。脇道から 12m までは 6m 升目の地面を下げ、道の両わきの細かい面(段差と斜面)が覆う
    if (data.osmCliff && on) { const hw = on.r.w / 2 + 0.5, dk = (on.r.kind === 'asphalt' ? 2.5 : 0.6) * (1 - THREE.MathUtils.smoothstep(on.d, hw + 1.5, hw + 3.5)); if (dk > 0) hh = Math.min(hh, Math.min(hh, osmProfile(on.r)[on.k]) - dk); }   // 林道・山道は細いので少しだけ下げる   // 下げるのは道の近くだけ(6m 升目の三角が、両わきの面の外へはみ出して斜めに見えないように)
    if (verge) hh -= verge.sink(x, z, .6);
    verts[k * 3] = x; verts[k * 3 + 1] = hh; verts[k * 3 + 2] = z;
    if (hRaw) hRaw[k] = H(x, z) - Math.max(0, h0Drop(d));
    const mix = 0.5 + 0.5 * Math.sin(x * 0.021 + Math.sin(z * 0.017) * 2.3) * Math.sin(z * 0.013 - x * 0.007);
    const area = meadowCol(x, z) ? MEADOW : inAny(bushes, x, z) ? BUSHY : null;
    for (let c = 0; c < 3; c++) colors[k * 3 + c] = area ? area[c] * (0.92 + 0.16 * mix) : forest[c] + (bush[c] - forest[c]) * mix * (real ? 0 : 0.2)   /* 赤城山は波のしま模様なし(利用者の指示) */;
  }
  // 駐車場の中へ、外の高い地面の三角がかぶらないようにする(舗装の上に黒い森の地面が出て、影のように見えた。利用者の指示)。
  // 舗装の面に 50cm おきの点を取り、地面がそこより上なら、三角の 3 つの角を必要なだけ少し下げる
  if (real) for (const P of verge ? [...lots.filter((L) => !L.cliff), ...aprons] : parkings) {
    const flat = P.y - 0.08, pts = [], add = verge ? (x, z) => { if (!inCut(x, z)) pts.push([x, z, H(x, z) - 0.08]); } : (x, z) => pts.push([x, z, flat]), gap = verge ? 1 : .5;
    for (let x = P.x0; x <= P.x1; x += gap) for (let z = P.z0; z <= P.z1; z += gap) if (inPoly(P, x, z)) add(x, z);
    P.pts.forEach(([x, z], i) => { const [u, v] = P.pts[(i + 1) % P.pts.length], m = Math.ceil(Math.hypot(u - x, v - z) / 0.5); for (let k = 0; k < m; k++) add(x + (u - x) * k / m, z + (v - z) * k / m); });
    for (let pass = 0, hit = true; pass < 40 && hit; pass++) {
      hit = false;
      for (const [x, z, top] of pts) {
        const fx = (x - minX) / G.cell, fz = (z - minZ) / G.cell, ix = Math.floor(fx), iz = Math.floor(fz); if (ix < 0 || iz < 0 || ix >= cols || iz >= lines) continue;
        const tx = fx - ix, tz = fz - iz, a = iz * (cols + 1) + ix, b = a + cols + 1;
        const w = tx + tz <= 1 ? [[a, 1 - tx - tz], [a + 1, tx], [b, tz]] : [[b + 1, tx + tz - 1], [b, 1 - tx], [a + 1, 1 - tz]];
        const over = w.reduce((q, [k, t]) => q + verts[k * 3 + 1] * t, 0) - top; if (over < 0.002) continue;
        const sum = w.reduce((q, [, t]) => q + t * t, 0); for (const [k, t] of w) verts[k * 3 + 1] -= over * t / sum; hit = true;
      }
    }
  }
  // 三角形: 道から遠い所(コース外の山。利用者の指示)は 4×4 升目(24m)を 1 つの区画にまとめて粗く描く。
  //   区画のまん中の点から、ふちの点へ扇形に張る。となりが細かい所の辺だけ、ふちの点をすべて使う(すき間ができない)
  // 三角形: 道から遠い所(コース外の山。利用者の指示)は粗く描く。90m 以上: 4×4 升目(24m)を 1 区画、500m 以上: 8×8 升目(48m)を 1 区画。
  //   区画のまん中の点から、ふちの点へ扇形に張る。ふちは、となりの区画の細かさに合わせて点を使う(すき間ができない)
  const LOD = verge ? { ...data.lod, fine: [...(data.lod?.fine || []), ...lots.concat(aprons).map((A) => A.pts)] } : data.lod || {}, CB = 4, FAR_D = 90, FAR_D2 = LOD.mid ?? 500, idx = [], bc = Math.floor(cols / CB), bl = Math.floor(lines / CB), VI = (ix, iz) => iz * (cols + 1) + ix;
  const allFar = (ix0, iz0, n, D) => { for (let iz = iz0; iz <= iz0 + n; iz++) for (let ix = ix0; ix <= ix0 + n; ix++) if (dRoad[VI(ix, iz)] < D) return false; return true; };
  const sp = new Uint8Array(bc * bl);   // 4 升目の区画ごとの細かさ: 1 = 6m 升目のまま、4 = 24m、8 = 48m(の一部)
  for (let by = 0; by < bl; by++) for (let bx = 0; bx < bc; bx++) sp[by * bc + bx] = allFar(bx * CB, by * CB, CB, LOD.near ?? FAR_D) ? 4 : 1;
  // 細かいまま残す所(lod.fine の多角形: 榛名湖の湖側・榛名富士。利用者の指示)
  if (LOD.fine) { const polys = LOD.fine.map((pts) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return { pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; });
    for (let by = 0; by < bl; by++) for (let bx = 0; bx < bc; bx++) { if (sp[by * bc + bx] === 1) continue;
      const x = minX + (bx + 0.5) * CB * G.cell, z = minZ + (by + 0.5) * CB * G.cell, r = CB * G.cell * 0.75;
      if (polys.some((A) => x > A.x0 - r && x < A.x1 + r && z > A.z0 - r && z < A.z1 + r && (inPoly(A, x, z) || edgeDist(A, x, z) < r))) sp[by * bc + bx] = 1; } }
  // 脇道(OSM の車の道)のまわりも、本線と同じく near m までは 6m 升目(路面の上に粗い地面が出ないように)
  if (LOD.near != null && osmRoads.length) for (let by = 0; by < bl; by++) for (let bx = 0; bx < bc; bx++) { if (sp[by * bc + bx] === 1) continue;
    const x = minX + (bx + 0.5) * CB * G.cell, z = minZ + (by + 0.5) * CB * G.cell; if (osmNearest(x, z, LOD.near + CB * G.cell * 0.75)) sp[by * bc + bx] = 1; }
  // コースから見える稜線(空との境目。tools/gunma/ridge_keep.mjs で前もって求めた点)のまわりは細かいまま(尾根の線をなめらかに。利用者の指示)
  const ridge = new Uint8Array(bc * bl), RIDGE_FINE = globalThis.__ridgeFine ?? false;   // 稜線: 48m にはしない(24m まで)。RIDGE_FINE なら 6m のまま
  for (const [x, z] of data.ridgeKeep || []) { const ix = Math.round((x - minX) / G.cell), iz = Math.round((z - minZ) / G.cell);
    for (let jz = iz - 1; jz <= iz; jz++) for (let jx = ix - 1; jx <= ix; jx++) { const bx = Math.floor(jx / CB), by = Math.floor(jz / CB); if (bx >= 0 && by >= 0 && bx < bc && by < bl) ridge[by * bc + bx] = 1; } }
  for (let k = 0; k < bc * bl; k++) if (ridge[k] && sp[k] === 4 && RIDGE_FINE) sp[k] = 1;
  for (let by = 0; by + 1 < bl; by += 2) for (let bx = 0; bx + 1 < bc; bx += 2) if (allFar(bx * CB, by * CB, 2 * CB, FAR_D2) && sp[by * bc + bx] === 4 && sp[by * bc + bx + 1] === 4 && sp[(by + 1) * bc + bx] === 4 && sp[(by + 1) * bc + bx + 1] === 4 && !ridge[by * bc + bx] && !ridge[by * bc + bx + 1] && !ridge[(by + 1) * bc + bx] && !ridge[(by + 1) * bc + bx + 1]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) sp[(by + dy) * bc + bx + dx] = 8;
  const spAt = (bx, by) => (bx < 0 || by < 0 || bx >= bc || by >= bl ? 8 : sp[by * bc + bx]);
  // コースから絶対に見えない区画(tools/gunma/hidden_ground.mjs で前もって求めた所)は描かない(利用者の指示)
  const hideB = new Uint8Array(bc * bl);
  for (const [x, z] of data.hideGround || []) { const bx = Math.round((x - minX) / G.cell / CB), by = Math.round((z - minZ) / G.cell / CB); if (bx >= 0 && by >= 0 && bx < bc && by < bl) hideB[by * bc + bx] = 1; }
  for (let iz = 0; iz < lines; iz++) for (let ix = 0; ix < cols; ix++) {
    const bx = Math.floor(ix / CB), by = Math.floor(iz / CB); if (bx < bc && by < bl && (sp[by * bc + bx] > 1 || hideB[by * bc + bx])) continue;
    const a = VI(ix, iz), b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  // 扇形: 区画(左上 x0, z0、大きさ n 升目、細かさ S)のふちを、時計回りに 4 本の辺で回る。辺は 4 升目ごとに、となりの細かさ(と自分の細かさの小さい方)で点を打つ
  const fanRing = (x0, z0, n, S, bx0, by0) => {
    const ring = [], m = n / CB;
    const sides = [   // [辺の始まりからの点(k 升目), となりの 4 区画]
      [(k) => VI(x0 + k, z0), (q) => spAt(bx0 + q, by0 - 1)],
      [(k) => VI(x0 + n, z0 + k), (q) => spAt(bx0 + m, by0 + q)],
      [(k) => VI(x0 + n - k, z0 + n), (q) => spAt(bx0 + m - 1 - q, by0 + m)],
      [(k) => VI(x0, z0 + n - k), (q) => spAt(bx0 - 1, by0 + m - 1 - q)],
    ];
    for (const [pt, nb] of sides) {
      const st = Math.min(S, ...Array.from({ length: m }, (_, q) => nb(q)));
      if (st >= n) { ring.push(pt(0)); continue; }
      for (let q = 0; q < m; q++) { const s2 = Math.min(CB, nb(q)); for (let k = 0; k < CB; k += s2) ring.push(pt(q * CB + k)); }
    }
    return ring;
  };
  const fan = (x0, z0, n, S, bx0, by0) => {
    const c = VI(x0 + n / 2, z0 + n / 2), ring = fanRing(x0, z0, n, S, bx0, by0);
    for (let k = 0; k < ring.length; k++) idx.push(c, ring[(k + 1) % ring.length], ring[k]);   // 細かい升目と同じ向き(表が上)
  };
  // 見えている地面(粗い所は扇形の三角形)の高さ。木を、粗く描いた地面にぴったり立てるのに使う
  const visGroundY = (x, z) => {
    const fx = (x - minX) / G.cell, fz = (z - minZ) / G.cell, ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix < 0 || iz < 0 || ix >= cols || iz >= lines) return null;
    const bx = Math.floor(ix / CB), by = Math.floor(iz / CB), S = bx < bc && by < bl ? sp[by * bc + bx] : 1, Y = (k) => verts[k * 3 + 1];
    if (S === 1) { const tx = fx - ix, tz = fz - iz, a = VI(ix, iz), b = a + cols + 1;
      return tx + tz <= 1 ? Y(a) + (Y(a + 1) - Y(a)) * tx + (Y(b) - Y(a)) * tz : Y(b + 1) + (Y(b) - Y(b + 1)) * (1 - tx) + (Y(a + 1) - Y(b + 1)) * (1 - tz); }
    const bx0 = S === 8 ? bx - (bx % 2) : bx, by0 = S === 8 ? by - (by % 2) : by, n = S === 8 ? 2 * CB : CB, x0 = bx0 * CB, z0 = by0 * CB;
    const c = VI(x0 + n / 2, z0 + n / 2), ring = fanRing(x0, z0, n, S, bx0, by0), P = (k) => [verts[k * 3], verts[k * 3 + 2], verts[k * 3 + 1]], C0 = P(c);
    for (let k = 0; k < ring.length; k++) { const A = P(ring[k]), B = P(ring[(k + 1) % ring.length]);
      const d = (A[0] - C0[0]) * (B[1] - C0[1]) - (B[0] - C0[0]) * (A[1] - C0[1]); if (Math.abs(d) < 1e-9) continue;
      const u = ((x - C0[0]) * (B[1] - C0[1]) - (B[0] - C0[0]) * (z - C0[1])) / d, v = ((A[0] - C0[0]) * (z - C0[1]) - (x - C0[0]) * (A[1] - C0[1])) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return C0[2] + (A[2] - C0[2]) * u + (B[2] - C0[2]) * v; }
    return null;
  };
  for (let by = 0; by < bl; by++) for (let bx = 0; bx < bc; bx++) {
    const S = sp[by * bc + bx];
    if (S === 4) { if (!hideB[by * bc + bx]) fan(bx * CB, by * CB, CB, 4, bx, by); }
    else if (S === 8 && bx % 2 === 0 && by % 2 === 0 && !(hideB[by * bc + bx] && hideB[by * bc + bx + 1] && hideB[(by + 1) * bc + bx] && hideB[(by + 1) * bc + bx + 1])) fan(bx * CB, by * CB, 2 * CB, 8, bx, by);
  }
  const groundGeo = new THREE.BufferGeometry();
  groundGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.setIndex(dropSunk(idx, G.sunk)); groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  ground.name = 'AkagiGround';
  // 地面の高さ(車・木の置き場所)は H をそのまま使う(道のわきの崖・斜面も正しい高さ)
  // 車が走る地面の高さ。shallowDrop(秋名湖)では、道わきの細かい地面より外は、見えている(粗く描いた)地面の高さ(車が浮いて見えないように)
  // roadBlend(秋名湖): 道わきの細かい地面の上では、車はその三角形の高さを走る(見た目の地面と高さが一致する。利用者の指示)
  let stripY = null;
  const Hv = !data.shallowDrop ? H : (x, z) => { if (regradeY) { const y = regradeY(x, z); if (y != null) return y; } const r = roadAt(x, z); if (r && r.d < EDGE) return H(x, z); const sy = stripY ? stripY(x, z) : null; if (sy != null) return sy; if (r && r.d < EDGE + STRIP - 1) return H(x, z); return visGroundY(x, z) ?? H(x, z); };
  const groundHeightAt = (x, z) => Hv(x, z);
  const groundNormalAt = (x, z) => new THREE.Vector3(Hv(x - 1, z) - Hv(x + 1, z), 2, Hv(x, z - 1) - Hv(x, z + 1)).normalize();
  const terrainHeightAt = (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ ? -Infinity : Hv(x, z));

  const farHazeU = { value: new THREE.Color(0.49, 0.56, 0.62) };   // 遠景の山のモヤの色
  const nfAmtU = { value: 0 }, nfColU = { value: new THREE.Color(...(data.nightFar || [0, 0, 0])) };   // nightFar(榛名湖): 夜だけ、遠くの地面(山)を暗いグレーの霞にする
  // 地図の外の遠い地面。data.far(80m 升目、tools/haruna/make_far.py)があれば、その本当の高さ。なければ 60m 升目・半径 6km で地形の端のまま。内側と重なる所は下げる
  // 地図の外の遠い地面の三角形(利用者の指示): 中の地面の下に沈めた所は描かない。B×B 升目を 1 区画にまとめて扇形に張る。
  //   コースから見える稜線(data.ridgeKeepFar)と、中の地面とのさかい目の区画は細かいまま。となりが細かい辺は、ふちの点をすべて使う(すき間なし)
  const farIndex = (nx, nz, ox, oz, cell, inside, B) => {
    const V = (i, j) => j * nx + i, bw = Math.floor((nx - 1) / B), bh = Math.floor((nz - 1) / B), st = new Uint8Array(bw * bh);   // 0 = 粗い、1 = 細かい、2 = 描かない
    const keep = new Uint8Array(nx * nz);
    for (const [x, z] of data.ridgeKeepFar || []) { const i = Math.round((x - ox) / cell), j = Math.round((z - oz) / cell); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (i + di >= 0 && j + dj >= 0 && i + di < nx && j + dj < nz) keep[V(i + di, j + dj)] = 1; }
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let nIn = 0, nK = 0; for (let j = by * B; j <= by * B + B; j++) for (let i = bx * B; i <= bx * B + B; i++) { nIn += inside[V(i, j)]; nK += keep[V(i, j)]; }
      st[by * bw + bx] = nIn === (B + 1) * (B + 1) ? 2 : nIn || nK ? 1 : 0;
    }
    const stAt = (bx, by) => (bx < 0 || by < 0 || bx >= bw || by >= bh ? 0 : st[by * bw + bx]), idx = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const bx = Math.floor(i / B), by = Math.floor(j / B); if (bx < bw && by < bh && st[by * bw + bx] !== 1) continue;
      const a = V(i, j), b = a + nx; if (inside[a] && inside[a + 1] && inside[b] && inside[b + 1]) continue;   // 中の地面の下(見えない)
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      if (st[by * bw + bx] !== 0) continue;
      const x0 = bx * B, z0 = by * B, c = V(x0 + B / 2, z0 + B / 2), ring = [];
      const side = (pt, fine) => { if (!fine) { ring.push(pt(0)); return; } for (let k = 0; k < B; k++) ring.push(pt(k)); };
      side((k) => V(x0 + k, z0), stAt(bx, by - 1) === 1);
      side((k) => V(x0 + B, z0 + k), stAt(bx + 1, by) === 1);
      side((k) => V(x0 + B - k, z0 + B), stAt(bx, by + 1) === 1);
      side((k) => V(x0, z0 + B - k), stAt(bx - 1, by) === 1);
      for (let k = 0; k < ring.length; k++) idx.push(c, ring[(k + 1) % ring.length], ring[k]);
    }
    return idx;
  };
  if (data.far) {
    // 中景(data.mid: 24m 升目、榛名湖)があれば、その中の遠景は下げて隠す。中景の中は中の地面の下を隠す
    const M = data.mid, inG = (x, z, m) => x > minX + m && x < maxX - m && z > minZ + m && z < maxZ - m;
    const inM = (x, z, m) => !!M && x > M.x0 + m && x < M.x0 + (M.nx - 1) * M.cell - m && z > M.z0 + m && z < M.z0 + (M.nz - 1) * M.cell - m;
    const farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    farHazeU.value.setRGB(0.49, 0.56, 0.62);   // 昼のモヤの色(夜は setNight で黒に近い濃いグレー)
    farMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHazeD;').replace('#include <project_vertex>', '#include <project_vertex>\nvHazeD = length(mvPosition.xyz);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHazeD;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat hz = 0.22 * smoothstep(1800.0, 2400.0, vHazeD) + 0.22 * smoothstep(3500.0, 4200.0, vHazeD) + 0.22 * smoothstep(5500.0, 6300.0, vHazeD) + 0.2 * smoothstep(8000.0, 9000.0, vHazeD);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, farHazeColor, hz);').replace('#include <common>', '#include <common>\nuniform vec3 farHazeColor;');
      sh.uniforms.farHazeColor = farHazeU;
    };
    // 升目の地面を 1 枚作る。hidden(x, z) の点は下へ(上の地面の下に隠す)、B×B 升目を 1 区画にまとめる(夜は B2)
    const farGrid = (F, hidden, under, B, B2, name) => {
      const fv = [], fc = [], C1 = new THREE.Color(), inF = new Uint8Array(F.nx * F.nz);
      for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) {
        const x = F.x0 + i * F.cell, z = F.z0 + j * F.cell, hid = hidden(x, z), y = F.h[j * F.nx + i];
        inF[j * F.nx + i] = hid ? 1 : 0;
        fv.push(x, hid ? under(x, z, y) - 40 : y - 0.3, z);
        const hi = THREE.MathUtils.smoothstep(y, 300, 800), n = 0.5 + 0.5 * Math.sin(x * 0.013 + Math.sin(z * 0.011) * 2);
        const kk = real ? 1.2 : 0.85, kn = real ? 0 : 0.06; C1.setRGB(forest[0] * (kk + kn * n) + 0.02 * hi, forest[1] * (kk + kn * n) + 0.015 * hi, forest[2] * (kk + kn * n) + 0.01 * hi); fc.push(C1.r, C1.g, C1.b);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fv, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); g.setIndex(dropSunk(farIndex(F.nx, F.nz, F.x0, F.z0, F.cell, inF, B), F.sunk)); g.computeVertexNormals();
      const m1 = new THREE.Mesh(g, farMat); m1.name = name; scenery.add(m1);
      // 夜の遠い地面: もっと大きい区画にまとめる。稜線のシルエットは残る
      const g2 = g.clone(); g2.setIndex(dropSunk(farIndex(F.nx, F.nz, F.x0, F.z0, F.cell, inF, B2), F.sunk)); const m2 = new THREE.Mesh(g2, farMat); m2.name = name + '-night'; m2.visible = false; scenery.add(m2); nightSwap.push([m1, m2]);
      lake?.roundCrests(g,F,inF);
      lake?.roundCrests(g2,F,inF);
    };
    // 中景(24m 升目): 道から遠いので 48m(2×2 升目)にまとめる。中の地面とのさかい目と稜線は 24m のまま
    if (M) farGrid(M, (x, z) => inG(x, z, 30), (x, z) => groundHeightAt(x, z), 2, 4, 'AkagiMidGround');
    const F = data.far;
    farGrid(F, (x, z) => inG(x, z, 60) || inM(x, z, F.cell), (x, z, y) => (inG(x, z, 0) ? groundHeightAt(x, z) : y), 4, 8, 'AkagiFarGround');
    // 湖(榛名湖など): 平らな水面
    for (const W of F.water || []) {
      const shape = new THREE.Shape(W.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const wm = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0x3f6f86, side: THREE.DoubleSide }));
      wm.rotation.x = -Math.PI / 2; wm.position.y = W.y + (W.lift ?? 1.6); wm.name = 'AkagiFarLake'; scenery.add(wm);
      lakes.push({ pts: W.pts, y: wm.position.y });   // 湖の形と水面の高さ(水面のモヤに使う)   // lift: 水面を地形より上げる量(榛名山の遠景は 1.6m、榛名湖は湖面の高さそのまま)
      // sparkleWater(秋名湖): 太陽の光がきらめく水面。景色の映り込みは使わず、計算だけの細かい波で、太陽の方向に光の帯と粒のきらめきを出す(軽い)
      if (data.sparkleWater && data.sun) {
        const WU = { swTime: { value: 0 }, swSun: { value: new THREE.Vector3(...data.sun).normalize() }, swCam: { value: new THREE.Vector3() } };   // swCam: カメラの位置(Lambert の材質には cameraPosition が渡らないので自分で渡す)
        wm.material.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, WU);
          sh.vertexShader = 'varying vec3 swW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nswW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = 'uniform float swTime;\nuniform vec3 swSun, swCam;\nvarying vec3 swW;\n'
            + 'float swH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n'
            + sh.fragmentShader.replace('#include <fog_fragment>', `
            {
              vec2 p = swW.xz; float t = swTime;
              // 向きと細かさのちがう波を重ねる(傾きだけを計算)。大きめで高めの波(荒い水面)
              // 遠く(1 画素が大きい所)では、細かい波ほど消していく(細かすぎる波がモアレのしまに見えないように)
              float fw = max(length(fwidth(p)), 1e-4); vec2 g = vec2(0.0);
              #define SWW(dx, dy, k, sp, a) g += vec2(dx, dy) * cos(dot(p, vec2(dx, dy)) * (k) + t * (sp)) * (a) * clamp((6.2832 / (k) / fw - 3.0) / 5.0, 0.0, 1.0);
              SWW(0.80, 0.60, 0.16, 0.6, 0.20)
              SWW(-0.50, 0.87, 0.27, 0.9, 0.15)
              SWW(0.97, -0.26, 0.45, 1.3, 0.11)
              SWW(-0.71, -0.71, 0.75, 1.7, 0.08)
              SWW(0.26, 0.97, 1.25, 2.2, 0.055)
              SWW(-0.94, 0.34, 2.10, 2.8, 0.035)
              vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
              vec3 V = normalize(swCam - swW);
              vec3 R = reflect(-V, n);
              float s = max(dot(R, swSun), 0.0);
              float fres = pow(1.0 - max(dot(V, n), 0.0), 4.0);
              gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.62, 0.74, 0.86), fres * 0.55);   // 遠くの水面は空の色に寄せる
              float path = pow(s, 12.0) * 0.35;                                                  // 太陽の方向の光の帯
              // 波の小さな面(升目ごとに向きがばらばら、時間で入れかわる)が太陽を映した所だけ、きらっと光る粒
              float d = length(swCam - swW), cs = clamp(d * 0.012, 0.35, 6.0);      // 遠いほど升目を大きく(ちらつきすぎない)
              vec2 q = p / cs; float ph = floor(t * 2.5 + swH(floor(q)) * 7.0);
              vec2 cell = floor(q) + ph * 0.0137;
              vec2 r = (vec2(swH(cell), swH(cell + 3.1)) - 0.5) * 0.9;
              vec3 n2 = normalize(vec3(-(g.x + r.x), 1.0, -(g.y + r.y)));
              float s2 = max(dot(reflect(-V, n2), swSun), 0.0);
              float grain = smoothstep(0.985, 0.998, s2) * step(0.55, swH(cell + 7.7)) * 2.2;
              gl_FragColor.rgb += vec3(1.0, 0.96, 0.86) * (path + grain);
            }
            #include <fog_fragment>`);
        };
        wm.onBeforeRender = (r, sc, cam) => { WU.swTime.value = performance.now() / 1000; cam.getWorldPosition(WU.swCam.value); };
      }
    }
    // (遠くの 2D の山並みの輪は、大きすぎて不自然なのでやめた)
  } else {
    const C = 60, Rr = 6000, m = Math.ceil(Rr / C), fv = [], fi = [], fc = [];
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
      const x = cx + i * C, z = cz + j * C, inside = x > minX + C && x < maxX - C && z > minZ + C && z < maxZ - C;
      fv.push(x, groundHeightAt(x, z) - (inside ? 40 : 0.3), z); fc.push(forest[0], forest[1], forest[2]);
    }
    const w = 2 * m + 1, inF = new Uint8Array(w * w);
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const x = cx + i * C, z = cz + j * C; inF[(j + m) * w + i + m] = x > minX + C && x < maxX - C && z > minZ + C && z < maxZ - C ? 1 : 0; }
    for (const q of farIndex(w, w, cx - m * C, cz - m * C, C, inF, 4)) fi.push(q);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fv, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); g.setIndex(fi); g.computeVertexNormals();
    const far = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); far.name = 'AkagiFarGround'; scenery.add(far);
  }

  // ---- 道の帯: 路面・路肩・センターライン(オレンジの1本線)・外側線(白) ----
  const bands = [
    { name: 'GunmaRoad', from: -R, to: R, y: 0, color: 0x4a4c4e },
    { name: 'GunmaShoulder', from: -R - SHOULDER, to: -R, y: -0.01, color: 0x55575a },
    { name: 'GunmaShoulder', from: R, to: R + SHOULDER, y: -0.01, color: 0x55575a },
    { name: 'GunmaCenterLine', from: -0.075, to: 0.075, y: 0.02, color: 0xc8782c },   // センターライン: オレンジの1本線(幅 15cm)
    { name: 'GunmaEdgeLine', from: -R + 0.1, to: -R + 0.25, y: 0.02, color: 0xe6e6e0 },
    { name: 'GunmaEdgeLine', from: R - 0.25, to: R - 0.1, y: 0.02, color: 0xe6e6e0 },
  ].filter((b) => !(data.noCenterLine && b.name === 'GunmaCenterLine'));   // noCenterLine(秋名湖): 本コースの中央線は描かない(利用者の指示)
  // 横道が本線に合流する所は、その側の外側線(白)を切る(横道の幅 + 前後 3m)
  // 待避所など、足した所(アスファルト・砂)が道にじかに接している所も、その側の外側線を切る(つなぎ目なしで続く)
  const edgeGap = (i, side) => {
    if ((data.keepEdge || []).some(([a, b]) => i >= a && i <= b)) return false;   // 座標で決めた所は白線・路肩をふつうどおり続ける
    const p = route[i], nn = tangents[i];
    if (sideRoads.some((S) => Math.hypot(p.x - S.a[0], p.z - S.a[1]) <= S.hw + 6 && (S.ux * nn.x + S.uz * nn.z) * side > 0)) return true;
    for (const o of [EDGE + 0.8, EDGE + 2]) if (onOsmRoad(p.x + nn.x * side * o, p.z + nn.z * side * o, 1.5, true)) return true;   // OSM の車の道が合流する所
    // 待避所(アスファルト・砂の広がり)に面する所は、白線も路肩もふつうどおり(切らない)
    return false;
  };
  // 中央線が白い直線(whiteCenter): edge = 直線の入口の点、to = 白いまま続く先の点。
  // オレンジは edge から fade m で掠れて消え、そこから gap m あけて白線になる
  if (real && data.roadside?.white) data.whiteCenter = [...(data.whiteCenter || []).filter((w) => w.to < bottomStraight), { ...data.roadside.white, to: n - 1 }];   // 榛名山の実写風: ふもとの直線は、延ばした先まで白
  const whites = data.whiteCenter || [], isWhite = (i) => whites.some((w) => i >= Math.min(w.edge, w.to) && i < Math.max(w.edge, w.to));
  for (const band of bands) {
    let v = new Float32Array(n * 2 * 3); const ind = [], fine = [], fineAt = [];   // fineAt: 足した点の [道の点, 次の点までの割合, 横の位置]
    // 外側線と路肩は、脇道・待避所がつながる所では切る(その下の舗装がつながって見える)
    const bandSide = band.name === 'GunmaEdgeLine' || band.name === 'GunmaShoulder' ? Math.sign(band.from + band.to) : 0, gapInd = [];
    for (let i = 0; i < n; i++) {
      const p = route[i], nn = tangents[i];
      for (let s = 0; s < 2; s++) { const across = s ? band.to : band.from, o = (i * 2 + s) * 3; v[o] = p.x + nn.x * across; v[o + 1] = p.y + band.y; v[o + 2] = p.z + nn.z * across; }
      if (i + 1 >= n && !closed) continue;
      if (band.name === 'GunmaCenterLine' && isWhite(i)) continue;
      const j = (i + 1) % n;   // 一周の輪(closed): 最後の点は最初の点へつなぐ(スタートの所で道が切れない)
      const gap = bandSide && (edgeGap(i, bandSide) || edgeGap(j, bandSide));
      if (!gap && (data.fineRoad || []).some(([a, b]) => i >= a && i < b)) {   // fineRoad: きついカーブは点の間を 6 つに分けて、なめらかな曲線で描く
        const Q = [i - 1, i, i + 1, i + 2].map((k) => route[clampI(k)]), K = 6, row = (k) => {
          if (k === 0) return i * 2; if (k === K) return j * 2;
          const t = k / K, cr = (c) => { const [a, b, d, e] = Q.map((q) => q[c]); return [.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t), (d - a) + 2 * (2 * a - 5 * b + 4 * d - e) * t + 3 * (3 * b - a - 3 * d + e) * t * t]; };
          const [x, dx] = cr('x'), [z, dz] = cr('z'), l = Math.hypot(dx, dz), y = Q[1].y + (Q[2].y - Q[1].y) * t + band.y, at0 = v.length / 3 + fine.length / 3, lap = band.name === 'GunmaShoulder' ? .12 : 0;   // lap: 路肩は外の草地に少し重ねる
          for (const across of [band.from, band.to]) { const w = Math.abs(across) > R + .1 ? across + Math.sign(across) * lap : across; fine.push(x + dz / l * w, y, z - dx / l * w); fineAt.push([i, t, across]); }
          return at0;
        };
        let A = row(0); for (let k = 1; k <= K; k++) { const Bq = row(k); ind.push(A, Bq, A + 1, A + 1, Bq, Bq + 1); A = Bq; }
        continue;
      }
      (gap ? gapInd : ind).push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
    }
    if (fine.length) { const w = new Float32Array(v.length + fine.length); w.set(v); w.set(fine, v.length); v = w; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(v, 3)); geo.setIndex(ind); geo.computeVertexNormals(); geo.userData.fineAt = fineAt;
    const lineTop = band.name === 'GunmaEdgeLine' || band.name === 'GunmaCenterLine';   // 白線・中央線は待避所や駐車場の板より必ず手前に
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ name: band.name, color: band.color, side: THREE.DoubleSide, polygonOffset: lineTop, polygonOffsetFactor: lineTop ? -6 : 0, polygonOffsetUnits: lineTop ? -6 : 0 })); mesh.name = band.name; group.add(mesh);
    // つながる所の路肩は、路面と同じ色で描く(下にすき間を作らない)。外側線はそこだけ描かない
    if (band.name === 'GunmaShoulder' && gapInd.length) {
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(v, 3)); g2.setIndex(gapInd); g2.computeVertexNormals();
      const m2 = new THREE.Mesh(g2, new THREE.MeshLambertMaterial({ name: 'GunmaRoad', color: 0x4a4c4e, side: THREE.DoubleSide })); m2.name = 'GunmaRoad'; group.add(m2);
    }
  }
  for (const w of whites) {
    const step = Math.sign(w.to - w.edge), half = 0.075, ids = []; for (let i = w.edge; i !== w.to + step; i += step) ids.push(i);
    const far = [0]; for (let k = 1; k < ids.length; k++) far.push(far[k - 1] + Math.hypot(route[ids[k]].x - route[ids[k - 1]].x, route[ids[k]].z - route[ids[k - 1]].z));
    const at = (d, across) => {   // 入口から d m、中心から横へ across m の所
      let k = 0; while (k + 2 < ids.length && far[k + 1] < d) k++;
      const t = (d - far[k]) / (far[k + 1] - far[k]), a = route[ids[k]], b = route[ids[k + 1]], na = tangents[ids[k]], nb = tangents[ids[k + 1]];
      return [a.x + (b.x - a.x) * t + (na.x + (nb.x - na.x) * t) * across, a.y + (b.y - a.y) * t + 0.02, a.z + (b.z - a.z) * t + (na.z + (nb.z - na.z) * t) * across];
    };
    const line = (name, quads) => {   // quads: [d0, d1, 横0, 横1]
      const v = []; for (const [d0, d1, c0, c1] of quads) { const p = at(d0, c0), q = at(d1, c0), r = at(d0, c1), u = at(d1, c1); v.push(...(step > 0 ? [p, q, r, r, q, u] : [p, r, q, r, u, q]).flat()); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, group.children.find((o) => o.name === name).material); mesh.name = name; group.add(mesh);
    };
    if (w.fade) {   // 掠れ: 細かい粒に分け、先へ行くほど減らす
      const chips = [], L = 0.04, C = half * 2 / 10; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      for (let d = 0; d < w.fade - 1e-6; d += L) for (let c = 0; c < 10; c++) if (rnd() > Math.pow(d / w.fade, 0.8) * 1.05) chips.push([d, d + L, -half + c * C, -half + (c + 1) * C]);
      line('GunmaCenterLine', chips);
    }
    const last = far.at(-1) - (w.end || 0), stops = [w.fade + w.gap, ...far.filter((d) => d > w.fade + w.gap && d < last), last];   // end: 先でまたカーブに入る時、その手前 end m で白線を切る
    line('GunmaEdgeLine', stops.slice(1).map((d, k) => [stops[k], d, -half, half]));
  }
  // ---- 道の両わきの細かい地面(路肩の外から 30m)。山側の崖はグレー(吹き付けのコンクリート)、崖の下と谷側の斜面は草、奥は森の暗い影 ----
  {
    const OFF = [0, 0.4, DITCH, DITCH + 0.6, DITCH + 1.5, DITCH + 3, DITCH + 5, DITCH + 7.5, 11, 15, 20, 25, STRIP];
    const m = OFF.length, v = [], c = [], ind = [];
    const qInfo = [];   // 四角ごとの [側, 道の点, 横の段]
    const grass = [0.17, 0.26, 0.08], rock = [0.15, 0.155, 0.15], C = new THREE.Color(), cutV = [];   // cutV: 削った深さ(元の地形 - 地面)
    for (const side of [-1, 1]) {
      const base = v.length / 3;
      for (let i = 0; i < n; i++) {
        const p = route[i], nn = tangents[i];
        let px = p.x + nn.x * side * EDGE, pz = p.z + nn.z * side * EDGE, py = p.y - 0.05, stop = false;
        for (let k = 0; k < m; k++) {
          const o = EDGE + OFF[k], x = p.x + nn.x * side * o, z = p.z + nn.z * side * o;
          const legs = legsAt(x, z);
          // ここから先へ進めない所(いちばん近い道の点がこの点ではない = カーブの内側の折り返しや、ほかの道の方が近い所・ほかの道の路面の近く)で止める。
          // 止めたら、その先は前の点に重ねる(地面が道の上へはみ出ない)
          if (k > 0 && !stop && !(legs.length && (Math.abs(legs[0].i - i) <= 4 || (data.roadBlend && (Math.abs(legs[0].i - i) <= 14 || (closed && n - Math.abs(legs[0].i - i) <= 14)))) && legs.every((l) => l === legs[0] || l.d > EDGE + 1.5))) stop = true;   // roadBlend: カーブの内側でも止めすぎない
          if (k === 0 || !stop) { px = x; pz = z; py = (k === 0 ? p.y - 0.05 : H(x, z)) - underFlat(x, z) - (k && verge ? verge.sink(x, z) : 0); }   // 道のふちの列も、アスファルトを足した所では下げる(緑がのぞかないように)
          v.push(px, py, pz); cutV.push(T(px, pz) - py);
          const far = THREE.MathUtils.smoothstep(OFF[k], 2.5, 7);
          let col = grass.map((g, j) => g + (forest[j] - g) * far);
          if (meadowCol(px, pz)) col = MEADOW.slice(); else if (inAny(bushes, px, pz)) col = BUSHY.slice();
          c.push(...col);
        }
      }
      // つづら折りの内側では、隣の道の近くまで地面が伸びて三角形が路面へかぶることがある。
      // 四隅と中心が、どの道路の路肩内にも入らない四角形だけを描く。
      // roadBlend(秋名湖): 同じ道の近くの点(カーブの内側)で、道のふちの四角を落とさない(ふちにすき間ができて道が浮いて見える)
      const sameLeg = (r, i0) => data.roadBlend && i0 != null && (Math.abs(r.i - i0) <= 8 || (closed && n - Math.abs(r.i - i0) <= 8));
      const clearOfRoad = (ids, i0) => {
        let x = 0, z = 0;
        for (const id of ids) {
          const px = v[id * 3], pz = v[id * 3 + 2], r = nearestRoute(px, pz);
          if (r.d < EDGE - 0.15 && !sameLeg(r, i0)) return false;
          x += px; z += pz;
        }
        const rc = nearestRoute(x / ids.length, z / ids.length);
        return rc.d >= EDGE - 0.15 || sameLeg(rc, i0);
      };
      for (let i = 0; i + 1 < n || (closed && i < n); i++) for (let k = 0; k + 1 < m; k++) {
        const a2 = base + i * m + k, b2 = i + 1 < n ? a2 + m : base + k;   // 一周の輪: 最後の点は最初の点へ
        if (!clearOfRoad([a2, b2, a2 + 1, b2 + 1], i)) continue;
        if (lots.some((L) => L.cliff) && (() => { const ids = [a2, b2, a2 + 1, b2 + 1], xs = ids.map((id) => v[id * 3]), zs = ids.map((id) => v[id * 3 + 2]), cx = xs.reduce((a, b) => a + b) / 4, cz = zs.reduce((a, b) => a + b) / 4, rr = Math.max(...ids.map((id, j) => Math.hypot(xs[j] - cx, zs[j] - cz))); if (ids.every((id) => nearestRoute(v[id * 3], v[id * 3 + 2]).d < CLIFF_CL + 0.05 && !lots.some((L) => L.cliff && (inPoly(L, v[id * 3], v[id * 3 + 2]) || edgeDist(L, v[id * 3], v[id * 3 + 2]) < 3)))) return false; return lots.some((L) => L.cliff && cx > L.x0 - rr - 2 && cx < L.x1 + rr + 2 && cz > L.z0 - rr - 2 && cz < L.z1 + rr + 2 && (inPoly(L, cx, cz) || edgeDist(L, cx, cz) < rr + 1)); })()) continue;   // 崖の駐車場にかかる四角は張らない(細かい地面が代わりに覆う)
        if ((slabs.length || lots.length) && [a2, b2, a2 + 1, b2 + 1].some((id) => slabs.concat(lots).some((S) => inPoly(S, v[id * 3], v[id * 3 + 2]) || edgeDist(S, v[id * 3], v[id * 3 + 2]) < 1))) continue;   // 板の駐車場の上・ふちには道わきの地面を張らない(盛り上がりが板にかぶらない)
        ind.push(a2, b2, a2 + 1, a2 + 1, b2, b2 + 1); qInfo.push([side, i, k]);
      }
    }
    // roadBlend(秋名湖): 道のふちに沿って、すき間ふさぎの細い地面(路肩の外 1.5m)を必ず張る(カーブの内側などで道わきの地面が欠けて、道が浮いて見えないように)
    let roadBand = null;
    if (data.roadBlend) {
      const ev = [], ec = [], g0 = forest.slice(0, 3);   // 色は奥の地面と同じ(帯が目立たないように)
      const P2 = (i, sd, o) => { const p = route[i], nn = tangents[i], x = p.x + nn.x * sd * o, z = p.z + nn.z * sd * o; return [x, o <= EDGE ? p.y - 0.09 : H(x, z) - 0.08, z]; };   // 道わきの地面より少し下(重なってちらつかない)
      for (const sd of [-1, 1]) for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : (closed ? 0 : -1); if (j < 0) continue;
        const a0 = P2(i, sd, EDGE - 0.15), a1 = P2(i, sd, EDGE + 1.5), b0 = P2(j, sd, EDGE - 0.15), b1 = P2(j, sd, EDGE + 1.5);
        if (legsAt(a1[0], a1[2]).some((l) => l.d < EDGE - 0.2 && Math.abs(l.i - i) > 8 && (!closed || n - Math.abs(l.i - i) > 8))) continue;   // ほかの道の上にはかぶせない
        ev.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1); for (let q = 0; q < 6; q++) ec.push(...g0); }
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ev, 3)); eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3)); eg.computeVertexNormals();
      // 道のふちの下に、地面色のカーテン(深さ 2m)を下げる。道を横から見ても、道と地面の間にすき間が見えない(上向きの面と同じ明るさ)
      const cv2_ = [], cc2 = [];
      for (const sd of [-1, 1]) for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : (closed ? 0 : -1); if (j < 0) continue;
        const A0 = P2(i, sd, EDGE - 0.02), B0 = P2(j, sd, EDGE - 0.02), A1 = [A0[0], route[i].y - 2.0, A0[2]], B1 = [B0[0], route[j].y - 2.0, B0[2]];
        A0[1] = route[i].y - 0.03; B0[1] = route[j].y - 0.03;
        cv2_.push(...A0, ...B0, ...A1, ...A1, ...B0, ...B1); for (let q = 0; q < 6; q++) cc2.push(...g0); }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cv2_, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(cc2, 3));
      cg.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(cv2_.length / 3).fill([0, 1, 0]).flat(), 3));
      const cm = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide })); cm.name = 'harunako-road-curtain'; scenery.add(cm);
      cm.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); if (dot(normal, upV) < 0.0) normal = -normal; }'); };   // 裏から見ても上向きの明るさ
      const em = new THREE.Mesh(eg, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 8, polygonOffsetUnits: 8 })); em.name = 'akagi-roadside'; scenery.add(em); roadBand = em;
    }
    // roadBlend(秋名湖): 細かい地面(道わき)が張られていない所では、6m 升目を下げない(下げると穴・段に見える)
    if (hRaw) {
      const CS = 2, gx0 = minX, gz0 = minZ, gw = Math.ceil((maxX - minX) / CS) + 1, gh = Math.ceil((maxZ - minZ) / CS) + 1, cov = new Uint8Array(gw * gh);
      for (let t = 0; t < ind.length; t += 3) {
        const A = ind[t] * 3, B2 = ind[t + 1] * 3, C2 = ind[t + 2] * 3, ax = v[A], az = v[A + 2], bx = v[B2], bz = v[B2 + 2], cx = v[C2], cz = v[C2 + 2];
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
        for (let gx = Math.floor((Math.min(ax, bx, cx) - gx0) / CS); gx <= Math.ceil((Math.max(ax, bx, cx) - gx0) / CS); gx++) for (let gz = Math.floor((Math.min(az, bz, cz) - gz0) / CS); gz <= Math.ceil((Math.max(az, bz, cz) - gz0) / CS); gz++) {
          if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) continue; const px = gx0 + gx * CS, pz = gz0 + gz * CS;
          const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den;
          if (l1 >= -0.35 && l2 >= -0.35 && 1 - l1 - l2 >= -0.35) cov[gz * gw + gx] = 1; } }
      const covered = (x, z) => { const gx = Math.round((x - gx0) / CS), gz = Math.round((z - gz0) / CS); if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) return false; return cov[gz * gw + gx] === 1 || nearestRoute(x, z).d < EDGE + 0.3; };
      const gpos = groundGeo.getAttribute('position'); let fixed = 0;
      for (let k = 0; k < hRaw.length; k++) { const y = verts[k * 3 + 1]; if (y >= hRaw[k] - 0.01) continue; const x = verts[k * 3], z = verts[k * 3 + 2]; let ok = true;
        for (let dx = -6; dx <= 6 && ok; dx += 2) for (let dz = -6; dz <= 6; dz += 2) if (!covered(x + dx, z + dz)) { ok = false; break; }
        if (!ok) { verts[k * 3 + 1] = hRaw[k]; fixed++; } }
      // 一番上に出ない面は消す(重なった面がチラチラしないように。利用者の案):
      //   道わきの細かい地面がきちんと張られている所(内側)は、下の 6m 升目の三角形と、すき間ふさぎの帯を消す。道の下の 6m 升目も消す
      // 細かい地面の三角形を 4m の升目に分けておき、(x, z) の真上・真下の三角形の高さをすぐ引けるようにする(車の高さ用)
      { const TS = 4, cells = new Map(), key = (a, b) => a * 65536 + b;
        for (let t = 0; t < ind.length; t += 3) { const A = ind[t] * 3, B2 = ind[t + 1] * 3, C2 = ind[t + 2] * 3;
          const x0 = Math.floor(Math.min(v[A], v[B2], v[C2]) / TS), x1 = Math.floor(Math.max(v[A], v[B2], v[C2]) / TS), z0 = Math.floor(Math.min(v[A + 2], v[B2 + 2], v[C2 + 2]) / TS), z1 = Math.floor(Math.max(v[A + 2], v[B2 + 2], v[C2 + 2]) / TS);
          if (x1 - x0 > 8 || z1 - z0 > 8) continue;
          for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = key(a + 32768, b + 32768); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(t); } }
        stripY = (x, z) => { const c = cells.get(key(Math.floor(x / TS) + 32768, Math.floor(z / TS) + 32768)); if (!c) return null; let best = null;
          for (const t of c) { const A = ind[t] * 3, B2 = ind[t + 1] * 3, C2 = ind[t + 2] * 3, ax = v[A], az = v[A + 2], bx = v[B2], bz = v[B2 + 2], cx = v[C2], cz = v[C2 + 2];
            const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
            const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2;
            if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
            const y = l1 * v[A + 1] + l2 * v[B2 + 1] + l3 * v[C2 + 1]; if (best == null || y > best) best = y; }   // 重なっていれば上の面
          return best; }; }
      const covS = new Uint8Array(gw * gh);
      for (let t = 0; t < ind.length; t += 3) {
        const A = ind[t] * 3, B2 = ind[t + 1] * 3, C2 = ind[t + 2] * 3, ax = v[A], az = v[A + 2], bx = v[B2], bz = v[B2 + 2], cx = v[C2], cz = v[C2 + 2];
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
        for (let gx = Math.floor((Math.min(ax, bx, cx) - gx0) / CS); gx <= Math.ceil((Math.max(ax, bx, cx) - gx0) / CS); gx++) for (let gz = Math.floor((Math.min(az, bz, cz) - gz0) / CS); gz <= Math.ceil((Math.max(az, bz, cz) - gz0) / CS); gz++) {
          if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) continue; const px = gx0 + gx * CS, pz = gz0 + gz * CS;
          const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den;
          if (l1 >= 0 && l2 >= 0 && 1 - l1 - l2 >= 0) covS[gz * gw + gx] = 1; } }
      const hidden = (x, z) => { const fx = (x - gx0) / CS, fz = (z - gz0) / CS, x0 = Math.floor(fx), z0 = Math.floor(fz);   // まわりの 4 つの升目の点がどれも細かい地面の中(または道の中)
        for (const [a, b] of [[x0, z0], [x0 + 1, z0], [x0, z0 + 1], [x0 + 1, z0 + 1]]) { if (a < 0 || b < 0 || a >= gw || b >= gh) return false; if (!covS[b * gw + a] && nearestRoute(gx0 + a * CS, gz0 + b * CS).d > EDGE - 0.5) return false; }
        return true; };
      const gi = groundGeo.getIndex().array, keepI = []; let cut = 0;
      for (let t = 0; t < gi.length; t += 3) { const a = gi[t] * 3, b = gi[t + 1] * 3, c = gi[t + 2] * 3;
        const P = [[verts[a], verts[a + 2]], [verts[b], verts[b + 2]], [verts[c], verts[c + 2]]];
        const pts = [...P, [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], [(P[1][0] + P[2][0]) / 2, (P[1][1] + P[2][1]) / 2], [(P[2][0] + P[0][0]) / 2, (P[2][1] + P[0][1]) / 2], [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3]];
        const big = Math.max(Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]), Math.hypot(P[1][0] - P[2][0], P[1][1] - P[2][1]), Math.hypot(P[2][0] - P[0][0], P[2][1] - P[0][1])) > 9;   // 粗い大きな三角形は、点がまばらで判定をまちがえるので消さない
        // 7 つの点だけでは、細かい地面のすき間を見のがして空が見える穴になる。最後に三角形の中を細かく(1/10 おき)確かめる
        const full = () => { for (let i = 0; i <= 10; i++) for (let j = 0; i + j <= 10; j++) { const u = i / 10, w = j / 10, v = 1 - u - w; if (!hidden(P[0][0] * u + P[1][0] * v + P[2][0] * w, P[0][1] * u + P[1][1] * v + P[2][1] * w)) return false; } return true; };
        if (!big && pts.every(([x, z]) => hidden(x, z)) && full()) { cut++; continue; }
        keepI.push(gi[t], gi[t + 1], gi[t + 2]); }
      groundGeo.setIndex(keepI);
      if (roadBand) { const bp = roadBand.geometry.getAttribute('position').array, bc = roadBand.geometry.getAttribute('color').array, nv = [], nc = [];
        for (let q = 0; q < bp.length; q += 18) { let all = true; for (let k = 0; k < 18 && all; k += 3) if (!hidden(bp[q + k], bp[q + k + 2])) all = false;
          if (all) continue; for (let k = 0; k < 18; k++) { nv.push(bp[q + k]); nc.push(bc[q + k]); } }
        const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(nv, 3)); ng.setAttribute('color', new THREE.Float32BufferAttribute(nc, 3)); ng.computeVertexNormals(); roadBand.geometry.dispose(); roadBand.geometry = ng; }
      gpos.needsUpdate = true; groundGeo.computeVertexNormals(); groundGeo.computeBoundingSphere(); groundGeo.computeBoundingBox();
      hRaw = null; rawG = null;   // 作るときだけ使った表を捨てる(メモリを空ける)
    }
    // 崖の色は面ごとにくっきり(上の点が崖なら、その面は崖の色)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setAttribute('cut', new THREE.Float32BufferAttribute(cutV, 1)); geo.setIndex(ind);
    const flat = geo.toNonIndexed(); flat.computeVertexNormals();
    const pos = flat.getAttribute('position'), col = flat.getAttribute('color'), cutA = flat.getAttribute('cut');
    // 削った所(切り土)の急な面(40度より急)だけ崖のグレー。四角(三角 2 枚)ごとに決める(ふちをギザギザにしない)。
    // 崖の上(元の山の斜面)は、草と木の茂る暗い緑
    const triN = (t) => { const ax = pos.getX(t), ay = pos.getY(t), az = pos.getZ(t); return new THREE.Vector3(pos.getX(t + 1) - ax, pos.getY(t + 1) - ay, pos.getZ(t + 1) - az).cross(new THREE.Vector3(pos.getX(t + 2) - ax, pos.getY(t + 2) - ay, pos.getZ(t + 2) - az)); };
    const nQuad = pos.count / 6, steepQ = new Uint8Array(nQuad), cutQ = new Float32Array(nQuad);
    for (let q = 0; q < nQuad; q++) {
      const t = q * 6, nq = triN(t).add(triN(t + 3)).normalize();
      let cut = 0; for (let j = 0; j < 6; j++) cut += cutA.getX(t + j) / 6;
      cutQ[q] = cut; steepQ[q] = Math.abs(nq.y) < 0.77 && cut > 0.4 ? 1 : 0;
    }
    // 高さ 1m 未満の崖(グレー)は作らない: 横の並び(道の 1 点 × 片側)ごとに、続いた崖の高さを測り、1m 未満なら草・茂みにする
    for (let col0 = 0; col0 < nQuad; col0 += m - 1) {
      for (let k = 0; k < m - 1;) {
        if (!steepQ[col0 + k]) { k++; continue; }
        let k2 = k, lo = Infinity, hi = -Infinity;
        while (k2 < m - 1 && steepQ[col0 + k2]) { for (let j = 0; j < 6; j++) { const y = pos.getY((col0 + k2) * 6 + j); lo = Math.min(lo, y); hi = Math.max(hi, y); } k2++; }
        if (hi - lo < (verge ? .8 : 1)) for (let kk = k; kk < k2; kk++) steepQ[col0 + kk] = 0;
        k = k2;
      }
    }
    if (!akagi) {
      // 榛名山など: グレーの崖を小さな破片にしない。道に沿って同じ向きの急な斜面が 15m 以上続く所だけを、その段ごとまとめてグレーに。
      // 途中の 9m までの切れ目や、少しゆるい面(55度まで)もつなぐ。短いものは消す
      const key = (sd, i, k) => (sd > 0 ? 1 : 0) * n * m + i * m + k, at = new Map(), soft = new Uint8Array(nQuad);
      qInfo.forEach(([sd, i, k], q) => at.set(key(sd, i, k), q));
      for (let q = 0; q < nQuad; q++) { const t = q * 6, nq = triN(t).add(triN(t + 3)).normalize(); soft[q] = Math.abs(nq.y) < 0.82 && cutQ[q] > 0.2 ? 1 : 0; }
      for (const sd of [-1, 1]) for (let k = 0; k + 1 < m; k++) {
        const row = []; for (let i = 0; i + 1 < n; i++) row.push(at.get(key(sd, i, k)) ?? -1);
        const on = row.map((q) => q >= 0 && steepQ[q] === 1);
        for (let i = 0; i < row.length; i++) if (!on[i]) { let j = i; while (j < row.length && !on[j]) j++; if (i > 0 && j < row.length && (j - i <= 4 || (j - i <= 8 && row.slice(i, j).every((q) => q >= 0 && soft[q])))) for (let t = i; t < j; t++) on[t] = true; i = j; }   // グレーにはさまれた緑の切れはしはグレーに
        for (let i = 0; i < row.length; i++) if (on[i]) { let j = i; while (j < row.length && on[j]) j++; if (j - i < 5) for (let t = i; t < j; t++) on[t] = false; i = j; }
        row.forEach((q, i) => { if (q >= 0) steepQ[q] = on[i] ? 1 : 0; });
      }
      // 横の段: 同じ道の点で、グレーの段の間にはさまれた段もグレー(上下に分かれた破片にしない)。前後の点がグレーなら、その間の段もグレー
      for (const sd of [-1, 1]) for (let i = 0; i + 1 < n; i++) {
        const ks = []; for (let k = 0; k + 1 < m; k++) { const q = at.get(key(sd, i, k)); if (q !== undefined && steepQ[q]) ks.push(k); }
        if (ks.length >= 2) for (let k = ks[0]; k <= ks[ks.length - 1]; k++) { const q = at.get(key(sd, i, k)); if (q !== undefined) steepQ[q] = 1; }
      }
      for (let pass = 0; pass < 2; pass++) for (const sd of [-1, 1]) for (let i = 1; i + 2 < n; i++) for (let k = 0; k + 1 < m; k++) {
        const q = at.get(key(sd, i, k)); if (q === undefined || steepQ[q]) continue;
        const g = (ii, kk) => { const r = at.get(key(sd, ii, kk)); return r !== undefined && steepQ[r] === 1; };
        const around = [g(i - 1, k), g(i + 1, k), g(i, k - 1), g(i, k + 1)].filter(Boolean).length;
        if (around >= 3 || (g(i - 1, k) && g(i + 1, k)) || (g(i, k - 1) && g(i, k + 1))) steepQ[q] = 1;   // まわりがグレーの緑の破片
      }
    }
    // 塗って決めた「崖にしない所」(noRock): グレーの崖にしない
    for (const P of (data.noRock || []).map(region)) for (let q = 0; q < nQuad; q++) { if (!steepQ[q]) continue; let x = 0, z = 0; for (let j = 0; j < 6; j++) { x += pos.getX(q * 6 + j) / 6; z += pos.getZ(q * 6 + j) / 6; } if (inPoly(P, x, z)) steepQ[q] = 0; }
    // 塗って決めた「崖のグレーにする所」(rock)
    //  塗った所の四角はグレーに。さらに、塗った所を通る道の点の列(同じ側)では、削った斜面(切り土で 25 度より急)を上までグレーにそろえる
    if (data.rock?.length) {
      const rk = data.rock.map(region), cols = new Set();
      for (let q = 0; q < nQuad; q++) { let x = 0, z = 0; for (let j = 0; j < 6; j++) { x += pos.getX(q * 6 + j) / 6; z += pos.getZ(q * 6 + j) / 6; } if (rk.some((P) => inPoly(P, x, z))) { steepQ[q] = 1; const [sd, i] = qInfo[q]; cols.add(sd * 100000 + i); } }
      for (const sd of [-1, 1]) { const hit = [...cols].filter((c) => Math.sign(c) === sd || (sd > 0 && c >= 0)).map((c) => c - sd * 100000).sort((a, b) => a - b); for (let k = 0; k + 1 < hit.length; k++) if (hit[k + 1] - hit[k] <= 8) for (let i = hit[k] + 1; i < hit[k + 1]; i++) cols.add(sd * 100000 + i); }   // 塗った所の間(8 点まで)も同じ崖としてそろえる
      for (let q = 0; q < nQuad; q++) { const [sd, i] = qInfo[q]; if (steepQ[q] || !cols.has(sd * 100000 + i)) continue; const nq = triN(q * 6).add(triN(q * 6 + 3)).normalize(); if ((cutQ[q] > 0.2 && Math.abs(nq.y) < 0.9) || Math.abs(nq.y) < 0.8) steepQ[q] = 1; }
      // 高さでそろえる: 塗った崖の列ごとに、グレーのいちばん上の高さ(道から)を測り、前後 5 点の最大を「崖の高さ」に。それより下は全部グレー(緑と混ぜない)
      const top = new Map(), cy = (q) => { let y = 0; for (let j = 0; j < 6; j++) y += pos.getY(q * 6 + j) / 6; return y; };
      for (let q = 0; q < nQuad; q++) { const [sd, i] = qInfo[q], key = sd * 100000 + i; if (!steepQ[q] || !cols.has(key)) continue; let hi = -Infinity; for (let j = 0; j < 6; j++) hi = Math.max(hi, pos.getY(q * 6 + j)); top.set(key, Math.max(top.get(key) ?? -Infinity, hi - route[i].y)); }
      const topS = new Map(); for (const key of cols) { let mx = -Infinity; for (let d = -5; d <= 5; d++) mx = Math.max(mx, top.get(key + d) ?? -Infinity); if (mx > 0) topS.set(key, mx); }
      for (let q = 0; q < nQuad; q++) { const [sd, i] = qInfo[q], t = topS.get(sd * 100000 + i); if (t !== undefined && cy(q) - route[i].y < t - 0.3) steepQ[q] = 1; }
    }
    // 赤城山: 上がコンクリートなら、その下も崖の根元まで全部コンクリート。根元と道の間の 1.2m(k = 0, 1)は草の帯(利用者の指示)
    if (real) {
      const topK = new Map(); qInfo.forEach(([sd, i, k], q) => { if (steepQ[q]) { const c = sd * 100000 + i; topK.set(c, Math.max(topK.get(c) ?? -1, k)); } });
      qInfo.forEach(([sd, i, k], q) => { if (k >= 2 && k < (topK.get(sd * 100000 + i) ?? -1)) steepQ[q] = 1; });
    }
    for (let q = 0; q < nQuad; q++) {
      const t = q * 6, steep = data.roadBlend ? 0 : steepQ[q], cut = data.roadBlend ? 0 : cutQ[q];   // roadBlend(秋名湖): 崖・茂みの暗い色にしない(遠くから黒い線に見えて道が浮いて見える)
      for (let j = 0; j < 6; j++) {
        if (steep) { const v2 = 0.85 + 0.25 * Math.sin(pos.getX(t + j) * 0.7 + pos.getY(t + j) * 1.3) * Math.sin(pos.getZ(t + j) * 0.5); C.setRGB(rock[0] * v2, rock[1] * v2, rock[2] * v2); }
        else if (!data.roadBlend && !real && (cut > 0.4 || cutA.getX(t + j) > 0.4)) C.setRGB(0.05, 0.085, 0.03);   // 崖の上のふち・低い切り土: 茂み。赤城山では使わない(道わきが黒い堀に見える、と利用者)
        else C.setRGB(col.getX(t + j), col.getY(t + j), col.getZ(t + j));
        col.setXYZ(t + j, C.r, C.g, C.b);
      }
    }
    const mesh = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));   // 上に重ねる板(アスファルトの拡張など)より奥に
    mesh.name = 'akagi-roadside';
    { // 道に沿って区切る(道の点 40 個ごと)。車(カメラ)から遠い区切りだけ、四角を 2×2 にまとめた粗い作りで描く(利用者の指示)。道のふちの段(k = 0)はいつも細かいまま
      const CH = 40, nrm = flat.getAttribute('normal'), qAt = new Map(); qInfo.forEach(([sd, i, k], q) => qAt.set(sd + ':' + i + ':' + k, q));
      const chunks = new Map(), chunkOf = (i) => Math.floor(i / CH);
      const getC = (c) => { if (!chunks.has(c)) chunks.set(c, { fine: [[], [], [], [], []], coarse: [[], [], [], [], []], sx: 0, sz: 0, n: 0 }); return chunks.get(c); };
      const put = (dst, q, j) => { const t = q * 6 + j; dst[0].push(pos.getX(t), pos.getY(t), pos.getZ(t)); dst[1].push(col.getX(t), col.getY(t), col.getZ(t)); dst[2].push(nrm.getX(t), nrm.getY(t), nrm.getZ(t)); if (real) { dst[3].push(ind[t]); dst[4].push(wall); } };
      let wall = 0;   // 今ならべている面がコンクリートか
      const used = new Uint8Array(qInfo.length);
      qInfo.forEach(([sd, i, k], q) => { const C = getC(chunkOf(i)); wall = steepQ[q]; for (let j = 0; j < 6; j++) put(C.fine, q, j); C.sx += pos.getX(q * 6); C.sz += pos.getZ(q * 6); C.n++; });
      qInfo.forEach(([sd, i, k], q) => {
        if (k === 0 || i % 2 || k % 2 === 0) return;
        const q10 = qAt.get(sd + ':' + (i + 1) + ':' + k), q01 = qAt.get(sd + ':' + i + ':' + (k + 1)), q11 = qAt.get(sd + ':' + (i + 1) + ':' + (k + 1));
        if (q10 === undefined || q01 === undefined || q11 === undefined || chunkOf(i + 1) !== chunkOf(i)) return;
        wall = steepQ[q01] | steepQ[q11] | steepQ[q] | steepQ[q10]; used[q] = used[q10] = used[q01] = used[q11] = 1; const D = getC(chunkOf(i)).coarse;
        put(D, q, 0); put(D, q10, 1); put(D, q01, 2); put(D, q01, 2); put(D, q10, 1); put(D, q11, 5);
      });
      qInfo.forEach(([sd, i], q) => { wall = steepQ[q]; if (!used[q]) for (let j = 0; j < 6; j++) put(getC(chunkOf(i)).coarse, q, j); });
      const mk = (A) => { const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(A[0], 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(A[1], 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(A[2], 3)); const m2 = new THREE.Mesh(g2, mesh.material); if (real) m2.userData.bank = { id: A[3], wall: A[4], row: m, n }; m2.name = 'akagi-roadside'; scenery.add(m2); return m2; };
      for (const C of chunks.values()) { if (data.roadBlend) { mk(C.fine); continue; } const f = mk(C.fine), c2 = mk(C.coarse); c2.visible = false; f.userData.level = 'fine'; c2.userData.level = 'coarse'; roadsideChunks.push({ fine: f, coarse: c2, x: C.sx / C.n, z: C.sz / C.n }); }   // roadBlend(秋名湖): 遠くも細かい作りを 1 枚だけ(粗い作りの継ぎ目に黒いすき間が出ないように。同じものを 2 枚持たない)
    }
    // 赤城山: 細かい地面が張られていない所(つづら折りの上下の道の間など)を、切れ目なくふさぐ(利用者の指示: 斜面の割れ目の根本対応)
    if (real) {
      const paved = (x, z) => inAny(parkings, x, z) || inAny(flats, x, z) || inAny(lots, x, z) || inAny(slabs, x, z) || onOsmRoad(x, z, 0, true);
      // 道の端(始まりの手前・終わりの先)は、道から近くても路面がない
      const past = (x, z) => { const a = route[0], b = route[1], c = route[n - 1], d = route[n - 2]; return Math.min((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z), (x - c.x) * (d.x - c.x) + (z - c.z) * (d.z - c.z)) < 0; };
      const edgeAt = (x, z) => { const l = legsAt(x, z)[0]; if (!l) return 1e9; return (l.i <= 1 || l.i >= n - 2) && l.d < EDGE + 1 && past(x, z) ? Math.max(.2, l.d - EDGE) : l.d - EDGE; };
      const tint = (x, z) => { if (meadowCol(x, z)) return MEADOW; if (inAny(bushes, x, z)) return BUSHY; const far = THREE.MathUtils.smoothstep(edgeAt(x, z), 2.5, 7); return grass.map((q, j) => q + (forest[j] - q) * far); };
      const fillMat = new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
      for (const g of fillSeams({ v, ind, wall: steepQ, height: verge ? (x, z) => H(x, z) - verge.sink(x, z, .6) : H, paved, near: edgeAt, colour: tint, route, reach: STRIP - 2 })) { const f = new THREE.Mesh(g, fillMat); f.name = 'akagi-roadside'; scenery.add(f); }
      // 道の下敷き: 路面・路肩・草地のつなぎ目(1cm ほどの段差)から空が見えないように、舗装の色の帯を 7cm 下に敷く
      { const p = [], c = [], q = [], cut = [[-EDGE - .3, -.45], [-EDGE, -.07], [0, -.07], [EDGE, -.07], [EDGE + .3, -.45]];   // 両はしは草地の下へもぐらせる
        for (let i = 0; i < n; i++) { const a = route[i], t = tangents[i]; for (const [o, y] of cut) { p.push(a.x + t.x * o, a.y + y, a.z + t.z * o); c.push(.069, .073, .070); } if (i + 1 < n) for (let k = 0; k < 4; k++) { const b = i * 5 + k; q.push(b, b + 5, b + 1, b + 1, b + 5, b + 6); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(q); g.computeVertexNormals();
        const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 })); m.name = 'akagi-under'; scenery.add(m); }
      // 6m 下げてある粗い地面は、もっと粗く(12m 升目)して下に残す: 針の穴ほどのすき間が残っても、空ではなく暗い地面が見える
      { const gi = groundGeo.getIndex().array, W = cols + 1, keep = [], deep = (a) => dRoad[a] <= EDGE + 20, swap = new Set();
        const whole = (x, z) => { for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const q = (z + b) * W + x + a; if (x + 2 > cols || (z + b) > lines || !deep(q)) return false; } return true; };
        for (let t = 0; t < gi.length; t += 3) {
          const ix = Math.min(gi[t] % W, gi[t + 1] % W, gi[t + 2] % W), iz = Math.floor(Math.min(gi[t], gi[t + 1], gi[t + 2]) / W), x = ix - ix % 2, z = iz - iz % 2, k = z * W + x;
          if (!whole(x, z)) keep.push(gi[t], gi[t + 1], gi[t + 2]); else if (!swap.has(k)) { swap.add(k); keep.push(k, k + 2 * W, k + 2, k + 2, k + 2 * W, k + 2 * W + 2); }
        }
        groundGeo.setIndex(keep);
        // 深く削った崖の根元で、下の粗い地面が突き抜けて緑の三角に見えていた: 細かい斜面より上へ出る所は、その分だけ下げる
        const gp = groundGeo.getAttribute('position'), Y = gp.array, bins = new Map(), bin = (x, z) => Math.floor((x - minX) / 12) * 8192 + Math.floor((z - minZ) / 12);
        for (let t = 0; t < keep.length; t += 3) { if (!deep(keep[t]) && !deep(keep[t + 1]) && !deep(keep[t + 2])) continue; const X = [0, 1, 2].map((e) => Y[keep[t + e] * 3]), Z = [0, 1, 2].map((e) => Y[keep[t + e] * 3 + 2]);
          for (let x = Math.min(...X); x < Math.max(...X) - .01; x += 6) for (let z = Math.min(...Z); z < Math.max(...Z) - .01; z += 6) { const k = bin(x + 1, z + 1); if (!bins.has(k)) bins.set(k, []); const l = bins.get(k); if (l[l.length - 1] !== t) l.push(t); } }
        const press = (x, y, z) => { for (const t of bins.get(bin(x, z)) || []) {
          const A = keep[t] * 3, B2 = keep[t + 1] * 3, C2 = keep[t + 2] * 3, den = (Y[B2 + 2] - Y[C2 + 2]) * (Y[A] - Y[C2]) + (Y[C2] - Y[B2]) * (Y[A + 2] - Y[C2 + 2]), a = ((Y[B2 + 2] - Y[C2 + 2]) * (x - Y[C2]) + (Y[C2] - Y[B2]) * (z - Y[C2 + 2])) / den, b = ((Y[C2 + 2] - Y[A + 2]) * (x - Y[C2]) + (Y[A] - Y[C2]) * (z - Y[C2 + 2])) / den, c = 1 - a - b;
          if (a < -1e-4 || b < -1e-4 || c < -1e-4) continue;
          const over = a * Y[A + 1] + b * Y[B2 + 1] + c * Y[C2 + 1] - (y - .5); if (over <= 0) return;
          const w = (deep(A / 3) ? a : 0) + (deep(B2 / 3) ? b : 0) + (deep(C2 / 3) ? c : 0); if (w < .2) return;
          for (const q of [A, B2, C2]) if (deep(q / 3)) Y[q + 1] -= over / w; return; } };
        for (let pass = 0; pass < 2; pass++) { for (let q = 0; q < v.length; q += 3) press(v[q], v[q + 1], v[q + 2]); for (let t = 0; t < ind.length; t += 6) { const A = ind[t + 1] * 3, B2 = ind[t + 2] * 3; press((v[A] + v[B2]) / 2, (v[A + 1] + v[B2 + 1]) / 2, (v[A + 2] + v[B2 + 2]) / 2); } }
        gp.needsUpdate = true; }
    }
    if (verge) { const S = THREE.MathUtils.smoothstep, mat = new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: .5, polygonOffsetUnits: .5 });
      for (const m2 of verge.build((x, z, d) => { if (meadowCol(x, z)) return MEADOW; const r = roadAt(x, z), t = Math.min(S(d, 1.5, 5.5), S(r ? r.d - EDGE : 99, 2.5, 7)); return grass.map((q, j) => q + (forest[j] - q) * t); }, mat)) scenery.add(m2); }
    // 座標で決めた所(fillAreas): 高低差のきつい斜面で、道わきの地面どうしのすき間から裏の空洞が見えないよう、
    // 地形の高さ(H)どおりの地面を 1m 升目で少し下(0.25m)に敷く。上の地面がある所はそちらが手前に見える
    if (data.fillAreas?.length) {
      const fv = [], fc = [];
      const clip = (P, axis, val, keepLess) => {
        const out = [], inside = (q) => (keepLess ? q[axis] <= val : q[axis] >= val);
        for (let k = 0; k < P.length; k++) {
          const a = P[k], b = P[(k + 1) % P.length], ia = inside(a), ib = inside(b);
          if (ia) out.push(a);
          if (ia !== ib) { const t = (val - a[axis]) / (b[axis] - a[axis]); out.push(axis === 0 ? [val, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, val]); }
        }
        return out;
      };
      const colAt = (x, z) => { const r = roadAt(x, z), far = THREE.MathUtils.smoothstep(r ? r.d - EDGE : 99, 2.5, 7); return meadowCol(x, z) ? MEADOW : grass.map((g, j) => g + (forest[j] - g) * far); };
      for (const A of data.fillAreas.map(region)) {
        for (let gx = Math.floor(A.x0); gx < A.x1; gx++) {
          const colP = clip(clip(A.pts, 0, gx, false), 0, gx + 1, true); if (colP.length < 3) continue;
          for (let gz = Math.floor(A.z0); gz < A.z1; gz++) {
            const piece = clip(clip(colP, 1, gz, false), 1, gz + 1, true); if (piece.length < 3) continue;
            for (const t of THREE.ShapeUtils.triangulateShape(piece.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of t) { const [x, z] = piece[k]; fv.push(x, H(x, z) - 0.25, z); fc.push(...colAt(x, z)); }
          }
        }
      }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fv, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); fg.computeVertexNormals();
      const fm = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }));
      fm.name = 'akagi-roadside'; scenery.add(fm);
    }
  }

  // 榛名湖: 東の岸の護岸、斜面に傾いていた道と駐車場の地面を作りなおす(regrade)。ここから先に置く物は、新しい高さに立つ
  let regradeWalls = [], onDeck = null;
  if (lake?.regrade && data.regrade) {
    const g = lake.regrade(data.regrade, { ground, meshes: scenery.children.filter((o) => o.name === 'akagi-roadside'), sample: groundHeightAt, room: (x, z) => nearestRoute(x, z).d - EDGE, scenery });
    regradeY = g.at; regradeWalls = g.walls; onDeck = g.onDeck;
  }
  // roadBlend(秋名湖): 道路の面は、裏から見ても上向きの面として明るさを決める(遠くから低く見たとき、道のふちの裏が黒い線に見えて道が浮いて見えないように)
  if (data.roadBlend) group.traverse((o) => { if (!o.isMesh || !/^Gunma(Road|Shoulder|EdgeLine)$/.test(o.name)) return; const m = o.material, prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); if (dot(normal, upV) < 0.0) normal = -normal; }'); };
    const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (key ? key() : '') + '-up'; m.needsUpdate = true; });
  // スタート・ゴール位置を示す横断白線は描画しない。

  // ---- ガードレール(白、高さ 0.8m、両側)。見えない壁(高さ 1.2m)で当たり判定 ----
  const railMat = new THREE.MeshLambertMaterial({ name: 'GunmaGuardrail', color: 0xf0f0e8, emissive: 0x303030, side: THREE.DoubleSide });
  const colliders = [...regradeWalls];
  // 駐車場の出入口だけを短く開ける。従来の5m判定は駐車場周囲に長い欠落を作っていた。
  const nearParking = (x, z) => nearParkingEntrance(x, z);
  // 草原の例外は高所スタートから連続する草原区間だけ。森林・崖側・谷側では植生に関係なく設置する。
  const meadowAtSide = (i, side) => {
    const p = route[i], nn = tangents[i];
    for (let off = EDGE; off <= RAIL + 8; off += 2) {
      if (inAny(meadows, p.x + nn.x * side * off, p.z + nn.z * side * off)) return true;
    }
    return false;
  };
  const startIndex = clampI(data.start ?? 0);
  const startMeadowEnd = [-1, 1].map((side) => {
    let seen = false, dry = 0, end = startIndex - 1;
    for (let i = startIndex; i < n; i++) {
      if (meadowAtSide(i, side)) { seen = true; dry = 0; end = i; }
      else if (seen && ++dry >= 8) break;
    }
    return end;
  });
  const skip = (i, side) => {
    // ガードレールを一律に省略するのは高所スタート直後の草原だけ。
    // ヘアピン外側・直線の崖側/低い側・ゴール付近は通常どおり設置する。
    const sideIndex = side < 0 ? 0 : 1;
    return i <= startMeadowEnd[sideIndex] && meadowAtSide(i, side);
  };
  // 絵で決めたガードレール(tools/akagi/apply_rail_paint.py の railL / railR: 1 = ある、0 = なし、-1 = 絵に写っていない → 従来の決め方)
  const painted = (i, side) => { const f = side > 0 ? data.railL : data.railR; return f ? f[i] : -1; };
  const railAt = (i, side) => {
    const p = route[i], nn = tangents[i];
    if ((data.railForce || []).some(([i0, i1, sd]) => sd === side && i >= i0 && i <= i1)) return true;   // 指示でつないだ所(railForce: [始め, 終わり, 側])は駐車場の出入口でもつなぐ
    // 駐車場の出入口(スロープ、幅 6m)は、絵のガードレールがあっても開ける
    if (parkings.some((P) => Math.abs(routeS[i] - P.rampS) < PARK_ENTRANCE_HALF_LENGTH + 0.5 && inPoly(P, p.x + nn.x * side * (EDGE + 0.8), p.z + nn.z * side * (EDGE + 0.8)))) return false;
    const f = painted(i, side); if (f >= 0) return f === 1;
    return !skip(i, side) && !nearParking(p.x + nn.x * side * RAIL, p.z + nn.z * side * RAIL);
  };
  const extraEnds = (data.extraRails || []).flatMap((L) => [L[0], L[L.length - 1]]), routeRailEnds = [];   // 足したガードレールの両はし / それにつながる道のガードレールの端
  for (const side of [-1, 1]) {
    const wall = [], panel = [], has = route.map((_, i) => railAt(i, side));
    const railPt = (i, along = 0) => { const p = route[i], nn = tangents[i], fx = -nn.z, fz = nn.x; return [p.x + nn.x * side * RAIL + fx * along, p.y, p.z + nn.z * side * RAIL + fz * along]; };
    const quad = (P, A, Bq, y0, y1) => P.push(A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y0, Bq[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y1, A[2]);
    const nx1 = (i) => (closed ? (i + 1) % n : i + 1), pv1 = (i) => (closed ? (i + n - 1) % n : i - 1);   // 一周の輪は最後の点の次が最初の点
    // 絵の線のとおりに曲げる所(railCurves: { side, from, to, pts }): 点 from から to までの間は、道に平行ではなく、線 pts を通るなめらかな一続きにする
    const curves = (data.railCurves || []).filter((q) => q.side === side).map((q) => {
      const V3 = (p) => new THREE.Vector3(p[0], 0, p[p.length - 1]), path = new THREE.CatmullRomCurve3([railPt(q.from - 1), railPt(q.from), ...q.pts, railPt(q.to), railPt(q.to + 1)].map(V3), false, 'centripetal');
      const all = path.getSpacedPoints(200), near = (p) => { let k = 0, d = 1e9; all.forEach((a, i) => { const e = Math.hypot(a.x - p[0], a.z - p[2]); if (e < d) { d = e; k = i; } }); return k; };
      const a = near(railPt(q.from)), b = near(railPt(q.to)), m = Math.max(2, Math.round((b - a) / 200 * path.getLength() / 0.8)), y0 = route[q.from].y, y1 = route[q.to].y;
      return { ...q, line: Array.from({ length: m + 1 }, (_, k) => { if (!k) return railPt(q.from); if (k === m) return railPt(q.to); const c = all[Math.round(a + (b - a) * k / m)]; return [c.x, y0 + (y1 - y0) * k / m, c.z]; }) };
    });
    for (const { line } of curves) for (let k = 0; k + 1 < line.length; k++) { quad(panel, line[k], line[k + 1], 0.45, 0.8); quad(wall, line[k], line[k + 1], -0.1, 1.1); }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      if (curves.some((q) => i >= q.from && i < q.to)) continue;
      if (!has[i] || !has[nx1(i)]) continue;
      const A = railPt(i), Bq = railPt(nx1(i));
      quad(panel, A, Bq, 0.45, 0.8); quad(wall, A, Bq, -0.1, 1.1);
    }
    // 途切れる所は支柱の所。レールは端の支柱から 0.4m だけ先へ出す(写真のように)。足したガードレール(extraRails)につながる端は出さない
    const joined = (i) => { const [x, , z] = railPt(i); return extraEnds.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < 0.6); };
    for (let i = 0; i < n; i++) {
      if (!has[i]) continue;
      const st = closed ? !has[pv1(i)] : i === 0 || !has[i - 1], en = closed ? !has[nx1(i)] : i === n - 1 || !has[i + 1];
      if ((st || en) && joined(i)) { const [x, , z] = railPt(i); routeRailEnds.push([x, z]); continue; }
      if (st) { const A = railPt(i, -0.4), Bq = railPt(i); quad(panel, A, Bq, 0.45, 0.8); quad(wall, A, Bq, -0.1, 1.1); }
      if (en) { const A = railPt(i), Bq = railPt(i, 0.4); quad(panel, A, Bq, 0.45, 0.8); quad(wall, A, Bq, -0.1, 1.1); }
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(panel, 3)); pg.computeVertexNormals();
    const pm = new THREE.Mesh(pg, railMat); pm.name = 'GunmaGuardrail'; scenery.add(pm);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'akagi-guardrail'; scenery.add(wm); colliders.push(wm);
    // 支柱(6m ごと = 偶数の点)。レールの端にも必ず立てる
    const ROOT = real ? 0.5 : 0;   // 支柱の根元を地面の中まで伸ばす(斜面で浮いて見えないように)
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.8 + ROOT, 0.12), railMat, n + 1), M = new THREE.Matrix4();
    let c = 0;
    for (let i = 0; i < n; i++) {
      if (!has[i] || curves.some((q) => i > q.from && i < q.to)) continue;
      const end = curves.some((q) => i === q.from || i === q.to) || (closed ? !has[pv1(i)] || !has[nx1(i)] : i === 0 || !has[i - 1] || i === n - 1 || !has[i + 1]);
      if (i % 2 && !end) continue;
      const p = route[i], nn = tangents[i];
      posts.setMatrixAt(c++, M.makeTranslation(p.x + nn.x * side * (RAIL + 0.08), p.y + 0.4 - ROOT / 2, p.z + nn.z * side * (RAIL + 0.08)));
    }
    for (const { line } of curves) { const m = line.length - 1, k = Math.max(2, Math.round(m * 0.8 / 3.6)); for (let j = 1; j < k; j++) { const [x, y, z] = line[Math.round(m * j / k)]; posts.setMatrixAt(c++, M.makeTranslation(x, y + 0.4 - ROOT / 2, z)); } }
    posts.count = c; posts.name = 'GunmaGuardrail'; posts.computeBoundingSphere(); scenery.add(posts);
  }

  // ---- 木の柵(fenceL / fenceR: 道の点ごとに 1 = ある。秋名湖)。道のふちから 1m あけて、茶色い木の杭(2m おき)と横木 2 本。当たり判定あり ----
  if (data.fenceL || data.fenceR) {
    const FO = EDGE + 1.0, wood = new THREE.MeshLambertMaterial({ name: 'HarunaWoodFence', color: 0x6b4a2e, side: THREE.DoubleSide }), bars = [], wall = [], postPts = [];
    const quad = (P, A, Bq, y0, y1) => P.push(A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y0, Bq[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y1, A[2]);
    for (const side of [-1, 1]) {
      const f = side > 0 ? data.fenceL : data.fenceR; if (!f) continue;
      const pt = (i) => { const p = route[i], nn = tangents[i], x = p.x + nn.x * side * FO, z = p.z + nn.z * side * FO; return [x, Hv(x, z), z]; };
      const nx1 = (i) => (closed ? (i + 1) % n : i + 1);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        if (!f[i] || !f[nx1(i)]) continue;
        const A = pt(i), Bq = pt(nx1(i));
        quad(bars, A, Bq, 0.45, 0.58); quad(bars, A, Bq, 0.85, 0.98); quad(wall, A, Bq, -0.1, 1.1);
      }
      for (let i = 0; i < n; i++) if (f[i]) postPts.push(pt(i));   // 道の点は 3m おき → 杭は 3m おき
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bars, 3)); bg.computeVertexNormals();
    const bm = new THREE.Mesh(bg, wood); bm.name = 'HarunaWoodFence'; scenery.add(bm);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'akagi-guardrail'; scenery.add(wm); colliders.push(wm);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), wood, Math.max(1, postPts.length)), M = new THREE.Matrix4();
    postPts.forEach(([x, y, z], i) => posts.setMatrixAt(i, M.makeTranslation(x, y + 0.5, z))); posts.count = postPts.length;
    posts.name = 'HarunaWoodFence'; posts.computeBoundingSphere(); scenery.add(posts);
  }
  // ---- 足した所(待避所・横道)のふちのガードレール(extraRails の折れ線)。2m おきに区切って地面の高さに沿わせる。支柱は 4m おき ----
  for (const [railLines, mat] of [[data.extraRails, railMat], [data.blackRails, new THREE.MeshLambertMaterial({ name: 'HarunaBlackRail', color: 0x1e1f21, side: THREE.DoubleSide })]]) if (railLines?.length) {   // blackRails: 黒いガードレール
    const panel = [], wall = [], postPts = [];
    const quad = (P, A, Bq, y0, y1) => P.push(A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y0, Bq[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y1, A[2]);
    for (const line of railLines) {
      const pts = [];
      for (let k = 0; k + 1 < line.length; k++) {
        const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / 2));
        for (let t = 0; t < m; t++) pts.push([ax + (bx - ax) * t / m, az + (bz - az) * t / m]);
      }
      pts.push(line[line.length - 1]);
      const P3 = pts.map(([x, z]) => [x, H(x, z), z]);
      for (let k = 0; k + 1 < P3.length; k++) { quad(panel, P3[k], P3[k + 1], 0.45, 0.8); quad(wall, P3[k], P3[k + 1], -0.1, 1.1); }
      // 支柱は線の長さを等分して、4m 前後の同じ間かくで立てる(端の近くで詰まらない)。つながる所の支柱は 1 本だけ
      const cum = [0]; for (let k = 1; k < P3.length; k++) cum.push(cum[k - 1] + Math.hypot(P3[k][0] - P3[k - 1][0], P3[k][2] - P3[k - 1][2]));
      const total = cum[cum.length - 1], cnt = Math.max(1, Math.round(total / 4));
      for (let j = 0, k = 0; j <= cnt; j++) {
        const s = total * j / cnt; while (k + 2 < cum.length && cum[k + 1] < s) k++;
        const t = cum[k + 1] > cum[k] ? Math.min(1, Math.max(0, (s - cum[k]) / (cum[k + 1] - cum[k]))) : 0, x = P3[k][0] + (P3[k + 1][0] - P3[k][0]) * t, z = P3[k][2] + (P3[k + 1][2] - P3[k][2]) * t;
        if (routeRailEnds.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < 0.6) || postPts.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 0.6)) continue;
        postPts.push([x, H(x, z), z]);
      }
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(panel, 3)); pg.computeVertexNormals();
    const pm = new THREE.Mesh(pg, mat); pm.name = 'GunmaGuardrail'; scenery.add(pm);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'akagi-guardrail'; scenery.add(wm); colliders.push(wm);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), mat, postPts.length), M = new THREE.Matrix4();
    postPts.forEach(([x, y, z], i) => posts.setMatrixAt(i, M.makeTranslation(x, y + 0.4, z)));
    posts.name = 'GunmaGuardrail'; posts.computeBoundingSphere(); scenery.add(posts);
  }
  // ---- 船着き場・桟橋(piers: 塗ったピンクの形。秋名湖)。板張りの上面(高さ y)、まわりに板の厚み、下に杭。
  //      板の向きは dir(形のいちばん長い向き)に直角。船はまだ置かない ----
  if (data.piers?.length) {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const cx = cv.getContext('2d');
    for (let k = 0; k < 4; k++) { const l = 0.82 + 0.12 * Math.sin(k * 2.3); cx.fillStyle = `rgb(${Math.round(150 * l)},${Math.round(128 * l)},${Math.round(98 * l)})`; cx.fillRect(k * 16, 0, 16, 64); cx.fillStyle = 'rgba(40,30,20,0.85)'; cx.fillRect(k * 16 + 14, 0, 2, 64); }
    for (let k = 0; k < 40; k++) { cx.fillStyle = 'rgba(70,55,40,0.18)'; cx.fillRect(Math.random() * 64, Math.random() * 64, 1, 6 + Math.random() * 10); }   // 木目
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const top = [], uv = [], side = [], posts = [], PLANK = 0.25;   // 板 1 枚の幅 25cm(画像の 16px)
    for (const P of data.piers) {
      const pts = P.pts, y = P.y, cs = Math.cos(P.dir), sn = Math.sin(P.dir);
      for (const t of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of [t[0], t[2], t[1]]) {
        const [x, z] = pts[k]; top.push(x, y, z); uv.push((x * cs + z * sn) / (PLANK * 4), (-x * sn + z * cs) / (PLANK * 4));
      }
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
        const dep = data.pierBlock ? 1.2 : 0.3;   // pierBlock(秋名湖): 杭なしの箱(水の中まで厚み)
        side.push(ax, y, az, bx, y, bz, bx, y - dep, bz, ax, y, az, bx, y - dep, bz, ax, y - dep, az);
        const L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(L / 3));
        for (let t = 0; t < m; t++) { const x = ax + (bx - ax) * t / m, z = az + (bz - az) * t / m, ux = (bx - ax) / (L || 1), uz = (bz - az) / (L || 1); posts.push([x + uz * 0.12, y, z - ux * 0.12]); }   // 杭: ふちの 12cm 内側、3m おき
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide })); m.name = 'harunako-pier'; scenery.add(m);
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(side, 3)); g2.computeVertexNormals();
    const m2 = new THREE.Mesh(g2, new THREE.MeshLambertMaterial({ color: 0x5c4630, side: THREE.DoubleSide })); m2.name = 'harunako-pier-side'; scenery.add(m2);
    if (!data.pierBlock) {
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 2.5, 6), new THREE.MeshLambertMaterial({ color: 0x3e3226 }), posts.length), M4 = new THREE.Matrix4();
    posts.forEach(([x, y, z], i) => pm.setMatrixAt(i, M4.makeTranslation(x, y - 1.25, z))); pm.name = 'harunako-pier-post'; pm.computeBoundingSphere(); scenery.add(pm);
    }
  }
  // ---- スワンボート(秋名湖): 横から見た絵を 1 枚の板に貼る(ぺらぺら)。白・黄・ピンク。船着き場のわきに並べ、湖の上にも浮かべる ----
  if (data.swanBoats && lakes.length) {
    const L0 = lakes[0], LP = L0.pts, inLake = (x, z) => { let c = false; for (let i = 0, j = LP.length - 1; i < LP.length; j = i++) { const [xi, zi] = LP[i], [xj, zj] = LP[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    const BL = 3.9 * 1.8 * 0.9, BH = 2.0 * 3.9 * 1.8 * 0.9 / 3.2;   // 板の大きさ: 3.9m の 1.8 倍のさらに 0.9 倍(全長 6.3m。利用者の指示)。高さは絵の縦横比のまま
    const drawSwan = (body, shade) => {
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 200; const c = cv.getContext('2d');
      c.lineJoin = 'round'; c.lineCap = 'round';
      // 船体(下): 薄い水色がかった灰色、上のふちに青い線
      c.fillStyle = '#c9d3da'; c.beginPath(); c.moveTo(22, 150); c.lineTo(304, 150); c.quadraticCurveTo(300, 180, 270, 186); c.lineTo(60, 186); c.quadraticCurveTo(30, 182, 22, 150); c.fill();
      c.strokeStyle = '#3f6fa8'; c.lineWidth = 4; c.beginPath(); c.moveTo(22, 150); c.lineTo(304, 150); c.stroke();
      // 胴(体の色)と、はね上がった尾
      c.fillStyle = body; c.beginPath(); c.moveTo(34, 148); c.quadraticCurveTo(36, 108, 80, 100); c.lineTo(250, 100); c.quadraticCurveTo(285, 98, 300, 62); c.quadraticCurveTo(312, 70, 306, 100); c.quadraticCurveTo(304, 140, 296, 148); c.closePath(); c.fill();
      // 屋根(アーチ)と窓
      c.fillStyle = body; c.beginPath(); c.moveTo(112, 104); c.quadraticCurveTo(120, 42, 190, 40); c.quadraticCurveTo(250, 42, 268, 104); c.closePath(); c.fill();
      c.fillStyle = 'rgba(120,150,175,0.9)'; c.beginPath(); c.moveTo(128, 100); c.quadraticCurveTo(136, 56, 186, 54); c.lineTo(186, 100); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(200, 54); c.quadraticCurveTo(240, 58, 252, 100); c.lineTo(200, 100); c.closePath(); c.fill();
      c.strokeStyle = shade; c.lineWidth = 3; c.beginPath(); c.moveTo(34, 148); c.quadraticCurveTo(36, 108, 80, 100); c.lineTo(250, 100); c.quadraticCurveTo(285, 98, 300, 62); c.stroke();
      c.beginPath(); c.moveTo(112, 104); c.quadraticCurveTo(120, 42, 190, 40); c.quadraticCurveTo(250, 42, 268, 104); c.stroke();
      // 首(S 字)と頭・くちばし
      c.strokeStyle = body; c.lineWidth = 24; c.beginPath(); c.moveTo(70, 118); c.quadraticCurveTo(98, 70, 70, 50); c.quadraticCurveTo(52, 36, 66, 24); c.stroke();
      c.strokeStyle = shade; c.lineWidth = 2; c.beginPath(); c.moveTo(84, 118); c.quadraticCurveTo(110, 70, 82, 48); c.stroke();
      c.fillStyle = body; c.beginPath(); c.arc(64, 24, 15, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f08a1c'; c.beginPath(); c.moveTo(52, 18); c.lineTo(28, 30); c.lineTo(52, 32); c.closePath(); c.fill();
      c.fillStyle = '#222'; c.beginPath(); c.moveTo(52, 16); c.lineTo(46, 24); c.lineTo(52, 33); c.closePath(); c.fill(); c.beginPath(); c.arc(62, 20, 2.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#3f6fa8'; c.lineWidth = 6; c.beginPath(); c.moveTo(76, 76); c.lineTo(96, 82); c.stroke();   // 首の青い輪
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    };
    const kinds = [['#f6f5f0', '#b9b9b2'], ['#f4d24c', '#b8962a'], ['#f4a9c6', '#c27795']];
    let sd = 7; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    const spots = [];   // [x, z, 向き(板の向き: 船の前の方向)]
    if (data.swanExact) for (const [x, z, h, k] of data.swanExact) spots.push([x, z, h, k]);   // swanExact: 座標で決めた船 [x, z, 向き, 種類(0 白・1 黄・2 ピンク)]。あれば自動では置かない(利用者の指示)
    else {
    // 船着き場のわき: 湖に面した辺に、船を辺と直角に(船尾を辺に向けて)2.3m おきに並べる
    for (const P of data.piers || []) {
      const pts = P.pts, n0 = spots.length; let a2 = 0; for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; a2 += ax * bz - bx * az; }
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], len = Math.hypot(bx - ax, bz - az); if (len < 3) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len, ox = a2 > 0 ? uz : -uz, oz = a2 > 0 ? -ux : ux;   // 外向き
        for (let t = 1.4; t < len - 1.2; t += 2.3) {
          const x = ax + ux * t + ox * (0.4 + BL / 2), z = az + uz * t + oz * (0.4 + BL / 2);
          if (spots.length - n0 >= 6) break;   // 1 つの船着き場に 6 そうまで
          if (!inLake(x, z) || !inLake(x + ox * BL, z + oz * BL) || rnd() < 0.25) continue;
          if (spots.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.1)) continue;
          spots.push([x, z, Math.atan2(ox, oz)]);
        }
      }
    }
    // 湖の上: 岸から離れた所に、ばらばらの向きで浮かべる
    let xs = LP.map((q) => q[0]), zs = LP.map((q) => q[1]); const X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
    for (let k = 0, got = 0; k < 4000 && got < 14; k++) {
      const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0);
      if (!inLake(x, z) || [0, 1, 2, 3, 4, 5, 6, 7].some((a) => !inLake(x + Math.cos(a * 0.785) * 30, z + Math.sin(a * 0.785) * 30))) continue;   // 岸から 30m 以上
      if (spots.some((q) => Math.hypot(q[0] - x, q[1] - z) < 25)) continue;
      spots.push([x, z, rnd() * Math.PI * 2]); got++;
    }
    }
    const geo = new THREE.PlaneGeometry(BL, BH); geo.translate(0, BH / 2 - BH * 0.12, 0); geo.rotateY(Math.PI / 2);   // 板は船の前後の向き(+z が前)、下 0.4m は水の中
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    // swanNightHide(赤の塗り): 夜間モード(N)ではこの中の船を消す → 中と外で形を分け、中の形は swanNightHide に入れる(main.js が N で切りかえる)
    const NH = (data.swanNightHide || []).map((P) => (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; });
    const hideAt = (q) => NH.some((f) => f(q[0], q[1]));
    kinds.forEach(([body, shade], ki) => {
      const mat = new THREE.MeshLambertMaterial({ map: drawSwan(body, shade), alphaTest: 0.5, side: THREE.DoubleSide });
      for (const night of [false, true]) {
        const my = spots.filter((q, k) => (q[3] ?? k % 3) === ki && hideAt(q) === night); if (!my.length) continue;
        const im = new THREE.InstancedMesh(geo, mat, my.length);
        my.forEach(([x, z, h], k) => im.setMatrixAt(k, M.compose(V.set(x, L0.y, z), Q.setFromAxisAngle(Y, h), S)));
        im.name = 'harunako-swan-boat'; im.computeBoundingSphere(); scenery.add(im);
        if (night) swanNightHide.push(im);
      }
    });
  }
  // ---- 月(moon: { az 方位(度、+z から +x へ), el 高さ(度), size 見かけの直径(度) })。夜だけ(main.js が切りかえる)。カメラからいつも同じ向き・遠くに置き、手前の山に隠れる ----
  let moon = null;
  if (data.moon) {
    // chase: 客観視点(第三者視点)のときの高さと大きさ(moon.setChase(true) で切りかえ。main.js が視点に合わせて呼ぶ)
    const DIST = 25000, tex = new THREE.TextureLoader().load('picture/harunako-moon.png?v=2'); tex.colorSpace = THREE.SRGBColorSpace;
    moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true }));
    const dir = new THREE.Vector3();
    const place = (M) => {
      const az = THREE.MathUtils.degToRad(data.moon.az), el = THREE.MathUtils.degToRad(M.el); dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      const sz = 2 * DIST * Math.tan(THREE.MathUtils.degToRad(M.size) / 2); moon.scale.set(sz, sz, 1);
    };
    place(data.moon);
    moon.setChase = (on) => place(on && data.moon.chase ? data.moon.chase : data.moon);
    moon.frustumCulled = false; moon.name = 'harunako-moon'; moon.visible = false;
    moon.onBeforeRender = (r, sc, cam) => { moon.position.copy(cam.position).addScaledVector(dir, DIST); moon.updateMatrixWorld(); moon.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, moon.matrixWorld); };
    scenery.add(moon);
  }
  // ---- 水面から突き出た 2 本の足(lakeLegs: [[x1, z1, x2, z2]]。線の両はしが足の幅)。横から見た絵を 1 枚の板に(ぺらぺら)。しぶきなし ----
  if (data.lakeLegs && lakes.length) {
    // 絵は利用者がくれたもの(picture/harunako-legs.png: 白い所は透かし、水の輪は切った。下=水面)
    const tex = new THREE.TextureLoader().load('picture/harunako-legs.png?v=3'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x303040 });   // 日かげ側でも黒ずみすぎないように
    for (const [x1, z1, x2, z2] of data.lakeLegs) {
      const w = Math.hypot(x2 - x1, z2 - z1) * 2 / 3, h = w * 620 / 446, geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2 - h * 0.03, 0);   // 足の根元は水の中
      const m = new THREE.Mesh(geo, mat); m.position.set((x1 + x2) / 2, lakes[0].y, (z1 + z2) / 2); m.rotation.y = Math.atan2(z1 - z2, x2 - x1);
      m.name = 'harunako-lake-legs'; scenery.add(m);
    }
  }
  // ---- 展望台のウッドデッキと木の柵(decks: 塗った黄緑の線)。線から道と反対の側へ奥行き 4m の板張り。奥のふちに柵(柱・笠木・縦の格子)。
  //      車は入れない(デッキのまわりに見えない壁) ----
  for (const D of data.decks || []) {
    const line = Array.isArray(D) ? D : D.pts, opt = Array.isArray(D) ? {} : D;   // opt: { depth, pillars } pillars = 奥が浮いていて柱で支える
    if (line.length < 2) continue;
    const pts = [];
    for (let k = 0; k + 1 < line.length; k++) { const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / 1)); for (let t = 0; t < m; t++) pts.push([ax + (bx - ax) * t / m, az + (bz - az) * t / m]); }
    pts.push(line[line.length - 1]);
    const mid = pts[pts.length >> 1], r0 = nearestRoute(mid[0], mid[1]), rp = route[Math.max(0, r0.i)];
    const DEPTH = opt.depth ?? 4, deckY = Math.max(...pts.map(([x, z]) => H(x, z))) + 0.22;
    const side = (k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (nx * (pts[k][0] - rp.x) + nz * (pts[k][1] - rp.z) < 0) { nx = -nx; nz = -nz; } return [nx, nz]; };   // 道から離れる向き
    const front = pts.map(([x, z]) => [x, z]), back = pts.map(([x, z], k) => { const [nx, nz] = side(k); return [x + nx * DEPTH, z + nz * DEPTH]; });
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5a3c }), dark = new THREE.MeshLambertMaterial({ color: 0x3b2a1e });
    // 板張り(上面と、前・横の立ち上がり)
    const v = [], quad = (A, B, C, D) => v.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (let k = 0; k + 1 < pts.length; k++) {
      const f0 = [front[k][0], deckY, front[k][1]], f1 = [front[k + 1][0], deckY, front[k + 1][1]], b0 = [back[k][0], deckY, back[k][1]], b1 = [back[k + 1][0], deckY, back[k + 1][1]];
      quad(f0, f1, b1, b0);
      quad([f0[0], deckY - 0.6, f0[2]], [f1[0], deckY - 0.6, f1[2]], f1, f0);
      quad([b0[0], deckY - (opt.pillars ? 0.3 : 2), b0[2]], [b1[0], deckY - (opt.pillars ? 0.3 : 2), b1[2]], b1, b0);
    }
    for (const k of [0, pts.length - 1]) { const f = [front[k][0], deckY, front[k][1]], b = [back[k][0], deckY, back[k][1]]; quad([f[0], deckY - (opt.pillars ? 0.3 : 1.5), f[2]], [b[0], deckY - (opt.pillars ? 0.3 : 1.5), b[2]], b, f); }
    if (opt.pillars) {   // 柱: 2m おき・3 列、デッキの下から崖の斜面に食い込むまで(地面の 0.6m 下まで)
      const pv = [];
      for (let k = 0; k < pts.length; k += 2) for (const t of [0.15, 0.55, 0.95]) { const x = front[k][0] + (back[k][0] - front[k][0]) * t, z = front[k][1] + (back[k][1] - front[k][1]) * t, g = H(x, z) - 0.6; if (g > deckY - 0.35) continue; pv.push([x, z, g]); }
      const pg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 1, 0.22), new THREE.MeshLambertMaterial({ color: 0x5a4030 }), pv.length), Mp = new THREE.Matrix4();
      pv.forEach(([x, z, g], i) => { const h = deckY - 0.3 - g; Mp.makeScale(1, h, 1).setPosition(x, g + h / 2, z); pg.setMatrixAt(i, Mp); });
      pg.name = 'akagi-deck-pillars'; scenery.add(pg);
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); dg.computeVertexNormals();
    const deck = new THREE.Mesh(dg, new THREE.MeshLambertMaterial({ color: 0x8c6a48, side: THREE.DoubleSide })); deck.name = 'akagi-deck'; scenery.add(deck);
    // 板の継ぎ目(細い暗い線、奥行きの向き 0.5m おき)
    const seams = [];
    for (let k = 0; k + 1 < pts.length; k++) for (let t = 1; t < 8; t++) { const a = front[k], b = back[k], q1 = [a[0] + (b[0] - a[0]) * t / 8, a[1] + (b[1] - a[1]) * t / 8], c = front[k + 1], d = back[k + 1], q2 = [c[0] + (d[0] - c[0]) * t / 8, c[1] + (d[1] - c[1]) * t / 8]; seams.push(q1[0], deckY + 0.005, q1[1], q2[0], deckY + 0.005, q2[1]); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(seams, 3));
    const sl = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x5a4430 })); sl.name = 'akagi-deck-seams'; scenery.add(sl);
    // 柵: 奥のふちと両はし。柱 2m おき、笠木・下の横木、縦の格子 0.2m おき
    const fence = back.slice(); const ends = [[front[0], back[0]], [front[front.length - 1], back[back.length - 1]]];
    const posts = [], bars = [], rails = [];
    const addRun = (a, b) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return;
      const ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
      rails.push([(a[0] + b[0]) / 2, deckY + 1.08, (a[1] + b[1]) / 2, ang, L, 0.12]);
      rails.push([(a[0] + b[0]) / 2, deckY + 0.15, (a[1] + b[1]) / 2, ang, L, 0.08]);
      for (let t = 0.2; t < L; t += 0.2) bars.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]);
    };
    let acc = 2;
    for (let k = 0; k < fence.length; k++) { if (k) { addRun(fence[k - 1], fence[k]); acc += Math.hypot(fence[k][0] - fence[k - 1][0], fence[k][1] - fence[k - 1][1]); } if (acc >= 2 || k === fence.length - 1) { posts.push(fence[k]); acc = 0; } }
    for (const [a, b] of ends) { addRun(a, b); posts.push(a); }
    const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1.3, 0.2), dark, posts.length);
    posts.forEach(([x, z], i) => pm.setMatrixAt(i, M.makeTranslation(x, deckY + 0.65, z)));
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), dark, bars.length);
    bars.forEach(([x, z], i) => bm.setMatrixAt(i, M.makeTranslation(x, deckY + 0.6, z)));
    const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1, 1), dark, rails.length);
    rails.forEach(([x, y, z, ang, L, h], i) => { Qn.setFromAxisAngle(Y, ang); rm.setMatrixAt(i, M.compose(V.set(x, y, z), Qn, S1.set(1, h, L))); });
    for (const m of [pm, bm, rm]) { m.name = 'akagi-deck-fence'; m.computeBoundingSphere(); scenery.add(m); }
    // 車が入らないよう、デッキのまわり(前・奥・両はし)に見えない壁
    const wall = []; const wq = (a, b) => wall.push(a[0], deckY - 1.5, a[1], b[0], deckY - 1.5, b[1], b[0], deckY + 1.3, b[1], a[0], deckY - 1.5, a[1], b[0], deckY + 1.3, b[1], a[0], deckY + 1.3, a[1]);
    for (let k = 0; k + 1 < pts.length; k++) { wq(front[k], front[k + 1]); wq(back[k], back[k + 1]); }
    for (const [a, b] of ends) wq(a, b);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'akagi-deck-wall'; scenery.add(wm); colliders.push(wm);
  }
  // ---- 一車線の横道: 路面(奥ほど暗く)と、奥の暗がり(黒いぼかしの板) ----
  for (const S of sideRoads) {
    const v = [], col = [], base = new THREE.Color(0x4a4c4e);   // コースの路面と同じ色
    const row = ([x, z, t]) => { const k = THREE.MathUtils.smoothstep(t, S.L * 0.2, S.L * 0.6); return [[x - S.uz * S.hw, z + S.ux * S.hw], [x + S.uz * S.hw, z - S.ux * S.hw]].map(([px, pz]) => [px, H(px, pz) + 0.03, pz, 1 - 0.85 * k]); };
    const rows = S.cl.map(row);
    for (let k = 0; k + 1 < rows.length; k++) {
      if (k === 0 && S.cl[0][2] < EDGE) { /* 本線の路面の上は描かない(本線と重ねない) */ }
      const [a0, a1] = rows[k], [b0, b1] = rows[k + 1];
      for (const q of [a0, b0, b1, a0, b1, a1]) { v.push(q[0], q[1], q[2]); col.push(base.r * q[3], base.g * q[3], base.b * q[3]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaRoad', vertexColors: true, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.name = 'akagi-side-road'; scenery.add(m);
    // 奥の暗がり: 道をまたぐ黒い板を 4 枚、奥ほど濃く(下から上へぼかす)
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const c2 = cv.getContext('2d');
    const gr = c2.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(6,8,6,1)'); gr.addColorStop(0.7, 'rgba(6,8,6,0.85)'); gr.addColorStop(1, 'rgba(6,8,6,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, 4, 64);
    const tex = new THREE.CanvasTexture(cv);
    [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach((f, j) => {
      const t = S.L * f, x = S.a[0] + S.ux * t, z = S.a[1] + S.uz * t;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(S.hw * 2 + 20, 14), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: Math.min(1, 0.3 + j * 0.13), depthWrite: false, side: THREE.DoubleSide, fog: false }));
      pl.position.set(x, H(x, z) + 6.5, z); pl.rotation.y = Math.atan2(S.ux, S.uz); pl.name = 'akagi-side-road-dark'; pl.renderOrder = 5; scenery.add(pl);
    });
  }
  // ---- OSM の脇道: 本線と同じ作り(路面・路肩・白い外側線、2 車線の道はオレンジのセンターライン)。木もれ日も本線と同じにかかる(group に入れる)。
  //      本線とつながる所(本線から 4m)は線を描かず、路面は本線の路面の下までのばす ----
  {
    const bands = { GunmaRoad: [], GunmaShoulder: [], GunmaEdgeLine: [], GunmaCenterLine: [] }, ring = [], skirtV = [], cliffV = [], dirtV = [], trailV = [];   // skirtV / cliffV: 秋名湖の脇道の両わき(斜面 / 段差)
    const grassC = forest.map((f, j) => f + (bush[j] - f) * 0.1);   // 土手の色: 6m 升目の地面と同じ
    const COL = { GunmaRoad: 0x4a4c4e, GunmaShoulder: 0x55575a, GunmaEdgeLine: 0xe6e6e0, GunmaCenterLine: 0xc8782c };
    for (const r of osmRoads) {
      if (data.osmPaintOnly) continue;   // 秋名湖: 脇道は地面に塗るだけ(groundPaint)
      if (r.kind !== 'asphalt' && !data.osmCliff) continue;
      const P = r.pts, hw = r.w / 2, ys = osmProfile(r), SH = r.kind === 'asphalt' ? 0.5 : 0.15;   // 林道・山道(秋名湖): 路肩は細く
      const rows = P.map(([x, z], k) => {
        const a = P[Math.max(0, k - 2)], b = P[Math.min(P.length - 1, k + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
        const rd = roadAt(x, z);
        return { x, z, nx, nz, y: rd && rd.d < EDGE ? rd.y - 0.06 : ys[k] + (r.plain ? 0.1 : 0.02), main: rd ? rd.d : 1e9 };   // plain の脇道は少し高く(まわりの地面に負けない)
      });
      const strip = (list, from, to, dy, ok) => { for (let k = 0; k + 1 < rows.length; k++) { const A = rows[k], B = rows[k + 1]; if (!ok(A, B)) continue;
        const q = [[A.x + A.nx * from, A.y + dy, A.z + A.nz * from], [A.x + A.nx * to, A.y + dy, A.z + A.nz * to], [B.x + B.nx * to, B.y + dy, B.z + B.nz * to], [B.x + B.nx * from, B.y + dy, B.z + B.nz * from]];
        list.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]); } };
      const inLot = (A, B) => lots.some((L) => L.plane && inPoly(L, (A.x + B.x) / 2, (A.z + B.z) / 2));   // 傾いた平らな駐車場(plane)の中は駐車場の舗装だけ(脇道の帯は描かない)
      const notOnMain = (A, B) => A.main > R * 0.5 && B.main > R * 0.5 && !inCut((A.x + B.x) / 2, (A.z + B.z) / 2) && !inLot(A, B);
      const away = (A, B) => A.main > EDGE + 4 && B.main > EDGE + 4 && !inCut((A.x + B.x) / 2, (A.z + B.z) / 2) && !inLot(A, B);
      if (r.side) {   // 幅の変わらない脇道。始まりは本線の白線の外でぴったり止め、両わきの草とのさかい目は材質(js/akagi-real.js の lane)でぼかす
        const [a, b] = [P[0], P[P.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, at = (s, o) => [a[0] + ux * s - uz * o, a[1] + uz * s + ux * o];
        const prof = (s) => { const f = Math.max(0, Math.min(P.length - 1.001, s / L * (P.length - 1))), k = Math.floor(f); return ys[k] + (ys[k + 1] - ys[k]) * (f - k); };
        const begin = (o, m) => { let s = 14; while (s > -9) { const [x, z] = at(s, o), d = roadAt(x, z); if (d && d.d < EDGE - .03 + m) break; s -= .05; } return s; };   // 先のほうから本線へ向かって、ふちに当たる所まで
        let lift = null;   // 6m 升目の地面が道の上に出る所は、道をなだらかに持ち上げる
        const deck = (x, z, s) => { const d = roadAt(x, z), y = prof(s) + .1 + (lift ? lift(s) : 0); return d && d.d < EDGE + 9 ? THREE.MathUtils.lerp(d.y - .005, y, THREE.MathUtils.smoothstep(d.d, EDGE, EDGE + 9)) : y; };
        // 描いている地面の高さ(粗い升目の所は H より高く出ている)。道のまわりの三角形だけを集めて調べる
        const GP = ground.geometry.getAttribute('position'), GI = ground.geometry.index.array, tri = [], bx0 = Math.min(a[0], b[0]) - 14, bx1 = Math.max(a[0], b[0]) + 14, bz0 = Math.min(a[1], b[1]) - 14, bz1 = Math.max(a[1], b[1]) + 14;
        for (let t = 0; t < GI.length; t += 3) { const v = [GI[t], GI[t + 1], GI[t + 2]], X = v.map((q) => GP.getX(q)), Z = v.map((q) => GP.getZ(q)); if (Math.max(...X) > bx0 && Math.min(...X) < bx1 && Math.max(...Z) > bz0 && Math.min(...Z) < bz1) tri.push([X, v.map((q) => GP.getY(q)), Z]); }
        const seen = (x, z) => { let y = -1e9; for (const [X, Y, Z] of tri) { const d = (Z[1] - Z[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Z[0] - Z[2]); if (Math.abs(d) < 1e-9) continue; const p = ((Z[1] - Z[2]) * (x - X[2]) + (X[2] - X[1]) * (z - Z[2])) / d, q = ((Z[2] - Z[0]) * (x - X[2]) + (X[0] - X[2]) * (z - Z[2])) / d; if (p > -1e-6 && q > -1e-6 && p + q < 1.000001) y = Math.max(y, p * Y[0] + q * Y[1] + (1 - p - q) * Y[2]); } return y; };
        const S = []; for (let s = -9; s < L; s += s < 14 ? .5 : 2) S.push(s); S.push(L);
        const make = (cols, name, put) => { const pos = [], ext = [], col = [], g = new THREE.BufferGeometry();
          const G = cols.map((c) => { const s0 = begin(c.o, c.m ?? 0); return S.map((s) => { const q = Math.max(s, s0), [x, z] = at(q, c.o), d = roadAt(x, z); return { p: [x, put(c, x, z, q), z], e: [c.o, d ? d.d - EDGE : 99, 1], c: c.c }; }); });
          for (let j = 0; j + 1 < cols.length; j++) for (let k = 0; k + 1 < S.length; k++) for (const v of [G[j][k], G[j + 1][k], G[j + 1][k + 1], G[j][k], G[j + 1][k + 1], G[j][k + 1]]) { pos.push(...v.p); ext.push(...v.e); if (v.c) col.push(...v.c); }
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); { const n = g.getAttribute('normal'); for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
          if (name === 'GunmaRoad') { g.setAttribute('extra', new THREE.Float32BufferAttribute(ext, 3)); g.userData.band = g.userData.side = true; }
          const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name, color: name === 'GunmaRoad' ? 0x4a4c4e : 0xffffff, vertexColors: !!col.length, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: name === 'GunmaRoad' ? -3 : -1, polygonOffsetUnits: name === 'GunmaRoad' ? -3 : -1 })); m.name = name === 'GunmaRoad' ? 'haruna-side-road' : 'akagi-lawn'; scenery.add(m); };
        { const m = Math.ceil(L) + 1, need = Array.from({ length: m }, (_, s) => { let v = 0; for (const o of [-3.8, -3.2, -2.4, -1.2, 0, 1.2, 2.4, 3.2, 3.8]) { const [x, z] = at(s, o); v = Math.max(v, seen(x, z) + .05 - deck(x, z, s)); } return s < 12 ? 0 : v; });
          const top = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - 5), i + 6))), soft = top.map((_, i) => { const q = top.slice(Math.max(0, i - 5), i + 6); return q.reduce((a, b) => a + b, 0) / q.length; });
          lift = (s) => { const f = Math.max(0, Math.min(m - 1.001, s)), i = Math.floor(f); return soft[i] + (soft[i + 1] - soft[i]) * (f - i); }; }
        make([-4.1, -3.4, -2.6, -1.3, 0, 1.3, 2.6, 3.4, 4.1].map((o) => ({ o })), 'GunmaRoad', (c, x, z, s) => deck(x, z, s) - Math.max(0, Math.abs(c.o) - 3) * .05);
        const deep = AKAGI_FOREST, fade = (t) => MEADOW.map((v, i) => v + (deep[i] - v) * t);   // 両わき: 草地から森の下草へ、だんだん暗く
        for (const sd of [-1, 1]) make([[3.2, 0], [3.7, 0], [4.6, 0], [6, .15], [7.6, .55], [9.6, 1]].map(([o, t]) => ({ o: o * sd, m: .25, t, c: fade(t) })), 'GunmaGrass', (c, x, z, s) => { const o = Math.abs(c.o), y = deck(x, z, s) - .09, h = H(x, z); const up = o > 9 ? -.15 : s > 40 ? .45 : .2; return o < 3.5 ? y : o < 4 ? Math.max(y, seen(x, z) + .05) : o < 9 ? Math.max(seen(x, z) + .06, THREE.MathUtils.lerp(Math.max(y - .04, h + up), h + up, Math.min(1, (o - 4.6) / 3))) : h + up; });   // まわりの 6m 升目の地面より少し上に張り、いちばん外は地面の下へもぐらせる
        continue;
      }
      if (r.plain) {
        if (!real) strip(bands.GunmaRoad, -hw - SH, hw + SH, 0, notOnMain);
        else {   // 実写風: 本線の路肩のふちでぴったり切る(本線の白線や路肩の上へはみ出さない)。本線のそばでは路肩の高さに合わせる
          const lim = EDGE - .03, vtx = (x, y, z) => { const d = roadAt(x, z), q = d ? d.d : 99; return { x, y: q < EDGE + 3 ? THREE.MathUtils.lerp(d.y - .012, y, THREE.MathUtils.smoothstep(q, EDGE, EDGE + 3)) : y, z, f: q - lim }; }, mix = (a, b) => { const t = a.f / (a.f - b.f); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, f: 0 }; };
          for (let k = 0; k + 1 < rows.length; k++) { const A = rows[k], B = rows[k + 1], near = Math.min(A.main, B.main) < EDGE + 9, n = near ? 6 : 1, w = hw + SH;
            if (inCut((A.x + B.x) / 2, (A.z + B.z) / 2) || inLot(A, B)) continue;
            for (let j = 0; j < n; j++) { const o0 = -w + 2 * w * j / n, o1 = -w + 2 * w * (j + 1) / n, at = (Q, o) => near ? vtx(Q.x + Q.nx * o, Q.y, Q.z + Q.nz * o) : { x: Q.x + Q.nx * o, y: Q.y, z: Q.z + Q.nz * o, f: 1 };
              const q = [at(A, o0), at(A, o1), at(B, o1), at(B, o0)], c = [];
              q.forEach((a, i) => { const b = q[(i + 1) % 4]; if (a.f >= 0) c.push(a); if ((a.f >= 0) !== (b.f >= 0)) c.push(mix(a, b)); });
              for (let i = 1; i + 1 < c.length; i++) for (const v of [c[0], c[i], c[i + 1]]) bands.GunmaRoad.push(v.x, v.y, v.z); } }
        }
        // 両わきの土手: 路面のふちから外へ 4m、地面の高さまで草の面でなめらかに下ろす(6m 升目の地面とのすき間・路面の裏が見えない)
        for (let k = 0; k + 1 < rows.length; k++) { const A = rows[k], B = rows[k + 1]; if (!away(A, B)) continue;
          for (const sd of [-1, 1]) { const e = sd * (hw + SH - 0.4), o = sd * (hw + SH + 4);   // 路面の 0.4m 内側(路面の下)から始める(下から見ても路面の裏が見えない)
            const q = [[A.x + A.nx * e, A.y - 0.03, A.z + A.nz * e], [B.x + B.nx * e, B.y - 0.03, B.z + B.nz * e]];
            const f = [[A.x + A.nx * o, 0, A.z + A.nz * o], [B.x + B.nx * o, 0, B.z + B.nz * o]]; for (const F of f) F[1] = H(F[0], F[2]) - 0.15;
            ring.push(...q[0], ...q[1], ...f[1], ...q[0], ...f[1], ...f[0]); } }
        continue;
      }   // plain: 1 枚だけ(重ねるとちらつく)
      if (data.osmCliff) {   // 秋名湖: 路面のふちで元の地面へ段差(崖)、その外 12.5m は元の地面の高さの細かい面
        const OFF = [0.3, 1.5, 3, 5, 7.5, 10, 12.5];
        for (const sd of [-1, 1]) {
          const cols = rows.map((A) => { const e0 = hw + SH, top = [A.x + A.nx * sd * e0, A.y - 0.01, A.z + A.nz * sd * e0], out = [];
            let last = true;
            for (const o of OFF) { const x = A.x + A.nx * sd * (e0 + o), z = A.z + A.nz * sd * (e0 + o);
              const rd = roadAt(x, z);
              if (!last || (rd && rd.d < EDGE + 0.5)) { last = null; out.push(null); continue; }   // 本線に入る所から先は張らない(本線の面が覆う)。ほかの脇道の上は、その道の高さ(路面のすぐ下)で続ける
              const o2 = osmNearest(x, z, 10), onRoad = o2 && o2.d < o2.r.w / 2 + 1.0;   // ほかの道の上: 道を優先して、その下へ
              last = [x, H(x, z) + (onRoad ? -0.3 : 0.04), z]; out.push(last); }   // 6m 升目の地面より少し上
            return { top, out, ok: A.main > EDGE + 2 }; });
          for (let k = 0; k + 1 < cols.length; k++) { const A = cols[k], B = cols[k + 1]; if (!A.ok || !B.ok || !notOnMain(rows[k], rows[k + 1])) continue;
            if (!A.out[0] || !B.out[0]) continue;
            const dA = A.out[0][1] - A.top[1], dB = B.out[0][1] - B.top[1];
            (Math.abs(dA) > 0.3 || Math.abs(dB) > 0.3 ? cliffV : skirtV).push(...A.top, ...B.top, ...B.out[0], ...A.top, ...B.out[0], ...A.out[0]);   // 段差の面
            for (let j = 0; j + 1 < OFF.length; j++) if (A.out[j + 1] && B.out[j + 1]) skirtV.push(...A.out[j], ...B.out[j], ...B.out[j + 1], ...A.out[j], ...B.out[j + 1], ...A.out[j + 1]); }
        }
      }
      if (r.kind !== 'asphalt') { strip(r.kind === 'dirt' ? dirtV : trailV, -hw - SH, hw + SH, 0, notOnMain); continue; }   // 林道(土と砂利)・山道(踏み固めた土): 色だけの路面
      strip(bands.GunmaRoad, -hw, hw, 0, notOnMain);   // plain: 白線・オレンジ線・路肩の色違いなし(アスファルト色だけ)
      strip(bands.GunmaShoulder, -hw - SH, -hw, -0.01, away); strip(bands.GunmaShoulder, hw, hw + SH, -0.01, away);
      // 榛名山: 指定された行き止まりの脇道(953,-1354 ～ 854,-1130)は
      // 路面を残し、センターラインと両側の白い外側線だけを描かない。
      const nearTarget = (x, z) => P.some(([px, pz]) => Math.hypot(px - x, pz - z) < 18);
      const removeRoadMarkings = nearTarget(953, -1354) && nearTarget(854, -1130);
      if (!removeRoadMarkings) {
        if (r.w >= 4.5) { strip(bands.GunmaEdgeLine, -hw + 0.1, -hw + 0.25, 0.02, away); strip(bands.GunmaEdgeLine, hw - 0.25, hw - 0.1, 0.02, away); }
        if (r.w >= 6) strip(bands.GunmaCenterLine, -0.075, 0.075, 0.02, away);
      }
    }
    // 傾いた平らな駐車場(plane)のまわりも同じ土手(ふちから外へ 4m、1m ごと)
    for (const P of lots.filter((L) => L.plane && !L.cliff)) for (let i = 0; i < P.pts.length; i++) {
      const [ax, az] = P.pts[i], [bx, bz] = P.pts[(i + 1) % P.pts.length], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L));
      let nx = -(bz - az) / L, nz = (bx - ax) / L; if (inPoly(P, (ax + bx) / 2 + nx * 0.3, (az + bz) / 2 + nz * 0.3)) { nx = -nx; nz = -nz; }
      for (let k = 0; k < m; k++) {
        const p0 = [ax + (bx - ax) * k / m, az + (bz - az) * k / m], p1 = [ax + (bx - ax) * (k + 1) / m, az + (bz - az) * (k + 1) / m];
        const i0 = [p0[0] - nx * 0.4, p0[1] - nz * 0.4], i1 = [p1[0] - nx * 0.4, p1[1] - nz * 0.4], q0 = [i0[0], lotY(P, i0[0], i0[1]) + 0.0, i0[1]], q1 = [i1[0], lotY(P, i1[0], i1[1]) + 0.0, i1[1]];   // 駐車場の 0.4m 内側(舗装の下)から
        const f0 = [p0[0] + nx * 4, 0, p0[1] + nz * 4], f1 = [p1[0] + nx * 4, 0, p1[1] + nz * 4]; f0[1] = H(f0[0], f0[2]) - 0.15; f1[1] = H(f1[0], f1[2]) - 0.15;
        ring.push(...q0, ...q1, ...f1, ...q0, ...f1, ...f0);
      }
    }
    if (ring.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', color: new THREE.Color(...grassC), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); m.name = 'akagi-roadside'; scenery.add(m); }
    if (skirtV.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(skirtV, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', color: new THREE.Color(...grassC), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.name = 'akagi-roadside'; scenery.add(m); }
    for (const [v, c] of [[dirtV, 0x7d6c55], [trailV, 0x6e6250]]) if (v.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaShoulder', color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'akagi-osm-road'; group.add(m); }   // 走れる(路肩と同じ扱い)
    if (cliffV.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(cliffV, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaCliff', color: 0x6b5a45, side: THREE.DoubleSide })); m.name = 'akagi-osm-cliff'; scenery.add(m); }
    for (const [name, v] of Object.entries(bands)) {
      if (!v.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name, color: COL[name], side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.name = 'akagi-osm-road'; group.add(m);
    }
  }
  // ---- 歩道(上面は道と同じ色): 路肩の外へ幅 2m、道の路面より 15cm 高いコンクリートの帯(道の点に沿うので波打たない)。道ぎわは縁石の立ち上がり ----
  {
    const v = [], top = [], quad = (A, B, C, D) => v.push(...A, ...B, ...C, ...A, ...C, ...D), quadT = (A, B, C, D) => top.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (const [si, side] of [[0, 1], [1, -1]]) for (let i = 0; i + 1 < n; i++) {
      if (!walk[si][i] || !walk[si][i + 1]) continue;
      const P = (j, o, dy) => { const p = route[j], nn = tangents[j]; return [p.x + nn.x * side * o, p.y + dy, p.z + nn.z * side * o]; };
      quadT(P(i, EDGE, 0.15), P(i + 1, EDGE, 0.15), P(i + 1, EDGE + WALK, 0.15), P(i, EDGE + WALK, 0.15));   // 上面: 薄いアスファルト色
      quad(P(i, EDGE, -0.02), P(i + 1, EDGE, -0.02), P(i + 1, EDGE, 0.15), P(i, EDGE, 0.15));                  // 横(縁石): 白っぽいコンクリート
      quad(P(i, EDGE + WALK, 0.15), P(i + 1, EDGE + WALK, 0.15), P(i + 1, EDGE + WALK, -0.1), P(i, EDGE + WALK, -0.1));
    }
    for (const [list, name, color] of [[v, 'GunmaShoulder', 0x9b9b95], [top, 'GunmaRoad', 0x4a4c4e]]) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name, color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));   // 歩道は板に負けないよう手前に
      m.name = 'akagi-sidewalk'; (list === top ? group : scenery).add(m);   // 上面は木もれ日がかかるよう道と同じ group へ
    }
  }
  // ---- 駐車場の舗装: 多角形そのままの平らな板 1 枚(ふちはまっすぐ。升目のギザギザを出さない)。色はコースの路面と同じ ----
  const ROAD_COLOR = 0x4a4c4e;
  for (const P of parkings) {
    const v = [];
    for (const t of THREE.ShapeUtils.triangulateShape(P.pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of t) v.push(P.pts[k][0], P.y - 0.03, P.pts[k][1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaRoad', color: ROAD_COLOR, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.name = 'akagi-parking'; scenery.add(m);
  }
  // ---- 赤城山: 駐車場の中にある草地(座標で決めた grassAreas。看板の足元)は、舗装ではなく芝の地面にする(写真) ----
  if (real) for (const G of (data.grassAreas || []).map((g) => region(g.pts))) {
    const cx = G.pts.reduce((q, p) => q + p[0], 0) / G.pts.length, cz = G.pts.reduce((q, p) => q + p[1], 0) / G.pts.length, lot = parkings.find((Q) => inPoly(Q, cx, cz)); if (!lot || edgeDist(lot, cx, cz) > 12) continue;
    const v = []; for (const t of THREE.ShapeUtils.triangulateShape(G.pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of t) v.push(G.pts[k][0], lot.y + .02, G.pts[k][1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(v.map((_, k) => MEADOW[k % 3]), 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.name = 'akagi-lawn'; scenery.add(m);
  }
  // ---- 出入口(スロープ)のつなぎ: 白線の外から駐車場の中 1.6m まで、コースの路面と同じ色の帯で覆う(路肩の色・段・白線の外の継ぎ目を隠す) ----
  {
    const v = [], OFFS = [R - 0.02, EDGE, EDGE + 0.3, EDGE + 0.6, EDGE + 1.0, EDGE + 1.6];
    for (const P of parkings) for (const side of [-1, 1]) {
      const idxs = []; for (let i = 0; i < n; i++) if (Math.abs(routeS[i] - P.rampS) <= PARK_ENTRANCE_HALF_LENGTH + 0.5 && inPoly(P, route[i].x + tangents[i].x * side * (EDGE + 0.8), route[i].z + tangents[i].z * side * (EDGE + 0.8))) idxs.push(i);
      if (idxs.length < 2) continue;
      // 3m おきの点の間を 0.5m に割る
      const row = (i, t) => { const a = route[i], b = route[Math.min(n - 1, i + 1)], na = tangents[i], nb = tangents[Math.min(n - 1, i + 1)];
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t, nx = na.x + (nb.x - na.x) * t, nz = na.z + (nb.z - na.z) * t;
        return OFFS.map((o) => { const px = x + nx * side * o, pz = z + nz * side * o; return [px, (o <= EDGE ? y : Math.max(H(px, pz) + 0.05, o < EDGE + 0.5 ? Math.min(y, P.y) - 0.02 : -1e9)) + 0.03, pz]; }); };
      const rows = []; for (let k = 0; k + 1 < idxs.length; k++) for (let t = 0; t < 6; t++) rows.push(row(idxs[k], t / 6)); rows.push(row(idxs[idxs.length - 1], 0));
      for (let a = 0; a + 1 < rows.length; a++) for (let o = 0; o + 1 < OFFS.length; o++) { const A = rows[a][o], Bq = rows[a + 1][o], C2 = rows[a + 1][o + 1], D2 = rows[a][o + 1]; v.push(...A, ...Bq, ...C2, ...A, ...C2, ...D2); }
    }
    if (v.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaRoad', color: ROAD_COLOR, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.name = 'akagi-parking-apron'; scenery.add(m);
    }
  }
  // ---- アスファルトの拡張(aprons): 塗った形の板を 2m 以下の三角に割って、道の高さに沿わせる。道の上(路肩まで)には描かない ----
  // 拡張の近くの芝生(meadows)も、塗った形のまま板で重ねる(地面の 6m 升目の色だけだと、ふちがギザギザになるため)
  const nearAnyApron = (P) => parkAprons.some((A) => P.x1 > A.x0 - 25 && P.x0 < A.x1 + 25 && P.z1 > A.z0 - 25 && P.z0 < A.z1 + 25);
  for (const P of meadows.filter(nearAnyApron)) {
    const v = [], MAXE = 2;
    const put = (a, b, c) => {
      const L = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
      if (L > MAXE) { const ab = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bc = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], ca = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2]; put(a, ab, ca); put(ab, b, bc); put(ca, bc, c); put(ab, bc, ca); return; }
      const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[1] + b[1] + c[1]) / 3, r = roadAt(cx, cz);
      if (!r || r.d < EDGE - 0.05) return;
      for (const q of [a, b, c]) v.push(q[0], H(q[0], q[1]) + 0.03, q[1]);
    };
    for (const t of THREE.ShapeUtils.triangulateShape(P.pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) put(...t.map((k) => P.pts[k]));
    if (!v.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', color: new THREE.Color(...MEADOW), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.name = 'akagi-meadow-patch'; scenery.add(m);
  }
  for (const [list, color, nm, mname] of [[aprons, ROAD_COLOR, 'akagi-apron', 'GunmaRoad'], [sands, new THREE.Color(forest[0] * 0.9 + 0.45 * 0.1, forest[1] * 0.9 + 0.32 * 0.1, forest[2] * 0.9 + 0.1 * 0.1), 'akagi-sand', 'GunmaGrass']]) {   // 砂の所: 草地の暗い方の色 9 割 + 黄土色 1 割
    if (!list.length) continue;
    // 塗った形を 1m 升目で切り分けて三角に割る(となりの三角と頂点が必ずそろう = さかいめに割れ目ができない)
    const v = [], CELL = 1;
    const put = (a, b, c, fine = 0) => {
      // 切り抜いた所(cuts)のふち: 細かく割って、ふちのギザギザを小さくする(榛名山の実写風)
      if (verge && fine < 2) { const k = inCut(...a) + inCut(...b) + inCut(...c); if (k === 1 || k === 2) { const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ab = m(a, b), bc = m(b, c), ca = m(c, a); put(a, ab, ca, fine + 1); put(ab, b, bc, fine + 1); put(ca, bc, c, fine + 1); put(ab, bc, ca, fine + 1); return; } }
      const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[1] + b[1] + c[1]) / 3, r = roadAt(cx, cz);
      // 道の路面の下までのばして描く(道の帯が上にかぶさるので、道とのさかいめがギザギザにならない)。芝生の帯(緑地)には描かない
      if (!r || r.d < R - 0.3 || inAny(meadows, cx, cz) || inCut(cx, cz)) return;
      if (verge && (inCut(...a) || inCut(...b) || inCut(...c)) && r.d > EDGE + 2) { const y = H(cx, cz) + 0.03; for (const q of [a, b, c]) v.push(q[0], y, q[1]); return; }   // ふちが下の地面へ垂れ下がらないように、平らなまま終える
      for (const q of [a, b, c]) { const rq = roadAt(q[0], q[1]); v.push(q[0], rq && rq.d < EDGE ? rq.y - 0.06 : THREE.MathUtils.lerp(rq ? rq.y - 0.06 : H(q[0], q[1]), H(q[0], q[1]) + 0.03, rq ? THREE.MathUtils.smoothstep(rq.d, EDGE + 0.3, EDGE + 2) : 1), q[1]); }   // 路肩の下は路肩より低く(路肩の帯が上にかぶさる)。路肩の外 2m で地面の高さへ
    };
    // 多角形を縦横の線で切る(Sutherland-Hodgman)。axis 0: x, 1: z。keepLess: その線より小さい側を残す
    const clip = (P, axis, val, keepLess) => {
      const out = [], inside = (q) => (keepLess ? q[axis] <= val : q[axis] >= val);
      for (let k = 0; k < P.length; k++) {
        const a = P[k], b = P[(k + 1) % P.length], ia = inside(a), ib = inside(b);
        if (ia) out.push(a);
        if (ia !== ib) { const t = (val - a[axis]) / (b[axis] - a[axis]); out.push(axis === 0 ? [val, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, val]); }
      }
      return out;
    };
    for (const A of list) {
      for (let gx = Math.floor(A.x0 / CELL) * CELL; gx < A.x1; gx += CELL) {
        const col = clip(clip(A.pts, 0, gx, false), 0, gx + CELL, true); if (col.length < 3) continue;
        for (let gz = Math.floor(A.z0 / CELL) * CELL; gz < A.z1; gz += CELL) {
          const piece = clip(clip(col, 1, gz, false), 1, gz + CELL, true); if (piece.length < 3) continue;
          for (const t of THREE.ShapeUtils.triangulateShape(piece.map(([x, z]) => new THREE.Vector2(x, z)), [])) put(...t.map((k) => piece[k]));
        }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: mname, color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.name = nm; scenery.add(m);
  }
  // ---- 草むら(拡張のまわり): 拡張の近くの芝生の帯と、拡張の外まわり(外へ 3m)に、草の株を生やす。株は交差した 3 枚の板 ----
  if (parkAprons.length || data.grassAreas?.length || data.grassSpots?.length) {
    let sd = 3; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    const nearApron = (x, z) => parkAprons.some((A) => x > A.x0 - 25 && x < A.x1 + 25 && z > A.z0 - 25 && z < A.z1 + 25 && (inPoly(A, x, z) || edgeDist(A, x, z) < 25));
    const spots = [];
    const noTuft = (data.noTrees || []).map(region);   // 脇道(塗った所)には草の株を生やさない
    const tryAt = (x, z) => { if (verge && (onWalk(x, z) || T(x, z) - H(x, z) > .8 || Math.hypot(H(x + .8, z) - H(x - .8, z), H(x, z + .8) - H(x, z - .8)) / 1.6 > .85)) return;   /* 榛名山の実写風: コンクリートの崖・急な斜面には生やさない(赤城山と同じ) */ const r = roadAt(x, z); if (!r || r.d < EDGE + 0.3 || inPaint(x, z) || aprons.some((A) => inPoly(A, x, z)) || lots.some((L) => inPoly(L, x, z) || edgeDist(L, x, z) < 0.4) || onOsmRoad(x, z, 0.2, true) || noTuft.some((P) => inPoly(P, x, z))) return; spots.push([x, H(x, z) - 0.02, z]); };
    for (const P of meadows) {   // 芝生の帯(拡張の近くのものだけ)
      if (!nearApron((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2)) continue;
      for (let x = P.x0; x <= P.x1; x += 0.9) for (let z = P.z0; z <= P.z1; z += 0.9) { const tx = x + (rnd() - 0.5) * 0.8, tz = z + (rnd() - 0.5) * 0.8; if (inPoly(P, tx, tz)) tryAt(tx, tz); }
    }
    for (const P of noTuft) for (let k = 0; k < P.pts.length; k++) {   // 脇道(塗った所)のまわり 1〜5m に、まばらに草の株(脇道の上には一切生やさない)
      const [ax, az] = P.pts[k], [bx, bz] = P.pts[(k + 1) % P.pts.length], L = Math.hypot(bx - ax, bz - az); if (L < 6) continue;   // 短い辺(脇道の入口・奥の端)には生やさない
      let nx = -(bz - az) / L, nz = (bx - ax) / L; if (inPoly(P, (ax + bx) / 2 + nx, (az + bz) / 2 + nz)) { nx = -nx; nz = -nz; }
      for (let t = 0; t < L; t += 1.4) for (let o = 0.8; o < 5; o += 1.4) { if (rnd() < 0.7) continue; const x = ax + (bx - ax) * t / L + nx * (o + rnd() * 0.4), z = az + (bz - az) * t / L + nz * (o + rnd() * 0.4), r = roadAt(x, z); if (r && r.d < EDGE + 5) continue; tryAt(x, z); }   // 道から脇道へ入る所(道ぎわ 5m)は空ける
    }
    for (const G of data.grassAreas || []) {   // 座標で決めた草地: 中はぎっしり、外へ fade m かけて、だんだんまばらに
      const P = region(G.pts), fade = G.fade ?? 3, inner = G.inner ?? 0;   // inner: 中でも、ふちから inner m の間はふちへ行くほどまばら
      for (let x = P.x0 - fade; x <= P.x1 + fade; x += 0.8) for (let z = P.z0 - fade; z <= P.z1 + fade; z += 0.8) {
        const tx = x + (rnd() - 0.5) * 0.7, tz = z + (rnd() - 0.5) * 0.7;
        if (inPoly(P, tx, tz)) { if (!inner || rnd() < 0.25 + 0.75 * Math.min(1, edgeDist(P, tx, tz) / inner)) tryAt(tx, tz); continue; }
        const e = edgeDist(P, tx, tz); if (e < fade && rnd() > 0.15 + 0.85 * e / fade) tryAt(tx, tz);
      }
    }
    { const gs = data.grassSpots || [];   // grassSpots(秋名湖): 塗った所に生やす草の株 [x, z, x, z, ...]。見えている地面の高さに立てる
      for (let k = 0; k + 1 < gs.length; k += 2) { const x = gs[k], z = gs[k + 1], r = roadAt(x, z); if (r && r.d < EDGE + 0.3) continue; spots.push([x, Hv(x, z) - 0.02, z]); } }
    for (const A of parkAprons) for (let k = 0; k < A.pts.length; k++) {   // 拡張の外まわり
      const [ax, az] = A.pts[k], [bx, bz] = A.pts[(k + 1) % A.pts.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
      let nx = -(bz - az) / L, nz = (bx - ax) / L; if (inPoly(A, (ax + bx) / 2 + nx, (az + bz) / 2 + nz)) { nx = -nx; nz = -nz; }
      for (let t = 0; t < L; t += 0.8) for (let o = 0.1; o < 3; o += 0.9) { if (rnd() < o / 4) continue; tryAt(ax + (bx - ax) * t / L + nx * (o + rnd() * 0.5), az + (bz - az) * t / L + nz * (o + rnd() * 0.5)); }
    }
    if (spots.length) {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const c2 = cv.getContext('2d');
      // 草の葉: 細い線がたくさん立っている形(かたまりにしない)。色は草地の地面とほぼ同じ(画面で rgb(138,168,95) くらい)
      for (let k = 0; k < 90; k++) {
        const x = 3 + Math.random() * 122, h = 40 + Math.random() * 86, lean = (Math.random() - 0.5) * 18;
        // 草地の色に、木々の葉の色を 3 種類まぜる(濃い緑・緑・黄みの緑)
        const pal = [[138, 168, 95], [138, 168, 95], [48, 112, 32], [62, 138, 40], [118, 150, 46]], [cr, cg, cb] = pal[Math.floor(Math.random() * pal.length)];
        const v = 0.9 + Math.random() * 0.2;
        c2.strokeStyle = `rgb(${Math.round(cr * v)},${Math.round(cg * v)},${Math.round(cb * v)})`;
        c2.lineWidth = 0.6 + Math.random() * 0.5;
        c2.beginPath(); c2.moveTo(x, 128); c2.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); c2.stroke();
      }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const pos = [], uv = [];
      for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5;
        pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 0, -cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.3, side: THREE.DoubleSide, color: new THREE.Color().setScalar(TUFT_LIT) }), spots.length);   // 地面と同じように光を受ける(法線は上向き: 夜は暗く、ヘッドライトが当たると明るい)。昼の明るさは前と同じになるよう色を TUFT_LIT 倍
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
      spots.forEach(([x, y, z], i) => { const w = 0.7 + rnd() * 0.7; Q.setFromAxisAngle(Y, rnd() * Math.PI); im.setMatrixAt(i, M.compose(V.set(x, y, z), Q, S.set(w, 0.35 + rnd() * 0.45, w))); im.setColorAt(i, C.setHSL(0, 0, 0.95 + rnd() * 0.05)); });   // 色は絵のまま、明るさだけ少しばらつかせる
      im.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 geometryNormal = normal;'); };   // 裏から見ても上向きの法線のまま(裏面が黒くならない)
      im.material.customProgramCacheKey = () => 'akagi-tuft-up-normal';
      // 区画(60m 四方)ごとに分けて、車(カメラ)から 100m 以内の区画だけ描く(遠くの株は小さすぎて見えない。軽くするため。利用者の指示)
      const TILE = 60, tiles = new Map(), mt = new THREE.Matrix4(), cl = new THREE.Color(), pv = new THREE.Vector3();
      for (let i = 0; i < spots.length; i++) { im.getMatrixAt(i, mt); pv.setFromMatrixPosition(mt); const key = Math.floor(pv.x / TILE) + ',' + Math.floor(pv.z / TILE); if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(i); }
      for (const [key, ids] of tiles) {
        const t = new THREE.InstancedMesh(geo, im.material, ids.length); let cx = 0, cz = 0;
        ids.forEach((i, j) => { im.getMatrixAt(i, mt); t.setMatrixAt(j, mt); im.getColorAt(i, cl); t.setColorAt(j, cl); pv.setFromMatrixPosition(mt); cx += pv.x; cz += pv.z; });
        t.name = 'akagi-grass-tufts'; t.frustumCulled = false; t.userData.cx = cx / ids.length; t.userData.cz = cz / ids.length; t.visible = false;
        tuftTiles.push(t); scenery.add(t);
      }
      im.dispose?.();
    }
  }
  const parkedCars = [];   // 駐車場に停まっている車の位置と向き(main.js が CPU 車の模型を置く)
  // ---- 拡張の駐車(parkGuides の黄色い枠の向き): 枠の並びの線を拡張の中でのばし、2.7m おきに車を並べる(ところどころ空ける) ----
  if (data.parkGuides?.length && aprons.length) {
    let sd = 20261120; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    const Gd = data.parkGuides, heading = Math.atan2(Gd.reduce((a, g) => a + Math.sin(g[2]), 0), Gd.reduce((a, g) => a + Math.cos(g[2]), 0));
    let cx = Gd.reduce((a, g) => a + g[0], 0) / Gd.length, cz = Gd.reduce((a, g) => a + g[1], 0) / Gd.length;
    let ux = Gd[Gd.length - 1][0] - Gd[0][0], uz = Gd[Gd.length - 1][1] - Gd[0][1]; const ul = Math.hypot(ux, uz);
    if (ul > 0.5) { ux /= ul; uz /= ul; } else { ux = -Math.cos(heading); uz = Math.sin(heading); }   // 並ぶ向き(枠が 1 つなら車の横の向き)
    const A = aprons.find((P) => inPoly(P, cx, cz)) || aprons[0];
    const hx = Math.sin(heading), hz = Math.cos(heading);
    if (data.parkRowShift) {   // 車の列を、車の長さの向きに道路の側へずらす(奥の斜面で浮かないように)
      const rp = route[Math.max(0, nearestRoute(cx, cz, 6).i)], sg = Math.sign((rp.x - cx) * hx + (rp.z - cz) * hz) || 1;
      cx += hx * sg * data.parkRowShift; cz += hz * sg * data.parkRowShift;
    }
    const fits = (x, z) => [[2.3, 1], [2.3, -1], [-2.3, 1], [-2.3, -1]].every(([f, sdd]) => { const px = x + hx * f + ux * sdd, pz = z + hz * f + uz * sdd, r = roadAt(px, pz); return (inPoly(A, px, pz) || aprons.some((P) => inPoly(P, px, pz))) && !inAny(meadows, px, pz) && r && r.d > EDGE + 1.2; });   // 緑地にかかる所には停めない
    for (let k = -80; k <= 80; k++) {
      const x = cx + ux * k * 2.7, z = cz + uz * k * 2.7;
      if (!fits(x, z) || rnd() < 0.61) continue;   // 半分くらいは空ける
      const y = H(x, z) + 0.05;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.6, 4.3), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(x, y + 0.8, z); hit.rotation.y = heading + (rnd() < 0.5 ? 0 : Math.PI); hit.name = 'akagi-parked-car-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit);
      parkedCars.push({ x, z, y, heading: hit.rotation.y, hit });
    }
  }
  // ---- 板の駐車場(slabs)のふち: 板の高さから元の地面の下までコンクリートの側面 ----
  if (slabs.length) {
    const v = [];
    for (const S of slabs) for (let i = 0, j = S.pts.length - 1; i < S.pts.length; j = i++) {
      const a = S.pts[j], b = S.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / 1.5));
      for (let t = 0; t < k; t++) {
        const p0 = [a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k], p1 = [a[0] + (b[0] - a[0]) * (t + 1) / k, a[1] + (b[1] - a[1]) * (t + 1) / k];
        const r0 = roadAt(p0[0], p0[1]), r1 = roadAt(p1[0], p1[1]); if (r0 && r1 && Math.max(r0.d, r1.d) < EDGE + 0.3) continue;   // 道にじかに接している辺だけ作らない
        const sy = (q) => { const k = nearestRoute(q[0], q[1], 4); return route[Math.max(0, k.i)].y - 0.03; }, y0 = sy(p0), y1 = sy(p1), g0 = Math.min(H0(p0[0], p0[1]), H(p0[0], p0[1]), y0 - 0.3) - 2.5, g1 = Math.min(H0(p1[0], p1[1]), H(p1[0], p1[1]), y1 - 0.3) - 2.5;   // 側面は地面の下まで(土手の横に穴が開かないように)
        v.push(p0[0], g0, p0[1], p1[0], g1, p1[1], p1[0], y1, p1[1], p0[0], g0, p0[1], p1[0], y1, p1[1], p0[0], y0, p0[1]);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'HarunaSlabSide', color: 0x8c8b86, side: THREE.DoubleSide })); m.name = 'haruna-slab-side'; scenery.add(m);
    // 上面: 路面の色の平らな板(細かく割って、各点を近い道の点の高さに)
    const tv = [];
    for (const S of slabs) {
      const sy = (x, z) => { const k = nearestRoute(x, z, 4); return route[Math.max(0, k.i)].y + 0.06; };
      for (let x = S.x0; x < S.x1; x += 1.5) for (let z = S.z0; z < S.z1; z += 1.5) {
        const cs = [[x, z], [x + 1.5, z], [x + 1.5, z + 1.5], [x, z + 1.5]];
        if (!cs.some(([cx, cz]) => inPoly(S, cx, cz))) continue;
        // 升目をふちで切る(三角形の重心が中にあるものだけ。ふちの欠けは下の多角形の三角形で埋める)
        for (const tri of [[0, 1, 2], [0, 2, 3]]) { const P3 = tri.map((t) => cs[t]); const gx = (P3[0][0] + P3[1][0] + P3[2][0]) / 3, gz = (P3[0][1] + P3[1][1] + P3[2][1]) / 3; if (inPoly(S, gx, gz) && P3.every(([px, pz]) => inPoly(S, px, pz))) for (const [px, pz] of P3) tv.push(px, sy(px, pz), pz); }
      }
      for (const t of THREE.ShapeUtils.triangulateShape(S.pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of t) tv.push(S.pts[k][0], sy(S.pts[k][0], S.pts[k][1]) - 0.01, S.pts[k][1]);
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3)); tg.computeVertexNormals();
    const tm = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ name: 'GunmaRoad', color: 0x4a4c4e, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); tm.name = 'haruna-slab-top'; group.add(tm);
  }
  // ---- 駐車場の広場(lots)の舗装: 1.5m の升目を地面の高さに沿わせる。ふちの外の点は、ふちのいちばん近い所へ寄せる(ギザギザにしない) ----
  if (lots.length) {
    const v = [];
    const onEdge = (P, x, z) => { let best = Infinity, bx = x, bz = z; const q = P.pts; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const ax = q[j][0], az = q[j][1], dx = q[i][0] - ax, dz = q[i][1] - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, dd = (px - x) ** 2 + (pz - z) ** 2; if (dd < best) { best = dd; bx = px; bz = pz; } } return [bx, bz]; };
    // 傾いた平らな駐車場(plane): 塗った形を 1m 升目で切り分けて三角に割る(ふちが塗った形のまま、ギザギザにならない)
    const clipP = (P, axis, val, keepLess) => { const out = [], inside = (q) => (keepLess ? q[axis] <= val : q[axis] >= val); for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], ia = inside(a), ib = inside(b); if (ia) out.push(a); if (ia !== ib) { const t = (val - a[axis]) / (b[axis] - a[axis]); out.push(axis === 0 ? [val, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, val]); } } return out; };
    const vg = [];
    for (const P of lots.filter((L) => L.plane || L.line || L.road)) for (let gx = Math.floor(P.x0); gx < P.x1; gx++) {
      const colP = clipP(clipP(P.pts, 0, gx, false), 0, gx + 1, true); if (colP.length < 3) continue;
      for (let gz = Math.floor(P.z0); gz < P.z1; gz++) {
        const piece = clipP(clipP(colP, 1, gz, false), 1, gz + 1, true); if (piece.length < 3) continue;
        for (const t of THREE.ShapeUtils.triangulateShape(piece.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of [t[0], t[2], t[1]]) { const [a, b] = piece[k]; (P.surface === 'grass' ? vg : v).push(a, lotY(P, a, b) + 0.04, b); }   // 面の向きを上に
      }
    }
    // 地面の色(道わきの地面と同じ: 草原はその色、ほかは道の近くの草から森の色へ)
    const groundCol = (x, z) => { if (meadowCol(x, z)) return MEADOW; const r = roadAt(x, z), far = THREE.MathUtils.smoothstep(r ? r.d - EDGE : 99, 2.5, 7); return [0.17, 0.26, 0.08].map((g, j) => g + (AKAGI_FOREST[j] - g) * far); };
    if (vg.length) { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(vg, 3)); const gc = []; for (let k = 0; k < vg.length; k += 3) gc.push(...groundCol(vg[k], vg[k + 2])); gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); gg.computeVertexNormals(); const gm = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); gm.name = 'akagi-roadside'; scenery.add(gm); }
    // 崖の駐車場(cliff): ふちの側面(切り立った土の崖)と、ふちの外 15m の細かい地面(地形の高さどおり)
    for (const P of lots.filter((L) => L.cliff)) {
      const wv = [], tv2 = [], tc2 = [], q = P.pts;
      for (let i = 0; i < q.length; i++) {
        const [ax, az] = q[i], [bx, bz] = q[(i + 1) % q.length], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L));
        let nx = -(bz - az) / L, nz = (bx - ax) / L; if (inPoly(P, (ax + bx) / 2 + nx * 0.3, (az + bz) / 2 + nz * 0.3)) { nx = -nx; nz = -nz; }
        const ys = []; for (let k = 0; k <= m; k++) { const x = ax + (bx - ax) * k / m, z = az + (bz - az) * k / m; ys.push([x, z, lotY(P, x, z) + 0.04, H(x + nx * 0.05, z + nz * 0.05)]); }
        for (let k = 0; k < m; k++) { const [x0, z0, l0, h0] = ys[k], [x1, z1, l1, h1] = ys[k + 1], lo0 = Math.min(l0, h0) - 0.4, lo1 = Math.min(l1, h1) - 0.4, hi0 = Math.max(l0, h0), hi1 = Math.max(l1, h1);
          wv.push(x0, lo0, z0, x1, lo1, z1, x1, hi1, z1, x0, lo0, z0, x1, hi1, z1, x0, hi0, z0); }
      }
      const snap = (x, z) => { let best = Infinity, bx = x, bz = z; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const ax = q[j][0], az = q[j][1], dx = q[i][0] - ax, dz = q[i][1] - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, dd = (px - x) ** 2 + (pz - z) ** 2; if (dd < best) { best = dd; bx = px; bz = pz; } } return [bx, bz]; };
      const R12 = 15;
      for (let x = Math.floor(P.x0) - R12; x < P.x1 + R12; x++) for (let z = Math.floor(P.z0) - R12; z < P.z1 + R12; z++) {
        const cx = x + 0.5, cz = z + 0.5; if ([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].every(([a, b]) => inPoly(P, a, b)) || (!inPoly(P, cx, cz) && edgeDist(P, cx, cz) > R12)) continue;   // ふちにかかる升目も張る(中の点はふちへ寄せる)
        if ([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1], [cx, cz]].some(([a, b]) => lots.some((L2) => L2 !== P && inPoly(L2, a, b)))) continue;   // ほかの駐車場にかかる所には張らない(そちらの細かい地面が覆う)
        // 道にかかる升目は、道のふち(中心から EDGE)の線で切って外側だけ張る。ふちの線上の点は道の高さ
        let poly = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]], onEdgeLine = new Set();
        const rk = nearestRoute(cx, cz);
        const nearLot = inPoly(P, cx, cz) || edgeDist(P, cx, cz) < 3, OFFL = nearLot ? EDGE : CLIFF_CL;   // 駐車場の近くは道のふちまで、ほかは側溝の外の線まで(側溝は道わきの地面のまま)
        if (rk.i >= 0 && rk.d < OFFL + 2) {
          const q0 = route[rk.i], nn = tangents[rk.i], sg = (cx - q0.x) * nn.x + (cz - q0.z) * nn.z >= 0 ? 1 : -1, sd = ([a, b]) => sg * ((a - q0.x) * nn.x + (b - q0.z) * nn.z) - OFFL;
          const out = [];
          for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], da = sd(A), db = sd(B); if (da >= 0) out.push(A); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db), C = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; onEdgeLine.add(C); out.push(C); } }
          poly = out; if (poly.length < 3) continue;
        }
        const yAt = (a, b) => { const r = roadAt(a, b); return r && r.d < EDGE + 0.05 ? r.y - 0.03 : H(a, b); };   // 道のふちは道の高さ
        const cs = poly.map((pt) => { const [a, b] = pt; if (onEdgeLine.has(pt)) return [a, b, nearLot ? roadAt(a, b).y - 0.03 : H(a, b)]; if (!inPoly(P, a, b)) return [a, b, yAt(a, b)]; const [sx, sz] = snap(a, b), l = Math.hypot(sx - a, sz - b) || 1; return [sx, sz, yAt(sx + (sx - a) / l * 0.08, sz + (sz - b) / l * 0.08)]; });   // ふちの点: 中の点からふちへ向かう向きに少し外の高さ(崖の上端・下端とそろう)
        for (let k = 1; k + 1 < cs.length; k++) for (const j of [0, k + 1, k]) { const [a, b, y] = cs[j]; tv2.push(a, y + 0.02, b); tc2.push(...groundCol(a, b)); }
      }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3)); wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ name: 'GunmaCliff', color: 0x75695a, side: THREE.DoubleSide })); wm.name = 'akagi-lot-cliff'; scenery.add(wm);
      const tg2 = new THREE.BufferGeometry(); tg2.setAttribute('position', new THREE.Float32BufferAttribute(tv2, 3)); tg2.setAttribute('color', new THREE.Float32BufferAttribute(tc2, 3)); tg2.computeVertexNormals();
      const tm2 = new THREE.Mesh(tg2, new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); tm2.name = 'akagi-roadside'; scenery.add(tm2);
    }
    for (const P of lots.filter((L) => !L.plane && !L.line && !L.road)) for (let x = P.x0 - 1.5; x < P.x1 + 1.5; x += 1.5) for (let z = P.z0 - 1.5; z < P.z1 + 1.5; z += 1.5) {
      const cs = [[x, z], [x + 1.5, z], [x + 1.5, z + 1.5], [x, z + 1.5]], ins = cs.map(([a, b]) => inPoly(P, a, b));
      if (!ins.some(Boolean)) continue;
      const q = cs.map(([a, b], k) => (ins[k] ? [a, b] : onEdge(P, a, b)));
      for (const tri of [[0, 1, 2], [0, 2, 3]]) for (const k of tri) { const [a, b] = q[k]; v.push(a, H(a, b) + 0.04, b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ name: 'GunmaRoad', color: 0x4a4c4e, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); m.name = 'haruna-lot'; group.add(m);
  }
  // ---- 塗って決めた緑の金網(nets の折れ線)。高さ 1.5m、支柱 2m おき。当たり判定あり ----
  if (data.nets?.length) {
    const net = [], uvs = [], wall = [], postAt = [], HN = 1.5;
    for (const line of data.nets) for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 2));
      for (let t = 0; t < k; t++) {
        const p0 = [a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k], p1 = [a[0] + (b[0] - a[0]) * (t + 1) / k, a[1] + (b[1] - a[1]) * (t + 1) / k], y0 = H(p0[0], p0[1]), y1 = H(p1[0], p1[1]), l = L / k, u0 = t * l / 0.5, u1 = (t + 1) * l / 0.5;
        net.push(p0[0], y0, p0[1], p1[0], y1, p1[1], p1[0], y1 + HN, p1[1], p0[0], y0, p0[1], p1[0], y1 + HN, p1[1], p0[0], y0 + HN, p0[1]);
        uvs.push(u0, 0, u1, 0, u1, HN / 0.5, u0, 0, u1, HN / 0.5, u0, HN / 0.5);
        wall.push(p0[0], y0 - 0.2, p0[1], p1[0], y1 - 0.2, p1[1], p1[0], y1 + 1.3, p1[1], p0[0], y0 - 0.2, p0[1], p1[0], y1 + 1.3, p1[1], p0[0], y0 + 1.3, p0[1]);
        postAt.push([p0[0], y0, p0[1]]); if (t === k - 1) postAt.push([p1[0], y1, p1[1]]);
      }
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d');
    cx.strokeStyle = 'rgba(40,120,80,0.95)'; cx.lineWidth = 2.2;
    for (let k = -64; k < 128; k += 16) { cx.beginPath(); cx.moveTo(k, 0); cx.lineTo(k + 64, 64); cx.stroke(); cx.beginPath(); cx.moveTo(k + 64, 0); cx.lineTo(k, 64); cx.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(net, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x0a2416 })); m.name = 'haruna-net'; scenery.add(m);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'haruna-net-wall'; scenery.add(wm); colliders.push(wm);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, HN + 0.05, 0.07), new THREE.MeshLambertMaterial({ color: 0x1f8a5a }), postAt.length), M4 = new THREE.Matrix4();
    postAt.forEach(([x, y, z], k) => posts.setMatrixAt(k, M4.makeTranslation(x, y + (HN + 0.05) / 2, z))); posts.name = 'haruna-net'; posts.computeBoundingSphere(); scenery.add(posts);
  }
  // ---- 塗って決めた建物(houses: { type, r: 長方形の4隅 })。写真をもとにした簡単な形 ----
  for (const Hs of data.houses || []) {
    const r = Hs.r, e01 = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), e12 = Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]);
    const Q = e01 >= e12 ? r : [r[1], r[2], r[3], r[0]], len = Math.max(e01, e12), wid = Math.min(e01, e12);
    const cx = (Q[0][0] + Q[2][0]) / 2, cz = (Q[0][1] + Q[2][1]) / 2, ux = (Q[1][0] - Q[0][0]) / len, uz = (Q[1][1] - Q[0][1]) / len;
    const ys = r.map(([x, z]) => H(x, z)).concat([H(cx, cz)]), y0 = Math.min(...ys), yTop = Math.max(...ys);
    // 道(いちばん近い道の点)の向きを正面(+z の側)にする
    const k0 = nearestRoute(cx, cz, 6), rp = route[Math.max(0, k0.i)], fx = rp.x - cx, fz = rp.z - cz;
    let ang = Math.atan2(-uz, ux); const nzx = Math.sin(ang), nzz = Math.cos(ang); if (nzx * fx + nzz * fz < 0) ang += Math.PI;   // 箱の +z が道を向く
    const g = new THREE.Group(); g.position.set(cx, y0, cz); g.rotation.y = ang; g.name = 'haruna-house-' + Hs.type;
    const lam = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c, side: THREE.DoubleSide }, o));
    const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y + h / 2, z); g.add(b); return b; };
    const plate = (w, h, mat, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; };
    const textTex = (lines, w, h, bg, fg, vertical = false) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (vertical) { const ch = [...lines[0]], fs = Math.min(w * 0.8, h / (ch.length + 0.5)); x.font = `bold ${fs}px sans-serif`; ch.forEach((t, i) => x.fillText(t, w / 2, (i + 0.75) * h / (ch.length + 0.5))); }
      else { const fs = h / (lines.length + 0.6); x.font = `bold ${fs}px sans-serif`; lines.forEach((t, i) => x.fillText(t, w / 2, (i + 0.8) * h / (lines.length + 0.6))); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); };
    const dark = lam(0x2a2f35), base = yTop - y0;   // 斜面では床を高い方にそろえ、下は土台で埋める
    const windows = (w, d, h0, rows, cols, mat = dark, ww = 1.0, wh = 0.9) => { for (let rr = 0; rr < rows; rr++) for (let c = 0; c < cols; c++) { const x = -w / 2 + (c + 0.5) * w / cols, y = base + h0 + rr * 3 + 1.6; plate(ww, wh, mat, x, y, d / 2 + 0.03); plate(ww, wh, mat, x, y, -d / 2 - 0.03, Math.PI); } };
    let body = null;
    if (base > 0.05) box(len, base, wid, lam(0x6f6a62));
    if (Hs.type === 'hotel') {   // A: 5 階建てのホテル。うすい桃色の壁、緑の屋根
      const W = len * 0.92, D = wid * 0.92, FL = 5;
      body = box(W, FL * 3, D, lam(0xd9b9b2), 0, base, 0); windows(W, D, 0, FL, Math.max(4, Math.round(W / 3)), dark, 1.6, 1.2);
      const rv = [], hw = W / 2 + 0.4, hd = D / 2 + 0.4, yR = base + FL * 3, rise = 2.2, ix = Math.max(0.5, hw - hd * 0.6), iz = hd * 0.4;
      const q = (a, b2, c, d2) => rv.push(...a, ...b2, ...c, ...a, ...c, ...d2);
      q([-hw, yR, hd], [hw, yR, hd], [ix, yR + rise, iz], [-ix, yR + rise, iz]); q([hw, yR, -hd], [-hw, yR, -hd], [-ix, yR + rise, -iz], [ix, yR + rise, -iz]);
      q([hw, yR, hd], [hw, yR, -hd], [ix, yR + rise, -iz], [ix, yR + rise, iz]); q([-hw, yR, -hd], [-hw, yR, hd], [-ix, yR + rise, iz], [-ix, yR + rise, -iz]); q([-ix, yR + rise, iz], [ix, yR + rise, iz], [ix, yR + rise, -iz], [-ix, yR + rise, -iz]);
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, lam(0x3e7a68)));
    } else if (Hs.type === 'busoffice') {   // B: 群馬バスの営業所。1 階は白い箱、2 階は少し小さい箱、平らな屋根、看板
      const W = len * 0.9, D = wid * 0.85;
      body = box(W, 3.2, D, lam(0xe8e8e4), 0, base, 0); box(W + 0.6, 0.35, D + 0.6, lam(0x55585c), 0, base + 3.2, 0);
      box(W * 0.75, 2.8, D * 0.7, lam(0xdcdcd6), -W * 0.08, base + 3.55, -D * 0.1); box(W * 0.75 + 0.4, 0.25, D * 0.7 + 0.4, lam(0x8c8f93), -W * 0.08, base + 6.35, -D * 0.1);
      plate(Math.min(5, W * 0.6), 0.9, textTex(['群馬バス'], 512, 96, '#3a3d42', '#ffffff'), 0, base + 3.0, D / 2 + 0.32);
      plate(1.8, 2.2, dark, -W * 0.25, base + 1.1, D / 2 + 0.03); plate(2.4, 1.2, dark, W * 0.2, base + 1.7, D / 2 + 0.03); windows(W * 0.75, D * 0.7, 3.55, 1, 3, dark, 1.2, 0.9);
    } else if (Hs.type === 'house') {   // C: 2 階建て。ベージュの壁、灰色の切妻屋根、1 階に庇
      const W = len * 0.9, D = wid * 0.9;
      body = box(W, 6, D, lam(0xd9d3c6), 0, base, 0); windows(W, D, 0.2, 2, 3, dark, 1.1, 0.9);
      const RISE = Math.min(2, D * 0.3), hw = D / 2 + 0.5, hl = W / 2 + 0.5, rv = [];
      for (const sd of [-1, 1]) rv.push(-hl, base + 6, sd * hw, hl, base + 6, sd * hw, hl, base + 6 + RISE, 0, -hl, base + 6, sd * hw, hl, base + 6 + RISE, 0, -hl, base + 6 + RISE, 0);
      for (const sx of [-1, 1]) rv.push(sx * W / 2, base + 6, -D / 2, sx * W / 2, base + 6, D / 2, sx * W / 2, base + 6 + RISE * (D / 2) / hw, 0);
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, lam(0x5d6166)));
    } else if (Hs.type === 'whiteHouse') {   // 白壁の 2 階建て、ピンクの切妻屋根(写真の家)
      const W = len * 0.92, D = wid * 0.92, roofC = lam(0xc9727a);
      body = box(W, 6, D, lam(0xf2f0ea), 0, base, 0);
      // 道路側の面(Hs.front の点、なければいちばん近い道の点を向く面): 1 階は入口と、その横に窓 1 つ。2 階は窓 2 つ
      const [tx, tz] = Hs.front || [rp.x, rp.z], wx = tx - cx, wz = tz - cz, lx = wx * Math.cos(ang) - wz * Math.sin(ang), lz = wx * Math.sin(ang) + wz * Math.cos(ang);
      const onX = Math.abs(lx) > Math.abs(lz), sgn = Math.sign(onX ? lx : lz) || 1, FW = onX ? D : W;   // 正面の幅
      const front = (w, h, mat, a, y) => (onX ? plate(w, h, mat, sgn * (W / 2 + 0.03), y, -sgn * a, sgn * Math.PI / 2) : plate(w, h, mat, sgn * a, y, sgn * (D / 2 + 0.03), sgn > 0 ? 0 : Math.PI));
      front(1.2, 2.2, lam(0x6d5a48), -FW * 0.2, base + 1.1); front(1.3, 1.1, dark, FW * 0.2, base + 1.7);
      for (const sx of [-1, 1]) front(1.3, 1.1, dark, sx * FW * 0.22, base + 4.4);
      { const eb = box(onX ? 1.3 : Math.min(3, FW * 0.4), 0.12, onX ? Math.min(3, FW * 0.4) : 1.3, roofC, 0, base + 2.7, 0); if (onX) eb.position.set(sgn * (W / 2 + 0.65), base + 2.7, sgn * FW * 0.2); else eb.position.set(-sgn * FW * 0.2, base + 2.7, sgn * (D / 2 + 0.65)); }   // 玄関の庇(ピンク)
      const RISE = Math.min(2.4, D * 0.35), hw = D / 2 + 0.6, hl = W / 2 + 0.5, rv = [];
      for (const sd of [-1, 1]) rv.push(-hl, base + 6, sd * hw, hl, base + 6, sd * hw, hl, base + 6 + RISE, 0, -hl, base + 6, sd * hw, hl, base + 6 + RISE, 0, -hl, base + 6 + RISE, 0);
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.computeVertexNormals();
      const roof = new THREE.Mesh(rg, roofC); g.add(roof);
      for (const sx of [-1, 1]) { const gv = [sx * W / 2, base + 6, -D / 2, sx * W / 2, base + 6, D / 2, sx * W / 2, base + 6 + RISE * (D / 2) / hw, 0], gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3)); gg.computeVertexNormals(); g.add(new THREE.Mesh(gg, lam(0xf2f0ea))); }   // 妻壁は白
    } else if (Hs.type === 'hexHouse') {   // 正六角形の平屋。白い壁、オレンジの六角すいの屋根、てっぺんに小さな換気塔(写真の建物)
      const Rh = Hs.radius ?? Math.min(len, wid) / 2, WH = 3.2, roofC = lam(0xd2582e, { flatShading: true });
      // 床は水平で、まわりの地面のいちばん高い所にそろえる。下のすき間は茶色の崖のような土台(六角柱)
      const hy = []; for (let k = 0; k < 12; k++) { const t = k * Math.PI / 6; hy.push(H(cx + Math.cos(t) * Rh, cz + Math.sin(t) * Rh)); } hy.push(H(cx, cz));
      const yLo = Math.min(...hy) - 0.2, hb = Math.max(...hy) - yLo; g.position.y = yLo;
      if (Hs.frontLine) { const [[ax, az], [bx, bz]] = Hs.frontLine; let nx = bz - az, nz = -(bx - ax); if (nx * ((ax + bx) / 2 - cx) + nz * ((az + bz) / 2 - cz) < 0) { nx = -nx; nz = -nz; } g.rotation.y = Math.atan2(nx, nz); }   // 入口の面(frontLine の線と平行な面)を指定の向きに
      { const bm = new THREE.Mesh(new THREE.CylinderGeometry(Rh + 0.1, Rh + 0.1, hb, 6), lam(0x75695a, { flatShading: true })); bm.position.set(0, hb / 2, 0); bm.rotation.y = Math.PI / 6; g.add(bm); }
      body = new THREE.Mesh(new THREE.CylinderGeometry(Rh, Rh, WH, 6), lam(0xf2f0ea, { flatShading: true })); body.position.set(0, hb + WH / 2, 0); body.rotation.y = Math.PI / 6; g.add(body);
      const RO = Rh + 0.9, RISE = Rh * 0.55, roof = new THREE.Mesh(new THREE.ConeGeometry(RO, RISE, 6), roofC); roof.position.set(0, hb + WH + RISE / 2, 0); roof.rotation.y = Math.PI / 6; g.add(roof);
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.7, 6), lam(0xe6e6e0, { flatShading: true })); tw.position.set(0, hb + WH + RISE * 0.82 + 0.35, 0); g.add(tw);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 6), roofC); cap.position.set(0, hb + WH + RISE * 0.82 + 1.4, 0); g.add(cap);
      // 6 つの壁: 道に向いた面に入口、ほかの面に窓
      const ap = Rh * Math.cos(Math.PI / 6);
      for (let f = 0; f < 6; f++) { const a = f * Math.PI / 3, px = Math.sin(a) * (ap + 0.03), pz = Math.cos(a) * (ap + 0.03);   // 面の中心(1 つの面が +z = 道の向き)
        if (f === 0) plate(1.6, 2.2, lam(0x6d5a48), px, hb + 1.1, pz, a); else plate(Math.min(2.4, Rh * 0.6), 1.1, dark, px, hb + 1.8, pz, a); }
    } else if (Hs.type === 'orangeHouse') {   // 平屋の小さな四角い建物。白い壁、オレンジの切妻屋根
      const W = len * 0.95, D = wid * 0.95, roofC = lam(0xd2582e);
      body = box(W, 3, D, lam(0xf2f0ea), 0, base, 0); plate(1.0, 2.0, lam(0x6d5a48), -W * 0.2, base + 1.0, D / 2 + 0.03); plate(1.2, 0.9, dark, W * 0.2, base + 1.7, D / 2 + 0.03);
      const RISE = Math.min(1.8, D * 0.35), hw = D / 2 + 0.5, hl = W / 2 + 0.4, rv = [];
      for (const sd of [-1, 1]) rv.push(-hl, base + 3, sd * hw, hl, base + 3, sd * hw, hl, base + 3 + RISE, 0, -hl, base + 3, sd * hw, hl, base + 3 + RISE, 0, -hl, base + 3 + RISE, 0);
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, roofC));
      for (const sx of [-1, 1]) { const gv = [sx * W / 2, base + 3, -D / 2, sx * W / 2, base + 3, D / 2, sx * W / 2, base + 3 + RISE * (D / 2) / hw, 0], gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3)); gg.computeVertexNormals(); g.add(new THREE.Mesh(gg, lam(0xf2f0ea))); }
    } else if (Hs.type === 'toilet') {   // E: 公衆トイレ。上は白壁、下は濃い灰色、黒い瓦の切妻屋根
      const W = len * 0.9, D = wid * 0.85;
      body = box(W, 1.2, D, lam(0x3a3d41), 0, base, 0); box(W, 1.8, D, lam(0xf0efe9), 0, base + 1.2, 0);
      const RISE = Math.min(1.6, D * 0.3), hw = D / 2 + 0.6, hl = W / 2 + 0.6, rv = [], y = base + 3;
      for (const sd of [-1, 1]) rv.push(-hl, y, sd * hw, hl, y, sd * hw, hl, y + RISE, 0, -hl, y, sd * hw, hl, y + RISE, 0, -hl, y + RISE, 0);
      for (const sx of [-1, 1]) rv.push(sx * W / 2, y, -D / 2, sx * W / 2, y, D / 2, sx * W / 2, y + RISE * (D / 2) / hw, 0);
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, lam(0x2c3036)));
      plate(1.0, 2.0, lam(0x6d5a48), -W * 0.25, base + 1.0, D / 2 + 0.03); plate(1.0, 2.0, lam(0x6d5a48), W * 0.25, base + 1.0, D / 2 + 0.03); plate(1.4, 1.0, lam(0xcfc6a8), 0, base + 1.8, D / 2 + 0.03);
    } else if (Hs.type === 'busSign') {   // D: バスのりばの看板(白い板 3 枚と、緑の頭の青い縦長の板)
      const wood = lam(0x8a8a86);
      for (const x of [-1.3, 0.2, 1.4]) box(0.12, 4.2, 0.12, wood, x, base, 0);
      plate(1.4, 1.1, textTex(['かのうや', 'この先300m'], 256, 200, '#f4f4f0', '#5a2a1a'), -0.55, base + 3.3, 0.08); plate(1.4, 1.1, textTex(['福一', 'この先150m'], 256, 200, '#f4f4f0', '#3a1a10'), -0.55, base + 2.1, 0.08);
      plate(1.4, 1.0, lam(0xf4f4f0), -0.55, base + 0.95, 0.08);
      plate(0.9, 3.4, textTex(['バスのりば'], 96, 360, '#ffffff', '#1f5fb8', true), 0.85, base + 1.9, 0.1); plate(0.9, 0.9, textTex(['榛名湖', '水沢観音', '方面'], 160, 160, '#7ed957', '#1a3a10'), 0.85, base + 4.0, 0.1);
      for (const p of [[-0.55, 3.3], [-0.55, 2.1], [-0.55, 0.95], [0.85, 1.9], [0.85, 4.0]]) plate(p[0] < 0 ? 1.4 : 0.9, p[0] < 0 ? 1.1 : (p[1] > 3 ? 0.9 : 3.4), lam(0xdedede), p[0], base + p[1], 0.06, Math.PI);
    } else if (Hs.type === 'booth') {   // F: 駐車場の管理人の小さな小屋
      body = box(1.8, 2.3, 2.2, lam(0xd8d8d2), 0, base, 0); box(2.2, 0.15, 2.6, lam(0x6b6f74), 0, base + 2.3, 0);
      plate(1.2, 0.8, lam(0x86a7b8), 0, base + 1.5, 1.13); plate(1.2, 0.8, lam(0x86a7b8), 0.92, base + 1.5, 0, Math.PI / 2); plate(0.8, 1.9, lam(0x9a9a94), -0.92, base + 0.95, 0, -Math.PI / 2);
    }
    scenery.add(g); g.updateMatrixWorld(true); if (body) colliders.push(body);
  }
  // ---- 湖の見えない壁(lakeWall: 岸に沿った線。桟橋もふくめ、車は湖に入れない) ----
  if (data.lakeWall?.length) {
    const wv = [];
    for (const L of data.lakeWall) for (let k = 0; k + 1 < L.length; k++) { const [ax, az] = L[k], [bx, bz] = L[k + 1], ya = H(ax, az), yb = H(bx, bz);
      wv.push(ax, ya - 3, az, bx, yb - 3, bz, ax, ya + 4, az, ax, ya + 4, az, bx, yb - 3, bz, bx, yb + 4, bz); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'harunako-lake-wall'; scenery.add(wm); wm.updateMatrixWorld(true); colliders.push(wm);
  }
  // ---- 塗って決めた白線(edgeLines: 古いアスファルトの道の両わきの白線。[[x, z], ...] の線)。見えている地面の高さに沿わせる(幅 15cm)
  if (data.edgeLines?.length) {
    const lv = [];
    for (const L of data.edgeLines) for (let k = 0; k + 1 < L.length; k++) {
      const [ax, az] = L[k], [bx, bz] = L[k + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1, nx = -dz / len * 0.075, nz = dx / len * 0.075;
      const ya = Hv(ax, az) + 0.04, yb = Hv(bx, bz) + 0.04;
      lv.push(ax - nx, ya, az - nz, bx - nx, yb, bz - nz, ax + nx, ya, az + nz, ax + nx, ya, az + nz, bx - nx, yb, bz - nz, bx + nx, yb, bz + nz);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lv, 3)); lg.computeVertexNormals();
    const lm = new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ color: 0xdcdcd4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); lm.name = 'harunako-edge-line'; scenery.add(lm);
  }
  // ---- 塗って決めた建物(bldgs: { fl: 階数, roofC: 屋根の色, parts: [{ c: 中心, a: 棟の向き, L: 棟の向きの長さ, W: 幅, roof: null | { t0, t1, rise } }] }) ----
  // 壁は白いグレー。roof がない部分は屋根のない四角い箱。t0 / t1: 寄棟の棟の端(null は切妻で四角の端まで)。床は足もとのいちばん高い所、下は土台
  if (data.bldgs?.length) {
    const bgrp = new THREE.Group();   // いったんここに作って、あとで色ごとにまとめる(描く回数を減らす)
    const wallM = new THREE.MeshLambertMaterial({ color: 0xe2e2de }), capM = new THREE.MeshLambertMaterial({ color: 0xb9b9b4 });
    const accents = lake?.roofAccents(data.bldgs);
    const roofMs = {}, roofM = (c) => (roofMs[c] ||= new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
    const gableM = new THREE.MeshLambertMaterial({ color: 0xe2e2de, side: THREE.DoubleSide });
    for (const B of data.bldgs) {
      // 壁は一色(土台も壁と同じ色)。本コースから 60m より遠い屋根のある建物は、壁も屋根と同じ色(利用者の指示)
      const c0 = B.parts[0].c || B.parts[0].poly[0], farB = B.parts.some((P) => P.roof) && nearestRoute(c0[0], c0[1]).d > 60;
      const wM = farB ? roofM(B.roofC) : wallM, gM = farB ? roofM(B.roofC) : gableM;
      const corners = B.parts.flatMap((P) => { if (P.poly) return P.poly; const ux = Math.cos(P.a), uz = Math.sin(P.a), hl = P.L / 2, hw = P.W / 2; return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([s, t]) => [P.c[0] + ux * hl * s - uz * hw * t, P.c[1] + uz * hl * s + ux * hw * t]); });
      const hs = corners.map(([x, z]) => H(x, z)), y0 = Math.min(...hs) - 0.3, yF = Math.max(...hs) + 0.15, yW = yF + B.fl * 3.2;
      for (const P of B.parts) {
        if (P.poly) {   // 丸い・曲がった建物: 塗った形のまま立てる(屋根のない箱)
          const sh = new THREE.Shape(P.poly.map(([x, z]) => new THREE.Vector2(x, z))), eg = new THREE.ExtrudeGeometry(sh, { depth: yW - y0, bevelEnabled: false });
          eg.rotateX(Math.PI / 2); const m = new THREE.Mesh(eg, wallM); m.position.y = yW; m.name = 'harunako-bldg'; bgrp.add(m); m.updateMatrixWorld(true); colliders.push(m);
          const cg = new THREE.ShapeGeometry(sh); cg.rotateX(Math.PI / 2); const cap = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ color: 0xb9b9b4, side: THREE.DoubleSide })); cap.position.y = yW + 0.02; bgrp.add(cap);
          continue;
        }
        const g = new THREE.Group(); g.position.set(P.c[0], 0, P.c[1]); g.rotation.y = -P.a; g.name = 'harunako-bldg';
        const box = (w, h, d, mat, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(0, y + h / 2, 0); g.add(b); return b; };
        box(P.L, yF - y0, P.W, wM, y0);
        const body = box(P.L, yW - yF, P.W, wM, yF);
        const hl = P.L / 2, hw = P.W / 2;
        if (!P.roof) box(P.L + 0.3, 0.35, P.W + 0.3, capM, yW);   // 屋根のない四角い建物: 上のふちだけ
        else {
          const o = 0.5, R = P.roof.rise, yE = yW - R * o / hw, yR = yW + R, r0 = P.roof.t0 ?? -(hl + o), r1 = P.roof.t1 ?? (hl + o), ex = hl + o, ez = hw + o, rv = [], wv = [];
          const tri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
          for (const s of [-1, 1]) { const A = [-ex, yE, s * ez], Bq = [ex, yE, s * ez], C = [r1, yR, 0], D = [r0, yR, 0]; tri(rv, A, Bq, C); tri(rv, A, C, D); }   // 両側の流れ
          if (P.roof.t0 != null) tri(rv, [-ex, yE, -ez], [-ex, yE, ez], [r0, yR, 0]); else tri(wv, [-hl, yW, -hw], [-hl, yW, hw], [-hl, yR, 0]);   // 端: 寄棟は屋根、切妻は妻壁
          if (P.roof.t1 != null) tri(rv, [ex, yE, -ez], [ex, yE, ez], [r1, yR, 0]); else tri(wv, [hl, yW, -hw], [hl, yW, hw], [hl, yR, 0]);
          const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.computeVertexNormals(); g.add(new THREE.Mesh(rg, roofM(accents?.get(B) ?? B.roofC)));
          if (wv.length) { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3)); wg.computeVertexNormals(); g.add(new THREE.Mesh(wg, gM)); }
        }
        bgrp.add(g); g.updateMatrixWorld(true); colliders.push(body);
      }
    }
    // 同じ色(材質)の部品を 1 つにまとめて描く(見た目は同じ、描く回数が減る)。ぶつかる壁(colliders)は元の形のまま
    bgrp.updateMatrixWorld(true);
    const groups = new Map();
    bgrp.traverse((o) => { if (!o.isMesh) return; const m = o.material, key = m.color.getHexString() + '-' + m.side; let G2 = groups.get(key); if (!G2) groups.set(key, (G2 = { mat: m, pos: [], nrm: [] }));
      let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); if (!geo.getAttribute('normal')) geo.computeVertexNormals(); geo.applyMatrix4(o.matrixWorld);
      G2.pos.push(...geo.getAttribute('position').array); G2.nrm.push(...geo.getAttribute('normal').array); geo.dispose(); });
    for (const G2 of groups.values()) { const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(G2.pos, 3)); mg.setAttribute('normal', new THREE.Float32BufferAttribute(G2.nrm, 3));
      const mm = new THREE.Mesh(mg, G2.mat); mm.name = 'harunako-bldg'; scenery.add(mm); }
  }
  // ---- 座標で決めた木陰(shadeAreas: { pts, fade, opacity }): まわりの木陰と同じ色味・模様(暗い所に光の斑点)を地面に重ね、外へだんだん薄く ----
  if (data.shadeAreas?.length) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c2 = cv.getContext('2d');
    c2.fillStyle = '#ffffff'; c2.fillRect(0, 0, 128, 128);
    let sd = 20260924; const rr = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
    c2.filter = 'blur(1.2px)';
    for (let i = 0; i < 120; i++) { const x = rr() * 128, y = rr() * 128, rx = 1.5 + rr() * 7, ry = 1 + rr() * 4, an = rr() * Math.PI; c2.fillStyle = `rgba(0,0,0,${0.55 + rr() * 0.45})`; for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) { c2.beginPath(); c2.ellipse(x + dx, y + dy, rx, ry, an, 0, Math.PI * 2); c2.fill(); } }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const v = [], uv = [], col = [];
    // 座標の範囲の中はその色、外へ fade m かけて少しずつ薄く(まわりの木陰と同じ色・模様のグラデーション)
    for (const S of data.shadeAreas) {
      const A = region(S.pts || S), fade = S.fade ?? 0, op = S.opacity ?? 0.3;
      const al = (x, z) => (inPoly(A, x, z) ? 1 : fade > 0 ? 1 - THREE.MathUtils.smoothstep(edgeDist(A, x, z), 0, fade) : 0);
      for (let x = A.x0 - fade; x < A.x1 + fade; x += 1) for (let z = A.z0 - fade; z < A.z1 + fade; z += 1) {
        const cs = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]], aa = cs.map(([a, b]) => al(a, b) * op);
        if (aa.every((t) => t <= 0.001)) continue;
        for (const tri of [[0, 1, 2], [0, 2, 3]]) for (const k of tri) { const [a, b] = cs[k], r = roadAt(a, b); v.push(a, H(a, b) + 0.12, b); uv.push(a * 0.07, b * 0.07); col.push(0, 0, 0, r && r.d < EDGE + 0.5 ? 0 : aa[k]); }   // 道の上にはかけない
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, alphaMap: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.name = 'haruna-shade-area'; m.renderOrder = 2; scenery.add(m);
  }
  // ---- 塗って決めた駐車(parkCars: [x, z, 向き])。車の見た目は main.js、ここは当たり判定 ----
  for (const [x, z, ang] of data.parkCars || []) {
    const y = H(x, z) + 0.05, hit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.6, 4.3), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, y + 0.8, z); hit.rotation.y = ang; hit.name = 'akagi-parked-car-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit);
    parkedCars.push({ x, z, y, heading: ang, hit });
  }
  if (data.shinsaka) {   // 赤城山: 新坂平駐車場の看板と石碑(位置と向きは利用者の座標)。当たり判定あり
    const { sign, stone } = data.shinsaka; scenery.add(shinsakaEntrance({ sign, stone, height: H }));
    for (const [o, w, d] of [[sign, .3, .3], [stone, 1.2, .55]]) { const hit = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(o.x, H(o.x, o.z) + 1, o.z); hit.rotation.y = o.face; hit.name = 'akagi-sign-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit); }
  }
  if (data.ranchSign) {   // 赤城山: 道の上へ張り出す緑の看板(柱の位置は利用者の座標)。柱だけ当たり判定
    const [x, z] = data.ranchSign, i = nearestRoute(x, z).i, a = route[Math.max(0, i - 1)], b = route[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), along = { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
    scenery.add(ranchSign({ x, z, along, side: Math.sign((route[i].x - x) * along.z - (route[i].z - z) * along.x) || 1, height: H }));
    const hit = new THREE.Mesh(new THREE.BoxGeometry(.3, 2.2, .3), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, H(x, z) + 1, z); hit.name = 'akagi-sign-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit);
  }
  if (data.maebashiSign) {   // 赤城山: 「前橋・赤城」の看板(位置と向きは利用者の座標)
    const o = data.maebashiSign; scenery.add(maebashiSign({ ...o, height: H }));
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, .2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(o.x, H(o.x, o.z) + 1, o.z); hit.rotation.y = o.face; hit.name = 'akagi-sign-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit);
  }
  // ---- 入口の看板(signBoards: { x, z, text }、写真の「赤城ふれあいの森」): こげ茶の木の枠(鳥居のような上の横木)に白い縦長の板、文字は縦書き。板は道の方を向く ----
  for (const B of data.signBoards || []) {
    if (akagi) {   // 赤城山: 姫百合駐車場の入口。看板の位置と向きは指示のまま、見た目は写真から
      const q = route[Math.max(0, nearestRoute(B.x, B.z).i)], face = Math.atan2(q.x - B.x, q.z - B.z) + (B.turn || 0) * Math.PI / 180;
      const toRoad = (x, z) => { const r = nearestRoute(x, z), t = tangents[r.i], p = route[r.i], s = -Math.sign((x - p.x) * t.x + (z - p.z) * t.z); return { x: t.x * s, z: t.z * s, d: r.d - EDGE }; };
      scenery.add(himeyuriEntrance({ x: B.x, z: B.z, face, height: H, toRoad, stakes: [[-1491.1, 1773.4], [-1482.4, 1784.9]] }));
      continue;
    }
    const r = nearestRoute(B.x, B.z), q = route[Math.max(0, r.i)], face = Math.atan2(q.x - B.x, q.z - B.z) + (B.turn || 0) * Math.PI / 180, y = H(B.x, B.z) - 0.1;   // turn: 道に向けた向きから回す角度(度)
    const g = new THREE.Group(); g.position.set(B.x, y, B.z); g.rotation.y = face; g.name = 'akagi-sign-board';
    const wood = new THREE.MeshLambertMaterial({ color: 0x3b2a1f }), bx = (w, h, d, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(px, py, pz); g.add(m); return m; };
    const PW = 1.5, PH = 4.2, BW = 1.1, BH = 2.7, B0 = 0.9;   // 柱の間、柱の高さ、板の幅・高さ、板の下端
    for (const sx of [-1, 1]) bx(0.2, PH, 0.2, sx * PW / 2, PH / 2, 0);
    bx(PW + 1.0, 0.22, 0.3, 0, PH + 0.08, 0);   // 上の横木(両端が張り出す)
    bx(PW + 0.2, 0.14, 0.2, 0, PH - 0.45, 0);   // その下の横木
    bx(BW + 0.16, BH + 0.16, 0.12, 0, B0 + BH / 2, 0);   // 板のこげ茶の縁
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 400; const c2 = cv.getContext('2d');
    c2.fillStyle = '#f4f3ee'; c2.fillRect(0, 0, 160, 400); c2.fillStyle = '#1d2a4a';
    const ch = [...(B.text || '')], fs = Math.min(120, 380 / (ch.length + 0.4)); c2.font = `bold ${fs}px serif`; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    ch.forEach((t, i) => c2.fillText(t, 80, (i + 0.7) * 400 / (ch.length + 0.4)));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const tm = new THREE.MeshLambertMaterial({ map: tex });
    for (const sd of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), tm); pl.position.set(0, B0 + BH / 2, sd * 0.065); if (sd < 0) pl.rotation.y = Math.PI; g.add(pl); }   // 両面に同じ文字
    scenery.add(g);
  }
  // ---- 案内看板(signs、伊香保温泉): 木の柱 2 本に白い板、青い屋根 ----
  for (const [sx, sz] of data.signs || []) {
    // 板の両面に「伊香保温泉」。板は道に沿う向き(両方向から来る車に面が見える)。大きさは 1.5 倍
    const r = nearestRoute(sx, sz), q = route[Math.max(0, r.i)], face = Math.atan2(q.x - sx, q.z - sz) + Math.PI / 2, y = H(sx, sz);
    const sg = new THREE.Group(); sg.name = 'akagi-sign'; sg.position.set(sx, y, sz); sg.rotation.y = face; sg.scale.setScalar(1.5);
    const wood = new THREE.MeshLambertMaterial({ color: 0x3a2618 });
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 320; const c2 = cv.getContext('2d');
    c2.fillStyle = '#e9e6dc'; c2.fillRect(0, 0, 128, 320); c2.strokeStyle = '#3a2618'; c2.lineWidth = 6; c2.strokeRect(3, 3, 122, 314);
    c2.fillStyle = '#111'; c2.textAlign = 'center'; c2.font = 'bold 44px serif'; c2.textBaseline = real ? 'middle' : 'alphabetic';
    '伊香保温泉'.split('').forEach((ch, k) => real ? c2.fillText(ch, 64, 162 + (k - 2) * 56) : c2.fillText(ch, 74, 56 + k * 50));   // 実写風は「伊香保温泉」だけをまん中に
    c2.font = 'bold 16px sans-serif'; if (!real) 'Uターン7km先'.split('').forEach((ch, k) => c2.fillText(ch, 24, 84 + k * 18));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const add = (geo, mat, x, yy, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, yy, z); sg.add(m); return m; };
    for (const px of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.14, 3.3, 0.14), wood, px, 1.65, 0);
    add(new THREE.BoxGeometry(0.86, 2.15, 0.22), [wood, wood, wood, wood, new THREE.MeshLambertMaterial({ map: tex }), new THREE.MeshLambertMaterial({ map: tex })], 0, 2.05, 0);
    for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.06, 0.65, 0.06), wood, -0.4 + k * 0.16, 0.45, 0);   // 下の格子
    add(new THREE.BoxGeometry(1.0, 0.06, 0.06), wood, 0, 0.78, 0);
    const roof = add(new THREE.BoxGeometry(1.35, 0.08, 0.6), new THREE.MeshLambertMaterial({ color: 0x2f6f8a }), 0, 3.36, 0); roof.rotation.z = 0;
    scenery.add(sg); sg.updateMatrixWorld(true); colliders.push(sg);
  }
  // ---- 駐車場の車 7 台: 駐車場の中に散らばるように置く(奥にかたまらないように。トイレ・出入口のそばは空ける)。当たり判定あり ----
  {
    let seed = 20261117; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const cars = [];
    for (const P of parkings) {
      let ri = 0; for (let i = 1; i < n; i++) if (Math.abs(routeS[i] - P.rampS) < Math.abs(routeS[ri] - P.rampS)) ri = i;
      // 置ける所: 駐車場の中を 3m おきに見て、ふちから 3m 以上内側・道のそば・出入口の前・トイレの前を除く。
      // 向きは駐車場のいちばん長い辺にそろえる(少しだけばらつかせる)
      let longest = 0, baseAng = 0;
      for (let i = 0, j = P.pts.length - 1; i < P.pts.length; j = i++) { const dx = P.pts[i][0] - P.pts[j][0], dz = P.pts[i][1] - P.pts[j][1], l = Math.hypot(dx, dz); if (l > longest) { longest = l; baseAng = Math.atan2(dx, dz); } }
      const cand = [];
      for (let x = P.x0; x <= P.x1; x += 3) for (let z = P.z0; z <= P.z1; z += 3) {
        const r = roadAt(x, z);
        if (!inPoly(P, x, z) || edgeDist(P, x, z) < 3.2 || (r && r.d < EDGE + 9)) continue;
        if (Math.hypot(x - route[ri].x, z - route[ri].z) < 16) continue;                 // 出入口の前は空ける
        if (toiletPts.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 7)) continue;      // トイレの前は空ける
        cand.push([x, z, baseAng + (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.12]);
      }
      // 散らばるように選ぶ: 1 台目はランダム、そのあとは、もう置いた車からいちばん遠い候補(少しだけ乱数を混ぜる)
      while (cars.length < 7 && cand.length) {
        let bi = 0;
        if (cars.length) { let bd = -1; cand.forEach((c, k) => { const d = Math.min(...cars.map((o) => Math.hypot(o[0] - c[0], o[1] - c[1]))) * (0.75 + 0.5 * rnd()); if (d > bd) { bd = d; bi = k; } }); }
        else bi = Math.floor(rnd() * cand.length);
        const [c] = cand.splice(bi, 1);
        if (cars.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) > 5)) cars.push([...c, P.y]);
      }
    }
    // 車の見た目は main.js が CPU 車の模型で置く(parkedCars)。ここでは当たり判定だけ
    cars.forEach(([x, z, ang, y]) => {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.6, 4.3), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(x, y + 0.8, z); hit.rotation.y = ang; hit.name = 'akagi-parked-car-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit);
      parkedCars.push({ x, z, y, heading: ang, hit });
    });
  }
  // ---- 駐車場と道の間の段差: コンクリート色の壁(出入口のスロープの所は除く)。高い側の上面にふたをして、土手の斜面を隠す。当たり判定あり ----
  {
    const v = [], W0 = EDGE + 0.02, W1 = EDGE + 0.45;
    const quad = (a, b, c, d2) => v.push(...a, ...b, ...c, ...a, ...c, ...d2);
    for (const P of parkings) for (const side of [-1, 1]) for (let i = 0; i + 1 < n; i++) {
      const at = (k, off) => [route[k].x + tangents[k].x * side * off, route[k].z + tangents[k].z * side * off];
      const m0 = at(i, EDGE + 0.8), m1 = at(i + 1, EDGE + 0.8);
      if (!inPoly(P, m0[0], m0[1]) || !inPoly(P, m1[0], m1[1])) continue;
      if (Math.abs(routeS[i] - P.rampS) <= PARK_ENTRANCE_HALF_LENGTH && Math.abs(routeS[i + 1] - P.rampS) <= PARK_ENTRANCE_HALF_LENGTH) continue;   // スロープ
      const ya = route[i].y, yb = route[i + 1].y, py = P.y - 0.03;
      const up = (ya + yb) / 2 < py;                 // 駐車場の方が高い → 壁は道ぎわ。道の方が高い → 壁は駐車場ぎわ
      const off = up ? W0 : W1, a = at(i, off), b = at(i + 1, off);
      quad([a[0], Math.min(ya, py) - 0.05, a[1]], [b[0], Math.min(yb, py) - 0.05, b[1]], [b[0], Math.max(yb, py), b[1]], [a[0], Math.max(ya, py), a[1]]);
      const c0 = at(i, W0), c1 = at(i + 1, W0), e0 = at(i, W1), e1 = at(i + 1, W1);   // 上面のふた
      quad([c0[0], Math.max(ya, py), c0[1]], [c1[0], Math.max(yb, py), c1[1]], [e1[0], Math.max(yb, py), e1[1]], [e0[0], Math.max(ya, py), e0[1]]);
    }
    if (v.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: ROAD_COLOR, side: THREE.DoubleSide })); m.name = 'akagi-parking-step';   // 段差もコースの路面と同じ色 scenery.add(m); colliders.push(m);
    }
  }

  // ---- 駐車場の囲い: 道に面した辺は道のガードレール(スロープの所だけ開く)。それ以外の辺は緑の金網(高さ 1.5m、支柱 2m ごと)。当たり判定あり ----
  {
    const net = [], uvs = [], wall = [], postAt = [], HN = 1.5;
    for (const P of parkings) {
      const y = P.y - 0.03;
      for (let i = 0, j = P.pts.length - 1; i < P.pts.length; j = i++) {
        const a = P.pts[j], b = P.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 2));
        for (let t = 0; t < k; t++) {
          const p0 = [a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k], p1 = [a[0] + (b[0] - a[0]) * (t + 1) / k, a[1] + (b[1] - a[1]) * (t + 1) / k];
          const r0 = roadAt(p0[0], p0[1]), r1 = roadAt(p1[0], p1[1]);
          if ((r0 && r0.d < EDGE + 2.5) || (r1 && r1.d < EDGE + 2.5)) continue;   // 道に面した所はガードレール
          const l = L / k, u0 = t * l / 0.5, u1 = (t + 1) * l / 0.5;
          net.push(p0[0], y, p0[1], p1[0], y, p1[1], p1[0], y + HN, p1[1], p0[0], y, p0[1], p1[0], y + HN, p1[1], p0[0], y + HN, p0[1]);
          uvs.push(u0, 0, u1, 0, u1, HN / 0.5, u0, 0, u1, HN / 0.5, u0, HN / 0.5);
          wall.push(p0[0], y - 0.2, p0[1], p1[0], y - 0.2, p1[1], p1[0], y + 1.3, p1[1], p0[0], y - 0.2, p0[1], p1[0], y + 1.3, p1[1], p0[0], y + 1.3, p0[1]);
          postAt.push([p0[0], y, p0[1]], [p1[0], y, p1[1]]);
        }
      }
    }
    if (net.length) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d');
      cx.strokeStyle = 'rgba(40,120,80,0.95)'; cx.lineWidth = 2.2;
      for (let k = -64; k < 128; k += 16) { cx.beginPath(); cx.moveTo(k, 0); cx.lineTo(k + 64, 64); cx.stroke(); cx.beginPath(); cx.moveTo(k + 64, 0); cx.lineTo(k, 64); cx.stroke(); }
      const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(net, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x0a2416 })); m.name = 'akagi-parking-fence'; scenery.add(m);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'akagi-parking-fence-wall'; scenery.add(wm); colliders.push(wm);
      const postMat = new THREE.MeshLambertMaterial({ color: 0x1f8a5a });
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, HN + 0.05, 0.07), postMat, postAt.length), M4 = new THREE.Matrix4();
      postAt.forEach(([x, y, z], k) => posts.setMatrixAt(k, M4.makeTranslation(x, y + (HN + 0.05) / 2, z)));
      posts.name = 'akagi-parking-fence-posts'; posts.frustumCulled = false; scenery.add(posts);
      // 上と下の横の棒
      const bars = [];
      for (let k = 0; k < net.length; k += 18) for (const [h0, h1] of [[HN - 0.05, HN], [0.03, 0.08]]) {
        const ax = net[k], ay = net[k + 1], az = net[k + 2], bx = net[k + 3], bz = net[k + 5];
        bars.push(ax, ay + h0, az, bx, ay + h0, bz, bx, ay + h1, bz, ax, ay + h0, az, bx, ay + h1, bz, ax, ay + h1, az);
      }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bars, 3)); bg.computeVertexNormals();
      const bm = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ color: 0x1f8a5a, side: THREE.DoubleSide })); bm.name = 'akagi-parking-fence-bars'; scenery.add(bm);
    }
  }

  for (const [tx, tz] of toiletPts) {
    const P = parkings.find((q) => inPoly(q, tx, tz) || edgeDist(q, tx, tz) < 6);
    let ang = 0;   // 向き: 駐車場のいちばん長い辺にそろえる
    if (P) { let L = 0; for (let i = 0, j = P.pts.length - 1; i < P.pts.length; j = i++) { const dx = P.pts[i][0] - P.pts[j][0], dz = P.pts[i][1] - P.pts[j][1], l = Math.hypot(dx, dz); if (l > L) { L = l; ang = Math.atan2(-dz, dx); } } }
    ang += Math.PI / 2;   // 90度回す
    const y = P ? P.y : H(tx, tz);
    const body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 4), new THREE.MeshLambertMaterial({ color: 0x59351f }));
    body.position.set(tx, y + 1.6, tz); body.rotation.y = ang; body.name = 'akagi-toilet'; scenery.add(body);
    // 駐車場の出入口(スロープ)の方を向く壁に、左右 2 つの黒い入口
    if (P) {
      let ri = 0; for (let i = 1; i < n; i++) if (Math.abs(routeS[i] - P.rampS) < Math.abs(routeS[ri] - P.rampS)) ri = i;
      body.updateMatrixWorld();
      const l = body.worldToLocal(new THREE.Vector3(route[ri].x, y + 1.6, route[ri].z));   // スロープの位置(建物から見て)
      const doorMat = new THREE.MeshBasicMaterial({ color: 0x08090a, side: THREE.DoubleSide });
      const onX = Math.abs(l.x) / 3 >= Math.abs(l.z) / 2, half = onX ? 2 : 3;   // 向く壁: x の面(幅 4m)か z の面(幅 6m)
      for (const sd of [-1, 1]) {
        const door = new THREE.Mesh(onX ? new THREE.BoxGeometry(0.035, 2.1, 1.0) : new THREE.BoxGeometry(1.0, 2.1, 0.035), doorMat);
        if (onX) door.position.set(Math.sign(l.x) * 3.025, -1.6 + 1.05, sd * half * 0.55);
        else door.position.set(sd * half * 0.55, -1.6 + 1.05, Math.sign(l.z) * 2.025);
        door.name = 'akagi-toilet-entrance'; body.add(door);
      }
      // 自動販売機: 入口の壁に向かって左の横に、同じ向きで 1 台。白い箱に、商品の窓・取り出し口だけのシンプルな形。
      // 建物の子にするので、当たり判定(colliders の建物)もいっしょに効く
      const fx = onX ? Math.sign(l.x) : 0, fz = onX ? 0 : Math.sign(l.z);   // 入口の壁が向く向き(建物から見て)
      const faceHalf = onX ? 3 : 2, wallHalf = onX ? 2 : 3;               // 入口の壁までの距離 / 壁の幅の半分
      const lx = -fz, lz = fx;                                            // 入口に向かって立った人の左
      const vm = new THREE.Group(); vm.name = 'akagi-vending-machine';
      const white = new THREE.MeshLambertMaterial({ color: 0xf2f3f1 });
      const VW = 1.0, VH = 1.83, VD = 0.75;
      const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); vm.add(m); return m; };
      box(VW, VH, VD, white, 0, VH / 2, 0);                                                               // 本体(白)
      box(0.84, 0.78, 0.02, new THREE.MeshLambertMaterial({ color: 0xdfe8ee }), 0, 1.36, VD / 2 + 0.006);    // 商品の窓
      const goods = [0xd23a2a, 0x2f6fc4, 0xe8b830, 0x3a9a4a, 0xf0f0f0, 0x6a3b22, 0xe86f2a, 0x1c1c1c];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {                                          // 見本の缶・ボトル 3 段
        box(0.07, 0.15, 0.03, new THREE.MeshLambertMaterial({ color: goods[(r * 3 + c * 5) % goods.length] }), -0.35 + c * 0.1, 1.1 + r * 0.25, VD / 2 + 0.025);
        box(0.08, 0.025, 0.03, new THREE.MeshLambertMaterial({ color: 0x222222 }), -0.35 + c * 0.1, 1.0 + r * 0.25, VD / 2 + 0.025);   // 押しボタン
      }
      box(0.6, 0.2, 0.03, new THREE.MeshLambertMaterial({ color: 0x2a2d30 }), -0.08, 0.42, VD / 2 + 0.01);   // 取り出し口
      box(0.12, 0.18, 0.03, new THREE.MeshLambertMaterial({ color: 0x5a5f63 }), 0.36, 0.82, VD / 2 + 0.01);  // 硬貨・お札を入れる所
      vm.position.set(fx * (faceHalf - VD / 2) + lx * (wallHalf + 0.2 + VW / 2), -1.6, fz * (faceHalf - VD / 2) + lz * (wallHalf + 0.2 + VW / 2));
      vm.rotation.y = Math.atan2(fx, fz);
      body.add(vm);
    }
    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -3.3,3.15,-2.3, 0,4.45,-2.3, 0,4.45,2.3, -3.3,3.15,-2.3, 0,4.45,2.3, -3.3,3.15,2.3,
       0,4.45,-2.3, 3.3,3.15,-2.3, 3.3,3.15,2.3, 0,4.45,-2.3, 3.3,3.15,2.3, 0,4.45,2.3,
      -3.3,3.15,-2.3, -3.3,3.15,2.3, 3.3,3.15,-2.3, 3.3,3.15,-2.3, -3.3,3.15,2.3, 3.3,3.15,2.3,
      -3.3,3.15,-2.3, 3.3,3.15,-2.3, 0,4.45,-2.3, -3.3,3.15,2.3, 0,4.45,2.3, 3.3,3.15,2.3
    ], 3));
    roofGeo.computeVertexNormals();
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ color: 0x493024, side: THREE.DoubleSide }));
    roof.position.set(tx, y, tz); roof.rotation.y = ang; roof.name = 'akagi-toilet-roof'; scenery.add(roof);
    body.updateMatrixWorld(); colliders.push(body);

  }

  // 実際に描画される地面メッシュ(地形・道わき・駐車場舗装)へ上からRaycastし、
  // いちばん上の面に支柱の根元を合わせる。H() の補間値だけで決めない。
  const lampGroundMeshes = [ground, ...scenery.children.filter(o =>
    o.isMesh && (o.name === 'akagi-roadside' || o.name === 'akagi-parking')
  )];
  for (const mesh of lampGroundMeshes) mesh.updateMatrixWorld(true);
  const lampRaycaster = new THREE.Raycaster();
  const lampRayOrigin = new THREE.Vector3();
  const lampRayDown = new THREE.Vector3(0, -1, 0);
  // 読み込みを速く: 街灯のまわり(半径 r)の三角形だけを抜き出した小さな形に Raycast する(大きな地面ぜんぶには当てない)
  let lampLocal = null;
  const localGround = (x, z, r) => lampGroundMeshes.map((mesh) => {
    const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index, cnt = idx ? idx.count : pos.count, out = [];
    for (let t = 0; t < cnt; t += 3) {
      const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
      const ax = pos.getX(a), az = pos.getZ(a);
      if (Math.abs(ax - x) > r + 14 || Math.abs(az - z) > r + 14) continue;
      const bx = pos.getX(b), bz = pos.getZ(b), cx = pos.getX(c), cz = pos.getZ(c);
      if (Math.min(ax, bx, cx) > x + r || Math.max(ax, bx, cx) < x - r || Math.min(az, bz, cz) > z + r || Math.max(az, bz, cz) < z - r) continue;
      out.push(ax, pos.getY(a), az, bx, pos.getY(b), bz, cx, pos.getY(c), cz);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true); return m;
  });
  const lampSurfaceY = (x, z) => {
    const terrainY = H(x, z);
    lampRayOrigin.set(x, terrainY + 10000, z);
    lampRaycaster.set(lampRayOrigin, lampRayDown);
    const hit = lampRaycaster.intersectObjects(lampLocal || lampGroundMeshes, false)[0];
    // 地面から 1.5cm 上げ、埋没と地面とのちらつきを防ぐ。
    return (hit ? hit.point.y : terrainY) + 0.015;
  };
  // 円形の光だまり用テクスチャ。中心から外周へ滑らかに透明化する。
  const lampGlowCanvas = document.createElement('canvas');
  lampGlowCanvas.width = lampGlowCanvas.height = 128;
  const lampGlowCtx = lampGlowCanvas.getContext('2d');
  const lampGlowGradient = lampGlowCtx.createRadialGradient(64, 64, 2, 64, 64, 63);
  lampGlowGradient.addColorStop(0, 'rgba(255, 218, 153, 0.30)');
  lampGlowGradient.addColorStop(0.28, 'rgba(255, 211, 139, 0.23)');
  lampGlowGradient.addColorStop(0.62, 'rgba(255, 199, 119, 0.10)');
  lampGlowGradient.addColorStop(0.88, 'rgba(255, 190, 105, 0.025)');
  lampGlowGradient.addColorStop(1, 'rgba(255, 190, 105, 0)');
  lampGlowCtx.fillStyle = lampGlowGradient;
  lampGlowCtx.fillRect(0, 0, 128, 128);
  const lampGlowTexture = new THREE.CanvasTexture(lampGlowCanvas);
  lampGlowTexture.colorSpace = THREE.SRGBColorSpace;

  // 円形パッチの頂点ごとに実際の地表高を取得し、斜面でも地面に沿わせる。
  const makeLampPoolGeometry = (x, z, baseY, radius) => {
    const rings = 5, segments = 32;
    const positions = [0, lampSurfaceY(x, z) - baseY + 0.025, 0];
    const uvs = [0.5, 0.5];
    const indices = [];
    for (let ring = 1; ring <= rings; ring++) {
      const r = radius * ring / rings;
      for (let i = 0; i < segments; i++) {
        const angle = i / segments * Math.PI * 2;
        const dx = Math.cos(angle) * r, dz = Math.sin(angle) * r;
        positions.push(dx, lampSurfaceY(x + dx, z + dz) - baseY + 0.025, dz);
        uvs.push(0.5 + dx / (2 * radius), 0.5 + dz / (2 * radius));
      }
    }
    // 中心から最初のリング。
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      indices.push(0, 1 + next, 1 + i);
    }
    // 各リング間を三角形で接続。
    for (let ring = 1; ring < rings; ring++) {
      const inner = 1 + (ring - 1) * segments;
      const outer = 1 + ring * segments;
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        const a = inner + i, b = inner + next, c = outer + i, d = outer + next;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  };

  const addAkagiLamp = (x, z, name) => {
    lampLocal = localGround(x, z, 15);
    const ly = lampSurfaceY(x, z);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x17191b });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 5.4, 10), poleMat);
    pole.position.set(x, ly + 2.7, z); pole.name = name + '-pole'; scenery.add(pole);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.13, 20), poleMat);
    cap.position.set(x, ly + 5.43, z); cap.name = name + '-head'; scenery.add(cap);
    const diffuserMat = new THREE.MeshBasicMaterial({ color: 0x665b42 });
    const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.13, 20), diffuserMat);
    diffuser.position.set(x, ly + 5.31, z); diffuser.name = name + '-diffuser'; scenery.add(diffuser);

    // 直径27.5mの円形光だまり。四角い板を使わず、地表の凹凸に合わせて変形させる。
    const haloMat = new THREE.MeshBasicMaterial({
      map: lampGlowTexture, color: 0xffd98a, transparent: true, opacity: 0,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(makeLampPoolGeometry(x, z, ly, 13.75), haloMat);
    halo.position.set(x, ly, z);
    halo.name = name + '-pool';
    halo.renderOrder = 3;
    scenery.add(halo);

    const light = new THREE.PointLight(0xffd98a, 5, 27.5, 2);
    light.position.set(x, ly + 5.25, z);
    light.visible = false;
    light.name = name + '-point-light';
    scenery.add(light);
    akagiNightLights.push({ diffuserMat, haloMat, light });
  };
  // 姫百合駐車場内の既存街灯は撤去。
  // D：ユーザー指定座標（X=-265, Z=162）。符号を保持して固定配置。
  if (akagi) addAkagiLamp(-233, 261, 'akagi-lamp-D');

  // ---- 塗った白い柵(fences の折れ線)。高さ 1.1m、支柱 2m おき、横木 2 本。当たり判定あり ----
  if (data.fences?.length) {
    const bar = [], wall = [], postPts = [];
    const quad = (P, A, Bq, y0, y1) => P.push(A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y0, Bq[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y0, A[2], Bq[0], Bq[1] + y1, Bq[2], A[0], A[1] + y1, A[2]);
    for (const line of data.fences) {
      const pts = [];
      for (let k = 0; k + 1 < line.length; k++) { const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / 2)); for (let t = 0; t < m; t++) pts.push([ax + (bx - ax) * t / m, az + (bz - az) * t / m]); }
      pts.push(line[line.length - 1]);
      const P3 = pts.map(([x, z]) => [x, H(x, z), z]);
      for (let k = 0; k + 1 < P3.length; k++) { quad(bar, P3[k], P3[k + 1], 0.96, 1.06); quad(bar, P3[k], P3[k + 1], 0.52, 0.6); quad(wall, P3[k], P3[k + 1], -0.1, 1.2); }
      postPts.push(...P3);
    }
    const white = new THREE.MeshLambertMaterial({ name: 'HarunaFence', color: 0xf2f2ee, emissive: 0x2a2a2a, side: THREE.DoubleSide });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bar, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, white); m.name = 'haruna-fence'; scenery.add(m);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); wm.name = 'haruna-fence-wall'; scenery.add(wm); colliders.push(wm);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), white, postPts.length), M4 = new THREE.Matrix4();
    postPts.forEach(([x, y, z], k) => posts.setMatrixAt(k, M4.makeTranslation(x, y + 0.575, z)));
    posts.name = 'haruna-fence'; posts.computeBoundingSphere(); scenery.add(posts);
  }
  // ---- 石垣の台地(terraces): 道の高さより h(1.5m) 高い平らな台。ふちは石垣。上に建物(瓦屋根・白壁)、道の側に階段 ----
  const RS = (real && data.roadside) || null;   // 榛名山の実写風だけ: 塀・草地・街灯・電柱(js/haruna-roadside.js)
  for (const T of data.terraces || []) {
    const pts = RS?.terrace ?? T.pts, cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cz = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    const r0 = nearestRoute(cx, cz, 60), yRef = route[Math.max(0, r0 ? r0.i : 0)].y, top = yRef + (T.h ?? 1.5);
    // 石垣の模様(灰色の石、目地は暗い)
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c2 = cv.getContext('2d');
    c2.fillStyle = '#4a4a46'; c2.fillRect(0, 0, 128, 128);
    let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let row = 0; row < 4; row++) for (let x = -(row % 2) * 16; x < 128; x += 26 + rnd() * 12) { const g = 120 + rnd() * 50 | 0; c2.fillStyle = `rgb(${g},${g - 4},${g - 10})`; c2.fillRect(x + 2, row * 32 + 2, 22 + rnd() * 10, 28); }
    const stoneTex = new THREE.CanvasTexture(cv); stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.colorSpace = THREE.SRGBColorSpace;
    const stone = new THREE.MeshLambertMaterial({ name: 'HarunaStoneWall', map: stoneTex, side: THREE.DoubleSide });
    const v = [], uv = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[j], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ya = H(a[0], a[1]) - 0.5, yb = H(b[0], b[1]) - 0.5;
      v.push(a[0], ya, a[1], b[0], yb, b[1], b[0], top, b[1], a[0], ya, a[1], b[0], top, b[1], a[0], top, a[1]);
      uv.push(0, (ya - top) / 2, L / 2, (yb - top) / 2, L / 2, 0, 0, (ya - top) / 2, L / 2, 0, 0, 0);
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.computeVertexNormals();
    const wall = new THREE.Mesh(wg, stone); wall.name = 'haruna-terrace-wall'; scenery.add(wall); colliders.push(wall);
    const tv = []; for (const t of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of t) tv.push(pts[k][0], top, pts[k][1]);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3)); tg.computeVertexNormals();
    const tm = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ name: 'HarunaTerraceTop', color: 0x8a8578, side: THREE.DoubleSide })); tm.name = 'haruna-terrace-top'; scenery.add(tm);
    // 階段: 長方形のうち、台の中心から遠い辺が下(地面)、近い辺が上(台の上)
    for (const R4 of T.stairs || []) {
      const mids = [0, 1, 2, 3].map((k) => { const a = R4[k], b = R4[(k + 1) % 4]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; });
      const far = mids.map((m) => Math.hypot(m[0] - cx, m[1] - cz)), lo = T.stairsLowFirst ? 0 : far.indexOf(Math.max(...far)), hi = (lo + 2) % 4;   // stairsLowFirst: 1 辺目(0→1)が下の辺
      const A0 = R4[lo], A1 = R4[(lo + 1) % 4], B0 = R4[(hi + 1) % 4], B1 = R4[hi];   // A0-A1 下の辺、B0-B1 上の辺(A0 と B0 が同じ側)
      const yLo = Math.min(H(mids[lo][0], mids[lo][1]), top - 0.2), N = T.steps || Math.max(3, Math.round((top - yLo) / 0.18)), sv = [];
      const lerp = (P, Q, t) => [P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t];
      const q4 = (a, b, c, d) => sv.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let k = 0; k < N; k++) {
        const t0 = k / N, t1 = (k + 1) / N, y0 = yLo + (top - yLo) * k / N, y1 = yLo + (top - yLo) * (k + 1) / N;
        const p0 = lerp(A0, B0, t0), p1 = lerp(A1, B1, t0), p2 = lerp(A1, B1, t1), p3 = lerp(A0, B0, t1);
        q4([p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]]);   // 蹴上げ
        q4([p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p3[0], y1, p3[1]]);   // 踏み面
        for (const [a, b] of [[p0, p3], [p1, p2]]) q4([a[0], yLo - 0.3, a[1]], [b[0], yLo - 0.3, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]);   // 横
      }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ name: 'HarunaStairs', color: 0x9a968c, side: THREE.DoubleSide })); sm.name = 'haruna-stairs'; scenery.add(sm);
    }
    // 日本風の塀(T.wall): 台のふちに沿って白い壁(高さ 1.6m、厚さ 0.3m)と黒い瓦の小さな三角屋根。階段の所は開ける
    if (T.wall && !RS) {
      const st = (T.stairs || []).map(region), wv = [], rv = [], bv = [], HW = 1.6, TH = 0.15;
      const q4 = (arr, a, b, c, dd) => arr.push(...a, ...b, ...c, ...a, ...c, ...dd);
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[j], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
        const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, k = Math.max(1, Math.round(L / 1));
        for (let t = 0; t < k; t++) {
          const p0 = [a[0] + ux * L * t / k, a[1] + uz * L * t / k], p1 = [a[0] + ux * L * (t + 1) / k, a[1] + uz * L * (t + 1) / k], mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
          if (st.some((P) => inPoly(P, mx, mz) || edgeDist(P, mx, mz) < 0.6)) continue;   // 階段の上り口は開ける
          const y0 = top, y1 = top + HW;
          for (const sd of [-1, 1]) { const o = sd * TH; q4(wv, [p0[0] + nx * o, y0, p0[1] + nz * o], [p1[0] + nx * o, y0, p1[1] + nz * o], [p1[0] + nx * o, y1, p1[1] + nz * o], [p0[0] + nx * o, y1, p0[1] + nz * o]);
            q4(bv, [p0[0] + nx * o * 1.05, y0, p0[1] + nz * o * 1.05], [p1[0] + nx * o * 1.05, y0, p1[1] + nz * o * 1.05], [p1[0] + nx * o * 1.05, y0 + 0.25, p1[1] + nz * o * 1.05], [p0[0] + nx * o * 1.05, y0 + 0.25, p0[1] + nz * o * 1.05]);
            const e = sd * (TH + 0.18); q4(rv, [p0[0] + nx * e, y1 - 0.02, p0[1] + nz * e], [p1[0] + nx * e, y1 - 0.02, p1[1] + nz * e], [p1[0], y1 + 0.28, p1[1]], [p0[0], y1 + 0.28, p0[1]]); }
          q4(wv, [p0[0] - nx * TH, y1, p0[1] - nz * TH], [p1[0] - nx * TH, y1, p1[1] - nz * TH], [p1[0] + nx * TH, y1, p1[1] + nz * TH], [p0[0] + nx * TH, y1, p0[1] + nz * TH]);
        }
      }
      for (const [arr, mat, nm] of [[wv, new THREE.MeshLambertMaterial({ name: 'HarunaWhiteWall', color: 0xf3f1ea, side: THREE.DoubleSide }), 'haruna-wall'], [bv, new THREE.MeshLambertMaterial({ color: 0x3a3a38, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'haruna-wall-base'], [rv, new THREE.MeshLambertMaterial({ name: 'HarunaKawara', color: 0x22262b, side: THREE.DoubleSide }), 'haruna-wall-roof']]) {
        if (!arr.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat); m.name = nm; scenery.add(m); if (nm === 'haruna-wall') colliders.push(m);
      }
    }
    // 建物: 白い壁(高さ 3m)、瓦屋根(切妻、棟は長い向き、軒は 0.6m 出す)
    const rcv = document.createElement('canvas'); rcv.width = 64; rcv.height = 64; const r2 = rcv.getContext('2d');
    r2.fillStyle = '#3c434b'; r2.fillRect(0, 0, 64, 64); r2.fillStyle = '#272c32'; for (let x = 0; x < 64; x += 8) r2.fillRect(x, 0, 2, 64); r2.fillStyle = '#4a525b'; for (let y = 0; y < 64; y += 16) r2.fillRect(0, y, 64, 2);
    const roofTex = new THREE.CanvasTexture(rcv); roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping; roofTex.colorSpace = THREE.SRGBColorSpace;
    const roofMat = new THREE.MeshLambertMaterial({ name: 'HarunaKawara', map: roofTex, side: THREE.DoubleSide });
    const wallMat = new THREE.MeshLambertMaterial({ name: 'HarunaWhiteWall', color: 0xf3f1ea, side: THREE.DoubleSide });
    if (RS) { const TR = region(pts), W = gardenWall({ run: RS.wall, inside: (x, z) => inPoly(TR, x, z), top, roof: roofMat, white: wallMat }); scenery.add(...W.meshes); W.wall.updateMatrixWorld(true); colliders.push(W.wall); }
    for (const B of T.buildings || []) {
      const e01 = Math.hypot(B[1][0] - B[0][0], B[1][1] - B[0][1]), e12 = Math.hypot(B[2][0] - B[1][0], B[2][1] - B[1][1]);
      const Q = e01 >= e12 ? B : [B[1], B[2], B[3], B[0]];   // Q0-Q1 が長い辺(棟の向き)
      const bx = (Q[0][0] + Q[2][0]) / 2, bz = (Q[0][1] + Q[2][1]) / 2, len = Math.max(e01, e12), wid = Math.min(e01, e12);
      const ux = (Q[1][0] - Q[0][0]) / len, uz = (Q[1][1] - Q[0][1]) / len, ang = Math.atan2(-uz, ux);
      const g = new THREE.Group(); g.position.set(bx, top, bz); g.rotation.y = ang;
      const body = new THREE.Mesh(new THREE.BoxGeometry(len, 3, wid), wallMat); body.position.y = 1.5; g.add(body);
      const base = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, 0.35, wid + 0.05), new THREE.MeshLambertMaterial({ color: 0x5a4a3a })); base.position.y = 0.17; g.add(base);
      const OV = 0.6, RISE = Math.min(2.2, wid * 0.32), hw = wid / 2 + OV, hl = len / 2 + OV, rv = [], ru = [];
      for (const sd of [-1, 1]) { rv.push(-hl, 3, sd * hw, hl, 3, sd * hw, hl, 3 + RISE, 0, -hl, 3, sd * hw, hl, 3 + RISE, 0, -hl, 3 + RISE, 0); ru.push(0, 0, len / 1.5, 0, len / 1.5, hw / 1.5, 0, 0, len / 1.5, hw / 1.5, 0, hw / 1.5); }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); rg.computeVertexNormals();
      g.add(new THREE.Mesh(rg, roofMat));
      const gv = []; for (const sx of [-1, 1]) gv.push(sx * len / 2, 3, -wid / 2, sx * len / 2, 3, wid / 2, sx * len / 2, 3 + RISE * (wid / 2) / hw, 0);   // 妻の三角(白壁)
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3)); gg.computeVertexNormals(); g.add(new THREE.Mesh(gg, wallMat));
      // 窓と戸(暗い色の板を壁の少し外に)
      const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f33 });
      for (const sd of [-1, 1]) for (let k = -1; k <= 1; k++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(k === 0 ? 1.2 : 0.9, k === 0 ? 2.1 : 0.9), dark); w.position.set(k * len * 0.3, k === 0 ? 1.05 : 1.8, sd * (wid / 2 + 0.02)); if (sd < 0) w.rotation.y = Math.PI; g.add(w); }
      g.name = 'haruna-building'; scenery.add(g); g.updateMatrixWorld(true); colliders.push(body);
    }
  }
  const roadside = RS ? harunaRoadside({ data: RS, group, ground, scenery, colliders, nearestRoute, route, slabTop: (x, z) => route[Math.max(0, nearestRoute(x, z, 4).i)].y + .03, MEADOW }) : null;
  let treePts = []; const treeFill = [], longGrass = [], undergrowth = [];
  // ---- 森(2D の木)。木陰のある所(akagiGrove。道の木陰の模様と同じ式)は、背の高い木を道のすぐ脇に並べて道にかぶせる。
  //      木陰のない所は、木は道から少し離して、日なたの草むらが見える ----
  {
    let s = 20261114; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const trees = [];
    const terr = (data.terraces || []).map((T) => region(T.pts));
    const noTr = (data.noTrees || []).map(region);   // 塗って決めた「木も草も生やさない所」
    const noTree = (x, z) => inPaint(x, z) || pierR.some((R) => x > R.x0 - 3 && x < R.x1 + 3 && z > R.z0 - 3 && z < R.z1 + 3 && (inPoly(R, x, z) || edgeDist(R, x, z) < 3)) || noTr.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 3.5) || terr.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 3) || lots.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 2) || (data.houses || []).some((Hs) => { const c = Hs.r.reduce((a, q) => [a[0] + q[0] / 4, a[1] + q[1] / 4], [0, 0]); return Math.hypot(c[0] - x, c[1] - z) < 14; }) || (data.bldgs || []).some((B) => B.parts.some((P) => { if (P.poly) { let mx = Infinity, Mx = -Infinity, mz = Infinity, Mz = -Infinity; for (const [px, pz] of P.poly) { mx = Math.min(mx, px); Mx = Math.max(Mx, px); mz = Math.min(mz, pz); Mz = Math.max(Mz, pz); } return x > mx - 3 && x < Mx + 3 && z > mz - 3 && z < Mz + 3; } const dx = x - P.c[0], dz = z - P.c[1], u = dx * Math.cos(P.a) + dz * Math.sin(P.a), v = -dx * Math.sin(P.a) + dz * Math.cos(P.a); return Math.abs(u) < P.L / 2 + 3 && Math.abs(v) < P.W / 2 + 3; })) || inAny(meadows, x, z) || inAny(bushes, x, z) || parkings.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 4) || flats.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 2) || (data.decks || []).some((l) => (Array.isArray(l) ? l : l.pts).some(([dx, dz]) => Math.hypot(dx - x, dz - z) < 8)) || !!onOsmRoad(x, z, 1.2) || (data.sidewalks || []).some((l) => l.some(([sx, sz]) => Math.abs(sx - x) < 6 && Math.abs(sz - z) < 6));   // 草原・草むら・駐車場・アスファルト・砂には木を立てない
    const tooSteep = (x, z) => Math.hypot(H(x + 1.5, z) - H(x - 1.5, z), H(x, z + 1.5) - H(x, z - 1.5)) / 3 > Math.tan(70 * Math.PI / 180);   // 70度より急な斜面には木が生えない
    // 道ぞいの木(3m ごとに両側を見る)
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const p = route[i], nn = tangents[i], g = akagiGrove(p.x, p.z);
      if (rnd() > 0.12 + 0.55 * g) continue;
      const off = g > 0.5 ? RAIL + 1.2 + rnd() * 5 : RAIL + 7 + rnd() * 10;
      const x = p.x + nn.x * side * off + (rnd() - 0.5) * 2, z = p.z + nn.z * side * off + (rnd() - 0.5) * 2;
      const r = roadAt(x, z); if (!r || r.d < RAIL + 1 || T(x, z) - H(x, z) > 0.5 || tooSteep(x, z) || noTree(x, z)) continue;   // 崖(削った面)には立てない
      trees.push([x, groundHeightAt(x, z) - 0.3, z, g > 0.5 ? 15 + rnd() * 7 : 10 + rnd() * 6]);
    }
    // 奥の森(道から 15m〜100m)
    for (let k = 0; k < 30000 && trees.length < 6000; k++) {
      const i = Math.floor(rnd() * n), side = rnd() < 0.5 ? -1 : 1, off = RAIL + 15 + rnd() ** 1.4 * 85, p = route[i], nn = tangents[i];
      const x = p.x + nn.x * side * off + (rnd() - 0.5) * 6, z = p.z + nn.z * side * off + (rnd() - 0.5) * 6;
      const r = roadAt(x, z); if (!r || r.d < RAIL + 10 || tooSteep(x, z) || noTree(x, z)) continue;
      trees.push([x, groundHeightAt(x, z) - 0.3, z, 11 + rnd() * 8]);
    }
    // 塗った木々(woods): 中に 3.5m おきくらいでぎっしり
    for (const P of woods) for (let x = P.x0; x <= P.x1; x += 3.5) for (let z = P.z0; z <= P.z1; z += 3.5) {
      const tx = x + (rnd() - 0.5) * 2.5, tz = z + (rnd() - 0.5) * 2.5, r = roadAt(tx, tz);
      if (!inPoly(P, tx, tz) || !r || r.d < RAIL + 0.8 || flats.some((A) => inPoly(A, tx, tz))) continue;
      trees.push([tx, groundHeightAt(tx, tz) - 0.3, tz, 10 + rnd() * 8]);
    }
    // 一車線の横道の両わき: 背の高い木をぎっしり(道に覆いかぶさる)
    for (const S of sideRoads) for (const [x, z, t] of S.cl) for (const sd of [-1, 1]) for (let o = S.hw + 1.2; o < S.hw + 16; o += 2.6 + rnd() * 1.5) {
      if (t < EDGE + 6 || rnd() < 0.25) continue;
      const tx = x + S.uz * sd * o + (rnd() - 0.5) * 1.5, tz = z - S.ux * sd * o + (rnd() - 0.5) * 1.5, r = roadAt(tx, tz);
      if (!r || r.d < RAIL + 2 || flats.some((A) => inPoly(A, tx, tz))) continue;
      trees.push([tx, groundHeightAt(tx, tz) - 0.3, tz, 15 + rnd() * 8]);
    }
    // 塗って決めた木(trees: [x, z, 高さ])
    for (const [x, z, h] of data.trees || []) { const r = roadAt(x, z); if ((r && r.d < RAIL + 1.5) || noTr.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 3.5)) continue; trees.push([x, groundHeightAt(x, z) - 0.3, z, h]); }
    // 木もれ日の木・奥の森などで、道の上・脇道(塗った所)の上にかかったものは外す
    const noSpot = data.noTreeSpots || [];   // 座標で「木を排除」と決めた所
    const noTreeA = (data.noTreeAreas || []).map(region);   // 座標で「この中の木を消す」と決めた範囲
    for (let k = trees.length - 1; k >= 0; k--) { const [x, , z] = trees[k], r = roadAt(x, z); if (noSpot.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr) || noTreeA.some((P) => inPoly(P, x, z)) || (r && r.d < RAIL + 0.8) || noTr.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 3.5)) trees.splice(k, 1); }
    for (const [x, z, h] of data.treesExact || []) trees.push([x, groundHeightAt(x, z) - 0.3, z, h]);   // 座標で決めた木(その場所にそのまま)
    for (const [x, z, h] of RS?.trees || []) trees.push([x, groundHeightAt(x, z) - 0.1, z, h]);   // 脇道の両わき(利用者の黒い塗り)
    if (data.treeMaxRoad != null) for (let k = trees.length - 1; k >= 0; k--) { const r = roadAt(trees[k][0], trees[k][2]); if (!r || r.d > EDGE + data.treeMaxRoad) trees.splice(k, 1); }   // treeMaxRoad(秋名湖): 本コースの道のふちから treeMaxRoad m より遠い木はなくす(軽く)
    for (const [x, z, h] of data.treeFill || []) { const r = roadAt(x, z); if (r && r.d < RAIL + 0.8) continue; trees.push([x, groundHeightAt(x, z) - 0.3, z, h]); }   // treeFill(秋名湖): 塗った所に植えた木(道から遠くても消さない)
    // shallowDrop(秋名湖): 道わきの細かい地面の外は、粗く描いた地面の高さに立てる(木が浮いたり埋まったりしないように)
    if (data.shallowDrop) for (const t of trees) { const y = Hv(t[0], t[2]); if (y != null) t[1] = y - 0.3; }   // 木も見えている地面の高さに立てる
    for (const m of treeBillboards(trees, 'akagi-trees')) scenery.add(m);
    if (real) {   // 赤城山の実写風: 森のすき間をうめる木(akagi-real.js が使う)。今ある木の位置は変えない。道から 6m〜60m、草地・駐車場・木なしと決めた所は除く
      let q = 20261226; const rn = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296), G = 4, taken = new Map(), key = (x, z) => Math.floor(x / G) * 100003 + Math.floor(z / G);
      const crowded = (x, z, d) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const [u, w] of taken.get(key(x + a * G, z + b * G)) || []) if (Math.hypot(u - x, w - z) < d) return true; return false; };
      const put = (x, z) => { const k = key(x, z); if (!taken.has(k)) taken.set(k, []); taken.get(k).push([x, z]); };
      for (const [x, , z] of trees) put(x, z);
      const grassy = (data.grassAreas || []).map((g) => region(g.pts)), open = data.noTreeSpots || [], openA = (data.noTreeAreas || []).map(region);
      const bare = (x, z, r, d) => !r || r.d < d || tooSteep(x, z) || noTree(x, z) || T(x, z) - H(x, z) > .5 || grassy.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < 1.5) || meadowCol(x, z) || inAny(bushes, x, z) || inAny(parkings, x, z) || inAny(flats, x, z) || open.some(([a, b, c]) => Math.hypot(a - x, b - z) < c) || openA.some((P) => inPoly(P, x, z));
      const near = (i, side, lo, hi) => { const p = route[i], nn = tangents[i], off = RAIL + lo + rn() * (hi - lo); return [p.x + nn.x * side * off + (rn() - .5) * 3, p.z + nn.z * side * off + (rn() - .5) * 3]; };
      // [5]: 葉の幅の上限 m。葉の下端が道の上 5m より低い木は、葉が道の上へはみ出さない幅にする(視界をふさがない)
      const spread = (y, h, r) => (r && y + h * .27 < r.y + 5 ? Math.max(3.5, (r.d - EDGE + .3) * 2) : 0);
      for (const t of trees) { const r = roadAt(t[0], t[2]); t[4] = (r?.d ?? 99) - RAIL; t[5] = spread(t[1], t[3], r); }   // [4]: 道からの距離(森の奥ほど暗くする)
      for (let i = 0; i < n; i++) for (const side of [-1, 1]) for (let k = 0; k < 10; k++) {
        const [x, z] = near(i, side, 6, 34), low = rn() < .42; if (crowded(x, z, low ? 3.2 : 4.8)) continue;
        const r = roadAt(x, z); if (bare(x, z, r, RAIL + 5.5)) continue;
        put(x, z); treeFill.push([x, groundHeightAt(x, z) - .3, z, low ? 6 + rn() * 4 : 11 + rn() * 7, r.d - RAIL]); { const t = treeFill[treeFill.length - 1]; t[5] = spread(t[1], t[3], r); }
      }
    }
    // screenTrees: 座標で塗って決めた目隠しの木 [x, z, 高さ, 葉の幅の上限]。道から遠くても残す([4] = 4: 明るさは道ぎわの木に近く)
    if (real) for (const [x, z, h, wide] of data.screenTrees || []) treeFill.push([x, groundHeightAt(x, z) - .3, z, h, 4, wide]);
    // groveTrees: 座標で塗って決めた林 [x, z, 高さ](tools/akagi/plant_grove.py)。道から遠くても残す。[6]: 林の中の暗さ
    if (real) for (const [x, z, h] of data.groveTrees || []) treeFill.push([x, groundHeightAt(x, z) - .3, z, h, 20, 0, .5]);
    if (real) {   // 低木とササ [x, y, z, 高さ, 幅, 種類(0 リョウブ・1 ツツジ・2 ササ), 道のふちからの距離, 地面の傾き x, z]: 道わきと林の境目に密に置いて、幹の根元を隠す(利用者の指示)。近くに木のある所だけ。草地・駐車場・崖・木なしと決めた所は除く
      let q = 71226; const rn = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296), C = 6, near = new Set(), put = new Map(), key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
      for (const t of [...trees, ...treeFill]) if ((t[4] ?? 0) < 14) near.add(key(t[0], t[2]));
      const grassy = (data.grassAreas || []).map((g) => region(g.pts)), open = data.noTreeSpots || [], openA = (data.noTreeAreas || []).map(region), spots = [];
      for (const t of [...trees, ...treeFill]) if ((t[4] ?? 0) < 11) for (let k = 0; k < 2; k++) spots.push([t[0] + (rn() - .5) * 2.6, t[2] + (rn() - .5) * 2.6]);   // 幹の根元
      for (let i = 0; i < n; i++) for (const side of [-1, 1]) for (let k = 0; k < 2; k++) { const p = route[i], nn = tangents[i], off = RAIL + 1.5 + rn() * rn() * 6; spots.push([p.x + nn.x * side * off + (rn() - .5) * 2.4, p.z + nn.z * side * off + (rn() - .5) * 2.4]); }
      for (const [x, z] of spots) {
        const a = rn(), b = rn(), c = rn(), g = key(x, z);
        if (!near.has(g) || (put.get(g) || []).some(([u, w]) => Math.hypot(u - x, w - z) < 1.15)) continue;
        const r = roadAt(x, z); if (!r || r.d < RAIL + 1.3 || noTree(x, z) || meadowCol(x, z) || inAny(bushes, x, z) || inAny(parkings, x, z) || inAny(flats, x, z) || onOsmRoad(x, z, 1.5, true) || T(x, z) - H(x, z) > .35 || tooSteep(x, z) || grassy.some((P) => inPoly(P, x, z) || edgeDist(P, x, z) < .8) || open.some(([u, w, s]) => Math.hypot(u - x, w - z) < s) || openA.some((P) => inPoly(P, x, z)) || parkings.some((P) => edgeDist(P, x, z) < 1.5)) continue;
        const y0 = groundHeightAt(x, z), gx = (groundHeightAt(x + 1.2, z) - groundHeightAt(x - 1.2, z)) / 2.4, gz = (groundHeightAt(x, z + 1.2) - groundHeightAt(x, z - 1.2)) / 2.4; if (Math.hypot(gx, gz) > .75) continue;   // 急な崖には置かない
        if (!put.has(g)) put.set(g, []); put.get(g).push([x, z]);
        const patch = Math.sin(x * .061 + 1.3) + Math.sin(z * .057 + x * .023) + (a - .5) * 1.5, kind = patch > -.35 ? 2 : b < .45 ? 0 : 1, h = kind === 2 ? .75 + c * .60 : kind ? .90 + c * .65 : 1.5 + c * .95;   // ササは群れて生える
        undergrowth.push([x, y0 - .10, z, h, h * (kind === 2 ? 2.6 : kind ? 1.9 : 1.45), kind, r.d - RAIL, gx, gz]);
      }
    }
    const LONG_GRASS = false;   // 長い草は今は使わない(利用者: たぶん没)。true で出る
    if (real && LONG_GRASS) {   // 赤城山の実写風: 森の足元の長い草 [x, y, z, 高さ, 道のふちからの距離]。道のふちから 1.5m より奥だけ
      let q = 151226; const rn = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296), grassy = (data.grassAreas || []).map((g) => region(g.pts));
      for (let i = 0; i < n; i++) for (const side of [-1, 1]) for (let k = 0; k < 16; k++) {
        const p = route[i], nn = tangents[i], off = EDGE + (k < 8 ? 2 + rn() * 7 : 9 + rn() * 21), a = (rn() - .5) * 3, x = p.x + nn.x * side * off - nn.z * a, z = p.z + nn.z * side * off + nn.x * a, r = roadAt(x, z);
        if (!r || r.d < EDGE + 1.5 || tooSteep(x, z) || noTree(x, z) || T(x, z) - H(x, z) > .5 || inAny(grassy, x, z) || inAny(parkings, x, z) || inAny(flats, x, z) || onOsmRoad(x, z, 1, true)) continue;
        const d = r.d - EDGE; longGrass.push([x, groundHeightAt(x, z) - .05, z, d < 9 ? .45 + rn() * .45 + d * .08 : 1.1 + rn() * .9, d]);
      }
    }
    treePts = trees;   // 駐車の車が木の茂る所にあるかを見る(秋名湖)
  }

  // 道(路肩まで)の外: 草地・森(走ると砂煙、速さが落ちる)
  // 木陰の模様をかける強さ(頂点ごと)。草原・草むら・駐車場は木がないので 0
  const canopyL = (data.canopyLines || []).map((P) => { const xs = P.map((q) => q[0]), zs = P.map((q) => q[1]); return { pts: P, x0: Math.min(...xs) - 10, x1: Math.max(...xs) + 10, z0: Math.min(...zs) - 10, z1: Math.max(...zs) + 10 }; });
  const shadeMeshes = [ground]; group.traverse((o) => { if (o.isMesh) shadeMeshes.push(o); }); scenery.traverse((o) => { if (o.name === 'akagi-roadside') shadeMeshes.push(o); });
  for (const mesh of shadeMeshes) {
    const pos = mesh.geometry.getAttribute('position'), mask = new Float32Array(pos.count);
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), z = pos.getZ(k); mask[k] = meadowCol(x, z) || inAny(bushes, x, z) || inAny(parkings, x, z) || inAny(flats, x, z) || lots.some((L) => (L.plane || L.line || L.road) && inPoly(L, x, z)) ? 0 : 1; }
    if (data.noCanopy) {   // noCanopy(秋名湖): 道の木陰の模様は、線を引いた道(canopyLines)の上だけ
      mask.fill(0);
      for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), z = pos.getZ(k); let d = 1e9;
        for (const L of canopyL) { if (x < L.x0 || x > L.x1 || z < L.z0 || z > L.z1) continue;
          for (let i = 0; i + 1 < L.pts.length; i++) { const [ax, az] = L.pts[i], [bx, bz] = L.pts[i + 1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); } }
        mask[k] = 1 - THREE.MathUtils.smoothstep(d, 4, 9); }
    }
    if (mesh === ground && !data.noCanopy) for (let k = 0; k < pos.count; k++) mask[k] *= 1 - THREE.MathUtils.smoothstep(dRoad[k], 40, 70);   // 木陰の模様は道の近く(40m まで、70m で消える)だけ。遠くの山に波のしま模様を出さない(利用者の指示)
    mesh.geometry.setAttribute('canopyMask', new THREE.BufferAttribute(mask, 1));
  }
  const softGroundAt = (x, z) => { if (verge && onWalk(x, z)) return false;   /* 歩道の上と、歩道と車道の間には草を生やさない(利用者の指示) */ const gp = paintedAt(x, z); if (gp === 'asphalt' || gp === 'dirt' || oldAsphAt(x, z)) return false; if (inPaint(x, z) || parkings.some((P) => inPoly(P, x, z)) || aprons.some((P) => inPoly(P, x, z)) || sideRoads.some((P) => inPoly(P, x, z))) return false; const r = roadAt(x, z); return !r || r.d > R + SHOULDER + 0.3; };   // 駐車場は舗装
  // 砂煙の出る所: 草地と、砂・土の所(舗装は出ない)
  const dustAt = (x, z) => { const gp = paintedAt(x, z); if (gp === 'asphalt' || oldAsphAt(x, z)) return false; const r = roadAt(x, z); if (r && r.d <= R + SHOULDER + 0.3) return false; return !!gp || inAny(sands, x, z) || softGroundAt(x, z); };
  const start = data.start ?? 0, goal = data.goal ?? n - 1;
  // 姫百合駐車場側の発進位置: ゴール地点に最も近い駐車場の道路側の縁から、場内へ約3m入った位置。
  const parkingStart = (() => {
    if (!parkings.length) return null;
    const target = route[goal];
    let best = null;
    for (const P of parkings) {
      for (let j = 0; j < P.pts.length; j++) {
        const a = P.pts[j], b = P.pts[(j + 1) % P.pts.length];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const t = THREE.MathUtils.clamp(((target.x - a[0]) * dx + (target.z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(x - target.x, z - target.z);
        if (!best || d < best.d) best = { P, x, z, d };
      }
    }
    if (!best) return null;
    const cx = best.P.pts.reduce((v, q) => v + q[0], 0) / best.P.pts.length;
    const cz = best.P.pts.reduce((v, q) => v + q[1], 0) / best.P.pts.length;
    const dx = cx - best.x, dz = cz - best.z, len = Math.hypot(dx, dz) || 1;
    let x = best.x, z = best.z;
    for (const step of [0.5, 0.8, 1.2, 1.8, 2.5]) {
      const tx = best.x + dx / len * step, tz = best.z + dz / len * step;
      if (inPoly(best.P, tx, tz)) { x = tx; z = tz; break; }
    }
    return { x, y: best.P.y, z };
  })();
  // 地面の材質に「塗った形の中はその色」を足す(フラグメントごとに多角形の内外を判定)。木陰の模様より後に塗る(gunma-atmosphere はこの onBeforeCompile を先に呼ぶ)
  if (paints.length) {
    const flat = [], ends = [], cols = [];
    for (const A of paints) { for (const [x, z] of A.pts) flat.push(new THREE.Vector2(x, z)); ends.push(flat.length); cols.push(new THREE.Color(A.color)); }
    const NP = flat.length, NA = paints.length;
    const box = new THREE.Vector4(Math.min(...paints.map((A) => A.x0)), Math.min(...paints.map((A) => A.z0)), Math.max(...paints.map((A) => A.x1)), Math.max(...paints.map((A) => A.z1)));
    const paintMat = (m) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.paintP = { value: flat }; sh.uniforms.paintEnd = { value: ends.map(Number) }; sh.uniforms.paintCol = { value: cols }; sh.uniforms.paintBox = { value: box };
        sh.vertexShader = 'varying vec3 paintW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\npaintW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = `uniform vec2 paintP[${NP}];\nuniform float paintEnd[${NA}];\nuniform vec3 paintCol[${NA}];\nuniform vec4 paintBox;\nvarying vec3 paintW;\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          if (paintW.x >= paintBox.x && paintW.x <= paintBox.z && paintW.z >= paintBox.y && paintW.z <= paintBox.w) {
            int s0 = 0;
            for (int a = 0; a < ${NA}; a++) {
              int e0 = int(paintEnd[a]); bool c = false;
              for (int i = 0; i < ${NP}; i++) { int ii = s0 + i; if (ii >= e0) break; int jj = ii == s0 ? e0 - 1 : ii - 1; vec2 pi = paintP[ii], pj = paintP[jj];
                if (((pi.y > paintW.z) != (pj.y > paintW.z)) && (paintW.x < (pj.x - pi.x) * (paintW.z - pi.y) / (pj.y - pi.y) + pi.x)) c = !c; }
              if (c) { diffuseColor.rgb = paintCol[a]; break; }
              s0 = e0;
            }
          }`);
      };
      m.customProgramCacheKey = () => 'akagi-paint-' + NP + '-' + NA;
      m.needsUpdate = true;
    };
    paintMat(ground.material);
    scenery.traverse((o) => { if (o.isMesh && o.name === 'akagi-roadside') paintMat(o.material); });
  }
  // 地面に色を塗る(groundPaint: 秋名湖の脇道・駐車場・舗装・砂地)。絵(PNG)の R=アスファルト G=林道 B=山道 A=砂地 の割合で、地面の色を変える。
  // 板を重ねないので、地面の高さはそのまま(浮き・段差・途切れが出ない)
  let paintU = null;   // 塗った舗装の絵(道のふちのぼかしで、舗装へつながる所を見分けるのに使う)
  if (data.groundPaint) {
    const GP = data.groundPaint, C = GP.colors, col = (h) => new THREE.Color(h);
    const tex = new THREE.TextureLoader().load(GP.src + '?v=' + (GP.ver || 1), (t) => {
      // 走るときの路面(アスファルトは草地より走りやすい)用に、画素を読めるようにしておく
      try { const cv = document.createElement('canvas'); cv.width = t.image.width; cv.height = t.image.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(t.image, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data;
        paintedAt = (x, z) => { const i = Math.round((x - GP.x0) / GP.res), j = Math.round((z - GP.z0) / GP.res); if (i < 0 || j < 0 || i >= cv.width || j >= cv.height) return null; const k = (j * cv.width + i) * 4; return px[k] > 127 ? 'asphalt' : px[k + 1] > 127 ? 'dirt' : px[k + 2] > 127 ? 'trail' : px[k + 3] > 127 ? 'sand' : null; }; } catch (e) { /* 読めなくても色は塗れる */ }
    });
    tex.flipY = false; tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = false; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
    const U = { gpTex: { value: tex }, gpBox: { value: new THREE.Vector4(GP.x0, GP.z0, GP.nx * GP.res, GP.nz * GP.res) },
      gpA: { value: col(C.asphalt) }, gpD: { value: col(C.dirt) }, gpT: { value: col(C.trail) }, gpS: { value: col(C.sand) } };
    // 目印の色(mark: 地図データの建物の敷地をピンクに塗る。同じ範囲・細かさの白黒の絵)
    if (GP.mark) { const mt = new THREE.TextureLoader().load(GP.mark.src + '?v=' + (GP.ver || 1)); mt.flipY = false; mt.colorSpace = THREE.NoColorSpace; mt.magFilter = THREE.LinearFilter; mt.minFilter = THREE.LinearMipmapLinearFilter; mt.anisotropy = 8;
      U.gpMTex = { value: mt }; U.gpM = { value: col(GP.mark.color) }; U.gpO = { value: col(GP.mark.old ?? 0x66676a) };
      // 走るときの路面: 目印の絵の G(古いアスファルト)もアスファルトとして読む
      new THREE.TextureLoader().load(GP.mark.src + '?v=' + (GP.ver || 1) + '&cpu', (t2) => { try { const cv = document.createElement('canvas'); cv.width = t2.image.width; cv.height = t2.image.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(t2.image, 0, 0); const px2 = cx.getImageData(0, 0, cv.width, cv.height).data; oldAsphAt = (x, z) => { const i = Math.round((x - GP.x0) / GP.res), j = Math.round((z - GP.z0) / GP.res); return i >= 0 && j >= 0 && i < cv.width && j < cv.height && px2[(j * cv.width + i) * 4 + 1] > 127; }; } catch (e) { /* 読めなくても色は塗れる */ } }); }
    paintU = U;
    const gpDone = new WeakSet();   // 同じ材質を共有する形が多いので、1 つの材質には 1 回だけ足す(何度も重ねると、うすい塗りが濃くなって白っぽいまだらになる)
    const gpMat = (m) => {
      if (gpDone.has(m)) return; gpDone.add(m);
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        prev?.call(m, sh, r);
        Object.assign(sh.uniforms, U);
        sh.vertexShader = 'varying vec3 gpW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\ngpW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        // 地面は裏から見ても上向きの面として明るさを決める(遠くから低く見たとき、道わきの地面の裏が黒い線に見えて道が浮いて見えないように)
        if (data.roadBlend) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); if (dot(normal, upV) < 0.0) normal = -normal; }');
        // 舗装と土の道: 下の粗い地面のカクカクした面が明るさに出ないように、面の向きを上へ寄せる(榛名湖)
        if (GP.mark) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `{ vec2 uv = (gpW.xz - gpBox.xy) / gpBox.zw; vec4 pv = texture2D(gpTex, uv); float hard = max(pv.r, texture2D(gpMTex, uv).g), soft = max(pv.g, pv.b);
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), max(.93 * smoothstep(.35, .65, hard), .93 * smoothstep(.35, .65, soft)))); }\n#include <normal_fragment_maps>`);
        sh.fragmentShader = 'uniform sampler2D gpTex;\nuniform vec4 gpBox;\nuniform vec3 gpA, gpD, gpT, gpS;\nvarying vec3 gpW;\n' + (GP.mark ? 'uniform sampler2D gpMTex;\nuniform vec3 gpM, gpO;\n' : '') + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 uv = (gpW.xz - gpBox.xy) / gpBox.zw;
            if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 p = texture2D(gpTex, uv);
              float gpFar = clamp(length(fwidth(uv * gpBox.zw)) / 1.2, 0.0, 1.0), gpLo = mix(0.35, 0.08, gpFar), gpHi = mix(0.65, 0.5, gpFar);   // 遠く(1 画素が大きい所)は、細い道が消えたり出たりしないように、うすい所も塗る
              diffuseColor.rgb = mix(diffuseColor.rgb, gpS, smoothstep(gpLo, gpHi, p.a));
              diffuseColor.rgb = mix(diffuseColor.rgb, gpT, smoothstep(gpLo, gpHi, p.b));
              diffuseColor.rgb = mix(diffuseColor.rgb, gpD, smoothstep(gpLo, gpHi, p.g));
              diffuseColor.rgb = mix(diffuseColor.rgb, gpA, smoothstep(gpLo, gpHi, p.r));${GP.mark ? '\n              { vec4 q = texture2D(gpMTex, uv); diffuseColor.rgb = mix(diffuseColor.rgb, gpO, smoothstep(gpLo, gpHi, q.g)); diffuseColor.rgb = mix(diffuseColor.rgb, gpM, smoothstep(gpLo, gpHi, q.r)); }' : ''} } }`);
      };
      const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (key ? key() : '') + '-gp'; m.needsUpdate = true;
    };
    gpMat(ground.material);
    scenery.traverse((o) => { if (o.isMesh && o.name === 'akagi-roadside') gpMat(o.material); });
  }
  // nightFar(榛名湖): 夜は、遠くの地面だけ暗いグレーへ寄せる(山影がかすかに見える)。湖・木・建物など、ほかの物の明るさは変えない
  if (data.nightFar) {
    const m = ground.material, prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev?.(sh, r);
      sh.uniforms.nfAmt = nfAmtU; sh.uniforms.nfCol = nfColU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNfD;').replace('#include <project_vertex>', '#include <project_vertex>\nvNfD = length(mvPosition.xyz);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNfD;\nuniform float nfAmt;\nuniform vec3 nfCol;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, nfCol, nfAmt * smoothstep(250.0, 2600.0, vNfD));');
    };
    const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (key ? key() : '') + '-nf'; m.needsUpdate = true;
  }
  // 駐車した車: 見えている地面(粗い升目・道わきの地面・舗装)の高さを 4 つのタイヤの所で測り、高さと傾きを合わせる(地面にめり込まないように)
  // parkCarsExact(秋名湖): 座標で決めた駐車の車 [x, z, 向き]。道にはみ出しているものもある(利用者の指示)
  for (let [x, z, ang, sx, sz] of data.parkCarsExact || []) {
    // 木の茂る所(まわり 6m に木が 2 本以上)の車は、道に半分はみ出す(sx, sz: 車のまん中を道のふちに置いた位置。利用者の指示)
    if (sx != null && treePts.filter((t) => Math.abs(t[0] - x) < 6 && Math.abs(t[2] - z) < 6 && Math.hypot(t[0] - x, t[2] - z) < 6).length >= 2) { x = sx; z = sz; }
    const y = Hv(x, z), hit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.6, 4.3), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, y + 0.8, z); hit.rotation.y = ang; hit.name = 'akagi-parked-car-hit'; scenery.add(hit); hit.updateMatrixWorld(); colliders.push(hit);
    parkedCars.push({ x, z, y, heading: ang, hit });
  }
  // 高さと傾きを書きこんである車(parkedFixed: [x, z, y, pitch, roll]、test/fix_parked_cars.mjs で作る)はそのまま使い、起動のたびに測らない
  const fixedKey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10), fixed = new Map((data.parkedFixed || []).map((f) => [fixedKey(f[0], f[1]), f]));
  const hitsFixed = []; scenery.traverse((o) => { if (o.name === 'akagi-parked-car-hit') hitsFixed.push(o); });
  parkedCars.forEach((p, k) => { const f = fixed.get(fixedKey(p.x, p.z)); if (!f) return; p.y = f[2]; p.pitch = f[3]; p.roll = f[4]; p.fixed = true; const hb = hitsFixed[k]; if (hb) { hb.position.y = p.y + 0.8; hb.updateMatrixWorld(); } });
  if (parkedCars.some((p) => !p.fixed)) {
    const surf = []; ground.updateMatrixWorld(true); group.updateMatrixWorld(true); scenery.updateMatrixWorld(true);
    const skip = /tree|car|rail|house|sign|toilet|vend|lamp|net|fence|hit|post|cliff|bush|tuft|light/i;
    for (const root of [ground, group, scenery]) root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible !== false && o.material?.visible !== false && !skip.test(o.name || '') && !skip.test(o.parent?.name || '')) surf.push(o); });
    // 速さのため、車のまわり(4m)にかかる三角形だけを 1 回で集め、その中で真下の面の高さを探す(地図全体へ光線を飛ばさない)
    const C = 8, ck = (gx, gz) => (gx + 50000) * 100000 + gz + 50000, cell = (x, z) => ck(Math.floor(x / C), Math.floor(z / C)), near = new Set();   // 升目の番号は数(文字列にしない: 速さのため)
    for (const p of parkedCars) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) near.add(cell(p.x + dx * C, p.z + dz * C));
    const tris = new Map(), v = new THREE.Vector3(), A = [0, 0, 0], B = [0, 0, 0], Cc = [0, 0, 0];
    for (const m of surf) {
      const pos = m.geometry.getAttribute('position'); if (!pos) continue; const idx = m.geometry.index, n = idx ? idx.count : pos.count, ident = m.matrixWorld.equals(new THREE.Matrix4());
      const get = (k, o) => { const i = idx ? idx.getX(k) : k; if (ident) { o[0] = pos.getX(i); o[1] = pos.getY(i); o[2] = pos.getZ(i); } else { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); o[0] = v.x; o[1] = v.y; o[2] = v.z; } };
      for (let k = 0; k + 2 < n; k += 3) {
        get(k, A); get(k + 1, B); get(k + 2, Cc);
        const gx0 = Math.floor(Math.min(A[0], B[0], Cc[0]) / C), gx1 = Math.floor(Math.max(A[0], B[0], Cc[0]) / C), gz0 = Math.floor(Math.min(A[2], B[2], Cc[2]) / C), gz1 = Math.floor(Math.max(A[2], B[2], Cc[2]) / C);
        if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 400) continue;   // 地図全体の大きな板(遠景)は見ない
        let t = null;
        for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) { const kk = ck(gx, gz); if (!near.has(kk)) continue; t ||= [A[0], A[1], A[2], B[0], B[1], B[2], Cc[0], Cc[1], Cc[2]]; if (!tris.has(kk)) tris.set(kk, []); tris.get(kk).push(t); }
      }
    }
    const topAt = (x, z) => {   // 真下(H より 1.5m 上から 6m 下まで)でいちばん高い面
      const y0 = H(x, z), hi = y0 + 1.5, lo = hi - 6; let best = -Infinity;
      for (const t of tris.get(cell(x, z)) || []) {
        const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (Math.abs(d) < 1e-9) continue;
        const a = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, b = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, c = 1 - a - b;
        if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
        const y = a * t[1] + b * t[4] + c * t[7]; if (y <= hi && y >= lo && y > best) best = y;
      }
      return best > -Infinity ? best : y0;
    };
    const hits = []; scenery.traverse((o) => { if (o.name === 'akagi-parked-car-hit') hits.push(o); });
    parkedCars.forEach((p, k) => {
      if (p.fixed) return;
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading), sx = Math.cos(p.heading), sz = -Math.sin(p.heading), HL = 1.4, HW = 0.75;
      const at = (a, b) => topAt(p.x + fx * a + sx * b, p.z + fz * a + sz * b);
      const fl = at(HL, -HW), fr = at(HL, HW), rl = at(-HL, -HW), rr = at(-HL, HW);
      p.pitch = -Math.atan2((fl + fr) / 2 - (rl + rr) / 2, 2 * HL); p.roll = Math.atan2((fr + rr) / 2 - (fl + rl) / 2, 2 * HW);
      p.y = Math.max((fl + fr + rl + rr) / 4, topAt(p.x, p.z)) + 0.02;
      const hb = hits[k]; if (hb) { hb.position.y = p.y + 0.8; hb.updateMatrixWorld(); }
    });
  }
  // 遠景の山のモヤの明るさ(空の明るさに合わせる: 1 = 昼、0 = 夜の濃いグレー)。曲で空を暗くしたときも山が光らないように
  let farNight = false, farShade = 1;
  const NF = data.nightFar || [0.045, 0.05, 0.058];   // 夜の遠い山の色(nightFar: 榛名湖は暗いグレーで山影がかすかに見える)
  const applyFar = () => { nfAmtU.value = farNight ? 1 : 0; const k = farNight ? 0 : farShade; farHazeU.value.setRGB(NF[0] + (0.49 - NF[0]) * k, NF[1] + (0.56 - NF[1]) * k, NF[2] + (0.62 - NF[2]) * k); };
  const setFarShade = (k) => { farShade = k; applyFar(); };
  const setNight = (on) => {
 farNight = on; applyFar(); for (const [d, nn] of nightSwap) { d.visible = !on; nn.visible = on; } for (const o of nightHide) o.visible = !on; for (const { diffuserMat, haloMat, light } of akagiNightLights) { diffuserMat.color.setHex(on ? 0xffe7a6 : 0x665b42); haloMat.opacity = on ? 1 : 0; light.visible = on; } };
  setNight(false);
  let meadowFrom = null; const hills = RS?.clear ? meadows.slice(0, -1) : meadows;   // ふもとの先に足した草地(levelEnd)は数えない(折り返しの位置がずれる)
  for (let i = 0; i < n && meadowFrom == null; i++) if (inAny(hills, route[i].x, route[i].z)) meadowFrom = i;   // 道が草原に入る最初の点(山の上の側)
  const parkingEnd = Math.max(-1, ...parkings.map((P) => P.touchEnd ?? -1));   // 駐車場が道に接する最後の点(ふもと側)
  // くだりの暗転を始める所(fadeAt の近くの道の点。榛名山: 駐車場B)
  const fadeIndex = data.fadeAt ? nearestRoute(data.fadeAt[0], data.fadeAt[1], 4).i : null;
  const loopTopIndex = data.loopTopAt ? nearestRoute(data.loopTopAt[0], data.loopTopAt[1], 4).i : null;   // くだりで端まで来たら、ここへ戻る
  // 駐車の車は 30 台まで(利用者の指示: 榛名山 38 → 30)。間引いた車は当たり判定も外す。全体から均等に間引く
  const parkedMax = data.parkedMax ?? 30;   // 秋名湖は線で 1 台ずつ決めたので間引かない
  if (parkedCars.length > parkedMax) {
    const N = parkedCars.length, keep = new Set(Array.from({ length: parkedMax }, (_, k) => Math.floor(k * N / parkedMax)));
    const drop = parkedCars.filter((_, k) => !keep.has(k));
    for (const c of drop) { if (c.hit) { scenery.remove(c.hit); const ci = colliders.indexOf(c.hit); if (ci >= 0) colliders.splice(ci, 1); } }
    const kept = parkedCars.filter((_, k) => keep.has(k)); parkedCars.length = 0; parkedCars.push(...kept);
  }
  lake?.roundCrests(groundGeo,G);
  const lakeFeatures = lake ? {piers:data.piers, buildings:data.bldgs, region, inPoly, edgeDist, minX, maxX, minZ, maxZ} : null;
  return { isAkagi: akagi, roadside, bankGrass: data.bankGrass || [], dustAt, onDeck, paintU, source: data, treesExact: [...(data.treesExact || []), ...(RS?.trees || [])], treeFill, undergrowth, baseHeight: data.base, longGrass, treesOn: scenery.children.filter((o) => o.name === 'akagi-trees'), ridge: data.ridgeKeep, routeS, roadHalf: R, dRoad, groundCols: cols + 1, lakeFeatures, closed, lakes, treePts, swanNightHide, moon, updateTufts, setFarShade, osmRoads: osmRoads.map((r) => ({ pts: r.pts, kind: r.kind })), fadeIndex, loopTopIndex, parkedCars, bottomStraight, parkingEnd, meadowFrom, setNight, colliders, softGroundAt, group, ground, scenery, route, tangents, ext, extTangents, extIndices, seam, climb: route[0].y - route[n - 1].y, start, goal, parkingStart,
    mistColor: new THREE.Color(0xaebdb4), mistTime: { value: 0 }, groundHeightAt, groundNormalAt, terrainHeightAt, ringPosition,
    gridBounds: { minX, maxX, minZ, maxZ } };
}
