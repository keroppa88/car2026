// TOKYO: 自車(カメラ)から見えない物を描かない。
// 1) まわりへ 900 本の視線を伸ばし、手前のビルに隠れる所を調べる(ビルの高さも見るので、奥の高いビルの上の方が見える時は残す)
// 2) 残った中でも、ビルの裏側の壁・見上げている時の屋上は描かない
// 形は変えず、描く三角形の番号の表(index)だけを作り直す。影は、隠れたビルの影も落ちるように、もとの形のまま描く。
import * as T from '../lib/three.module.js';
const R = 3, C = 18, BIG = 26;   // さえぎる物の升 m / 並べておく升 m / 大きい三角形とみなす大きさ m
const FACING = /^(tokyo-(bldg|tower)|plateau-(landmarks|detail))$/;

export function seeTokyo(items, data, under = []) {
  const [X0, Z0, X1, Z1] = [data.bounds[0] - 60, data.bounds[1] - 60, data.bounds[2] + 60, data.bounds[3] + 60];
  // さえぎる物: 地面まで壁のあるビルの、中に完全に入っている升だけ(少し小さめに見る)
  const W = Math.ceil((X1 - X0) / R), H = Math.ceil((Z1 - Z0) / R), tall = new Uint8Array(W * H); let top = 0;
  { const row = [];
    for (const b of data.buildings) {
      const h = b.h ?? 0; if (b.y0 || h < 5) continue; const rings = [b.p, ...(b.holes || [])]; let a = 1e9, c = -1e9; for (const [, z] of b.p) { a = Math.min(a, z); c = Math.max(c, z); }
      const inside = (z) => { const xs = []; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [x0, z0] = r[k], [x1, z1] = r[i]; if ((z0 > z) !== (z1 > z)) xs.push(x0 + (x1 - x0) * (z - z0) / (z1 - z0)); } return xs.sort((p, q) => p - q); };
      const v = Math.min(255, Math.floor(h - .5)); top = Math.max(top, v);
      for (let j = Math.max(0, Math.ceil((a - Z0) / R)); j < Math.min(H, Math.floor((c - Z0) / R)); j++) {
        row.length = 0; for (const z of [Z0 + j * R + .02, Z0 + (j + .5) * R, Z0 + (j + 1) * R - .02]) row.push(inside(z));
        const [p, q, s] = row; for (let k = 0; k + 1 < q.length; k += 2) for (let i = Math.max(0, Math.ceil((q[k] - X0) / R)); (i + 1) * R + X0 <= q[k + 1] && i < W; i++) {
          const l = X0 + i * R, r = l + R, has = (xs) => { for (let m = 0; m + 1 < xs.length; m += 2) if (xs[m] <= l && xs[m + 1] >= r) return true; return false; }; if (has(p) && has(s)) tall[j * W + i] = Math.max(tall[j * W + i], v);
        }
      }
    } }
  // 描く物を、小さいまとまり(区画の中の 18m 角ごと。大きい三角形は 1 枚ずつ)に分け、通っている升に登録する
  const w = Math.ceil((X1 - X0) / C), h = Math.ceil((Z1 - Z0) / C), at = Array.from({ length: w * h }), tiles = [], groups = [];
  const cell = (x, z) => { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; };
  for (const it of items) {
    const o = it.o, g = o.geometry; if (!it.see || !g.attributes.position || Array.isArray(o.material) || g.groups.length) continue;
    const ix = g.index?.array, P = g.attributes.position.array, N = g.attributes.normal, n = (ix ? ix.length : P.length / 3) / 3; if (n < 2) continue;
    const seen = new T.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) seen.setAttribute(k, a);
    const A = new T.BufferAttribute(P.length / 3 > 65535 ? new Uint32Array(n * 3) : new Uint16Array(n * 3), 1); A.setUsage(T.DynamicDrawUsage); seen.setIndex(A); if (!g.boundingSphere) g.computeBoundingSphere(); seen.boundingSphere = g.boundingSphere; seen.setDrawRange(0, 0);
    const face = FACING.test(it.name) && N && N.count === P.length / 3, t = { it, o, next: new A.array.constructor(n * 3), full: g, seen, ix, list: [], n: 0, was: -1, face: face ? new Float32Array(n * 4) : null }; tiles.push(t);
    const q = new Map(), ns = N ? (N.normalized ? 1 / 127 : 1) : 1;
    for (let f = 0; f < n; f++) {
      const a = (ix ? ix[f * 3] : f * 3), b = (ix ? ix[f * 3 + 1] : f * 3 + 1), c = (ix ? ix[f * 3 + 2] : f * 3 + 2), ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz), big = Math.max(x1 - x0, z1 - z0) > BIG, hi = Math.max(ay, by, cy), lo = Math.min(ay, by, cy);
      const key = big ? -1 - f : cell((x0 + x1) / 2, (z0 + z1) / 2); let G = q.get(key); if (!G) { q.set(key, G = { t, tris: [], hi, lo, mark: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, cells: big ? new Set() : null }); groups.push(G); } G.tris.push(f); G.hi = Math.max(G.hi, hi); G.lo = Math.min(G.lo, lo);
      if (!big) { if (x0 < G.x0) G.x0 = x0; if (x1 > G.x1) G.x1 = x1; if (z0 < G.z0) G.z0 = z0; if (z1 > G.z1) G.z1 = z1; }
      else if (hi - lo > .6 * (hi - lo + Math.hypot(x1 - x0, z1 - z0)) * .2 && Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < .5 * Math.hypot(x1 - x0, z1 - z0)) {   // 立っている壁: 線にそって
        const L = Math.hypot(x1 - x0, z1 - z0), e = [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]; for (const [u, v, U, V] of e) for (let s = 0, m = Math.ceil(L / 6); s <= m; s++) G.cells.add(cell(u + (U - u) * s / m, v + (V - v) * s / m));
      } else for (let z = z0; z < z1 + C; z += C) for (let x = x0; x < x1 + C; x += C) {   // 寝ている面: 重なる升ぜんぶ
        const X = Math.min(x, x1), Z = Math.min(z, z1); let out = false; const s = Math.sign((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) || 1; for (const [u, v, U, V] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) { const l = Math.hypot(U - u, V - v) || 1; if (((U - u) * (Z - v) - (X - u) * (V - v)) * s / l < -C * 1.5) out = true; } if (!out) G.cells.add(cell(X, Z)); }
      if (face) { let nx = N.array[a * N.itemSize] * ns, ny = N.array[a * N.itemSize + 1] * ns, nz = N.array[a * N.itemSize + 2] * ns; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; t.face.set([nx, ny, nz, nx * ax + ny * ay + nz * az], f * 4); }
    }
  }
  for (const G of groups) {
    if (G.cells) for (const k of G.cells) { if (k >= 0) (at[k] ||= []).push(G); }
    else for (let j = Math.max(0, Math.floor((G.z0 - Z0) / C)); j <= Math.min(h - 1, Math.floor((G.z1 - Z0) / C)); j++) for (let i = Math.max(0, Math.floor((G.x0 - X0) / C)); i <= Math.min(w - 1, Math.floor((G.x1 - X0) / C)); i++) (at[j * w + i] ||= []).push(G);
    G.cells = null; G.tris = Int32Array.from(G.tris);
  }
  // 掘割・トンネル(ひとまとまりで描く物): 通っている升のどれも見えない時は出さない
  const pit = new Set(); for (const o of under) { const A = o.geometry.attributes.position?.array || []; for (let i = 0; i < A.length; i += 9) pit.add(cell((A[i] + A[i + 3] + A[i + 6]) / 3, (A[i + 2] + A[i + 5] + A[i + 8]) / 3)); } pit.delete(-1); const show = under.map((o) => o.visible);
  const need = new Float32Array(w * h).fill(9), done = new Float32Array(w * h).fill(-9), hit = []; let mark = 0;
  const RAYS = 1080, LOOK = 6, MAKE = 4, sin = new Float32Array(RAYS), cos = new Float32Array(RAYS); for (let i = 0; i < RAYS; i++) { sin[i] = Math.sin((i + .37) / RAYS * Math.PI * 2); cos[i] = Math.cos((i + .37) / RAYS * Math.PI * 2); }
  function look(x, y, z, reach, from = 0, step = 1) {   // 視線。need[升] = その升で見える一番低い角度(高さ/距離)
    const home = tall[Math.floor((z - Z0) / R) * W + Math.floor((x - X0) / R)] > y;   // カメラがビルの中に入った時は、そのビルを出るまでさえぎらない
    for (let r = from; r < RAYS; r += step) {
      const dx = sin[r], dz = cos[r]; let up = -9, last = -1, inn = home;
      for (let d = 1; d < reach; d += d < 500 ? 2.4 : 4.5) {
        const X = x + dx * d - X0, Z = z + dz * d - Z0; if (X < 0 || Z < 0) break; const i = (X / R) | 0, j = (Z / R) | 0; if (i >= W || j >= H) break;
        const k = ((Z / C) | 0) * w + ((X / C) | 0); if (k !== last) { last = k; if (need[k] === 9) hit.push(k); if (up < need[k]) need[k] = up; if (up > (262 - y) / d) break; }
        const t = tall[j * W + i]; if (inn) { if (t > y) continue; inn = false; } if (t) { const a = (t - y) / d; if (a > up) up = a; }
      }
    }
  }
  const e = { x: 1e9, y: 0, z: 1e9 }, stat = { ms: 0, tris: 0, full: tiles.reduce((s, t) => s + (t.ix ? t.ix.length : t.full.attributes.position.count) / 3, 0) }; let on = null;
  for (const t of tiles) { const m = new T.Mesh(t.full, t.o.material); m.name = t.o.name; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.matrixWorld.copy(t.o.matrixWorld); m.renderOrder = t.o.renderOrder; t.it.whole = m; }   // 影用: もとの形のまま
  function use(k) { if (on === k) return; on = k; for (const t of tiles) { t.o.geometry = k ? t.seen : t.full; t.it.none = false; } if (!k) under.forEach((o, i) => { o.visible = show[i]; }); }
  let job = null;
  function start(x, y, z, fx, fz) { job = { k: 0, x, y, z, fx, fz }; e.x = x; e.y = y; e.z = z; for (const k of hit) need[k] = 9; hit.length = 0; }
  function work(k) {
    const { x, y, z, fx, fz } = job;
    if (k < LOOK) { look(x, y, z, 3400, k, LOOK); if (fx || fz) look(x + fx, y, z + fz, 1200, k, LOOK); return; }   // いまの所と、少し先の所の両方で見える物
    if (k === LOOK) { mark++; for (const t of tiles) { t.n = 0; t.sum = 0; } }
    const part = k - LOOK, stop = Math.floor(hit.length * Math.min(1, (part + 1) / MAKE));
    if (part < MAKE) for (let q = Math.floor(hit.length * part / MAKE); q < stop; q++) {
      const c = hit[q], list = at[c]; if (!list) continue; const cx = X0 + ((c % w) + .5) * C - x, cz = Z0 + (((c / w) | 0) + .5) * C - z, d = Math.hypot(cx, cz), least = need[c] - .012;
      for (const G of list) {
        if (G.mark === mark || d > G.t.it.ahead + 40) continue; const near = Math.max(6, d - C * .8), far = d + C * .8; if (d > 34 && (G.hi + .3 - y) / (G.hi > y ? near : far) < least) continue; G.mark = mark;
        const t = G.t, F = t.face, A = t.next, ix = t.ix, L = G.tris; let n = t.n;
        for (let i = 0; i < L.length; i++) { const f = L[i];
          if (F && F[f * 4] * x + F[f * 4 + 1] * y + F[f * 4 + 2] * z - F[f * 4 + 3] < -22) continue;   // 裏側(次に調べるまでに動く分だけ、ゆるめに)
          if (ix) { A[n] = ix[f * 3]; A[n + 1] = ix[f * 3 + 1]; A[n + 2] = ix[f * 3 + 2]; } else { A[n] = f * 3; A[n + 1] = f * 3 + 1; A[n + 2] = f * 3 + 2; } n += 3; t.sum = (t.sum * 31 + f + 1) | 0;
        }
        t.n = n;
      }
    }
    if (part < MAKE) return; let all = 0;
    for (const t of tiles) { t.it.none = !t.n; all += t.n / 3; if (t.was === t.sum && t.last === t.n) continue; t.was = t.sum; t.last = t.n; t.seen.setDrawRange(0, t.n); if (t.n) { const A = t.seen.index; A.array.set(t.next.subarray(0, t.n)); A.updateRange.offset = 0; A.updateRange.count = t.n; A.needsUpdate = true; } }
    stat.tris = all; done.set(need); let open = false; for (const c of pit) { const d = Math.hypot(X0 + ((c % w) + .5) * C - x, Z0 + (((c / w) | 0) + .5) * C - z); if (d < 1300 && (d < 60 || (2 - y) / d >= need[c] - .02)) { open = true; break; } }
    under.forEach((o, i) => { o.visible = show[i] && open; });
  }
  return {
    stat, tiles,
    // 点(x, z)の高さ top までの物が、見えるかどうか(wide: 横の広がり)
    sees(x, z, top, wide = 0) { if (!on) return true; const d = Math.hypot(x - e.x, z - e.z); for (let i = wide ? -1 : 1; i < 2; i += 2) for (let j = wide ? -1 : 1; j < 2; j += 2) { const c = cell(x + i * wide, z + j * wide); if (c < 0 || done[c] < 9 && (top + 1 - e.y) / Math.max(1, d - 14) >= done[c] - .03) return true; } return false; },
    all() { use(false); },
    // 調べる仕事は 11 コマに分ける(6 コマで視線、5 コマで表の作り直し)。はじめと、大きく飛んだ時は 1 回で
    update({ x, y, z }) {
      use(true); const t0 = performance.now(), move = Math.hypot(x - e.x, z - e.z), jump = move > 45 || y > e.y * 1.5 + 2 || y < e.y * .5 - 1;
      if (jump) { job = null; start(x, y, z, 0, 0); for (let k = 0; k <= LOOK + MAKE; k++) work(k); job = null; }
      else if (job) { work(job.k++); if (job.k > LOOK + MAKE) job = null; }
      else if (move > 4 || Math.abs(y - e.y) > .5 + e.y * .05) { const v = Math.min(18, move * 2.2) / (move || 1); start(x, y, z, (x - e.x) * v, (z - e.z) * v); work(job.k++); }
      const ms = performance.now() - t0; if (ms > .02) stat.ms = Math.max(stat.ms * .98, jump ? 0 : ms);
    },
  };
}
