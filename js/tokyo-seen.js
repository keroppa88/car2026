// TOKYO: 自車(カメラ)から見えない物を描かない。
// 1) まわりへ 900 本の視線を伸ばし、手前のビルに隠れる所を調べる(ビルの高さも見るので、奥の高いビルの上の方が見える時は残す)
// 2) 残った中でも、ビルの裏側の壁・見上げている時の屋上は描かない
// 形は変えず、描く三角形の番号の表(index)だけを作り直す。影は、隠れたビルの影も落ちるように、もとの形のまま描く。
import * as T from '../lib/three.module.js';
import { group, CELL as C, FACING } from './tokyo-group.js?v=1';
const R = 3;   // さえぎる物の升 m

export const gridOf = (b) => [b[0] - 60, b[1] - 60, Math.ceil((b[2] - b[0] + 120) / C), Math.ceil((b[3] - b[1] + 120) / C)];
export function seeTokyo(items, data, under = [], ready = null) {
  const [X0, Z0, X1, Z1] = [data.bounds[0] - 60, data.bounds[1] - 60, data.bounds[2] + 60, data.bounds[3] + 60];
  // さえぎる物: 地面まで壁のあるビルの、中に完全に入っている升だけ(少し小さめに見る)
  const W = Math.ceil((X1 - X0) / R), H = Math.ceil((Z1 - Z0) / R), tall = ready || new Uint8Array(W * H); let top = 0;
  if (!ready) { const row = [];
    for (const b of data.buildings) {
      const h = b.h ?? 0; if (b.y0 && !b.on || h < 5) continue;   // on: 低い棟の屋上に立つ棟
      const rings = [b.p, ...(b.holes || [])]; let a = 1e9, c = -1e9; for (const [, z] of b.p) { a = Math.min(a, z); c = Math.max(c, z); }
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
  const w = Math.ceil((X1 - X0) / C), h = Math.ceil((Z1 - Z0) / C), at = Array.from({ length: w * h }), tiles = []; let on = null, dirty = false;
  const cell = (x, z) => { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; };
  // 1 つの塊を加える。made: 裏でまとめておいた表(tokyo-group.js の group)
  function add(it, made = null) {
    const o = it.o, g = o.geometry; if (!it.see || !g.attributes.position || Array.isArray(o.material) || g.groups.length) return;
    const P = g.attributes.position.array, N = g.attributes.normal; if ((made ? made.order.length : g.index ? g.index.count : P.length / 3) < 6) return;
    const q = made || group(P, g.index?.array, N?.array, N?.itemSize, N?.normalized ? 1 / 127 : 1, FACING.test(it.name) && N && N.count === P.length / 3, X0, Z0, w, h), n = q.order.length;
    const full = new T.BufferGeometry(), seen = new T.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { full.setAttribute(k, a); seen.setAttribute(k, a); } full.setIndex(new T.BufferAttribute(q.order, 1)); if (!g.boundingSphere) g.computeBoundingSphere(); full.boundingSphere = seen.boundingSphere = g.boundingSphere;
    const A = new T.BufferAttribute(new q.order.constructor(n), 1); A.setUsage(T.DynamicDrawUsage); seen.setIndex(A); seen.setDrawRange(0, 0);
    const t = { it, o, full, seen, ix: q.order, face: q.face, next: new q.order.constructor(n), n: 0, was: -1, last: -1, sum: 0, dead: false, cells: q.cells }; tiles.push(t);
    for (let k = 0; k < q.hi.length; k++) { const G = { t, a: q.head[k * 3], b: q.head[k * 3 + 1], hi: q.hi[k], mark: 0 }, end = k + 1 < q.hi.length ? q.head[k * 3 + 5] : q.cells.length; for (let c = q.head[k * 3 + 2]; c < end; c++) (at[q.cells[c]] ||= []).push(G); }
    const m = new T.Mesh(full, o.material); m.name = o.name; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.matrixWorld.copy(o.matrixWorld); m.renderOrder = o.renderOrder; it.whole = m;   // 影用: もとの形のまま
    it.tile = t; if (on !== null) o.geometry = on ? seen : full; dirty = true;
  }
  function drop(list) { const cells = new Set(); for (const it of list) { const t = it.tile; if (!t) continue; t.dead = true; for (const c of t.cells) cells.add(c); t.full.dispose(); t.seen.dispose(); } for (const c of cells) if (at[c]) { at[c] = at[c].filter((G) => !G.t.dead); if (!at[c].length) at[c] = undefined; } for (let i = tiles.length - 1; i >= 0; i--) if (tiles[i].dead) tiles.splice(i, 1); }
  for (const it of items) add(it);
  // 掘割・トンネル(ひとまとまりで描く物): 通っている升のどれも見えない時は出さない
  let pit = new Set(), show = []; function dig(list) { under = list; pit = new Set(); for (const o of under) { const A = o.geometry.attributes.position?.array || [], I = o.geometry.index?.array, n = I ? I.length : A.length / 3; for (let i = 0; i < n; i += 3) { const [a, b, c] = I ? [I[i], I[i + 1], I[i + 2]] : [i, i + 1, i + 2]; pit.add(cell((A[a * 3] + A[b * 3] + A[c * 3]) / 3, (A[a * 3 + 2] + A[b * 3 + 2] + A[c * 3 + 2]) / 3)); } } pit.delete(-1); show = under.map((o) => o.visible); } dig(under);
  const need = new Float32Array(w * h).fill(9), done = new Float32Array(w * h).fill(-9), hit = []; let mark = 0;
  const ABOVE = 200, RAYS = 1080, LOOK = 6, MAKE = 4, sin = new Float32Array(RAYS), cos = new Float32Array(RAYS); for (let i = 0; i < RAYS; i++) { sin[i] = Math.sin((i + .37) / RAYS * Math.PI * 2); cos[i] = Math.cos((i + .37) / RAYS * Math.PI * 2); }
  function look(x, y, z, reach, from = 0, step = 1) {   // 視線。need[升] = その升で見える一番低い角度(高さ/距離)
    const home = tall[Math.floor((z - Z0) / R) * W + Math.floor((x - X0) / R)] > y;   // カメラがビルの中に入った時は、そのビルを出るまでさえぎらない
    for (let r = from; r < RAYS; r += step) {
      const dx = sin[r], dz = cos[r]; let up = -1e6, last = -1, inn = home;
      for (let d = 1; d < reach; d += d < 500 ? 2.4 : 4.5) {
        const X = x + dx * d - X0, Z = z + dz * d - Z0; if (X < 0 || Z < 0) break; const i = (X / R) | 0, j = (Z / R) | 0; if (i >= W || j >= H) break;
        const k = ((Z / C) | 0) * w + ((X / C) | 0); if (k !== last) { last = k; if (need[k] === 9) hit.push(k); if (up < need[k]) need[k] = up; if (up > (262 - y) / d) break; }
        const t = tall[j * W + i]; if (inn) { if (t > y) continue; inn = false; } if (t) { const a = (t - y) / d; if (a > up) up = a; }
      }
    }
  }
  const e = { x: 1e9, y: 0, z: 1e9 }, stat = { ms: 0, tris: 0};
  function use(k) { if (on === k) return; on = k; for (const t of tiles) { t.o.geometry = k ? t.seen : t.full; t.it.none = false; } if (!k) under.forEach((o, i) => { o.visible = show[i]; }); }
  let job = null;
  function start(x, y, z, fx, fz) { job = { k: 0, x, y, z, fx, fz }; e.x = x; e.y = y; e.z = z; for (const k of hit) need[k] = 9; hit.length = 0; }
  function work(k) {
    const { x, y, z, fx, fz } = job;
    if (y > ABOVE) { if (k < LOOK) { if (!k) for (let c = 0; c < need.length; c++) { need[c] = -1e6; hit.push(c); } return; } }   // 街より高い所(引いて見ている時)は、さえぎる物なし: 全部の升
    else if (k < LOOK) { look(x, y, z, 3400, k, LOOK); if (fx || fz) look(x + fx, y, z + fz, 1200, k, LOOK); return; }   // いまの所と、少し先の所の両方で見える物
    if (k === LOOK) { mark++; for (const t of tiles) { t.n = 0; t.sum = 0; } }
    const part = k - LOOK, stop = Math.floor(hit.length * Math.min(1, (part + 1) / MAKE));
    if (part < MAKE) for (let q = Math.floor(hit.length * part / MAKE); q < stop; q++) {
      const c = hit[q], list = at[c]; if (!list) continue; const cx = X0 + ((c % w) + .5) * C - x, cz = Z0 + (((c / w) | 0) + .5) * C - z, d = Math.hypot(cx, cz), least = need[c] - .012, high = Math.max(0, y - 25), over = Math.hypot(d, high);
      for (const G of list) {
        if (G.mark === mark || (G.t.it.ahead < 640 ? over > G.t.it.ahead + 40 : d > G.t.it.ahead + 40 + high * 14)) continue;   // 細かい物は空からの遠さで省く
        const near = Math.max(6, d - C * .8), far = d + C * .8; if (d > 34 && (G.hi + .3 - y) / (G.hi > y ? near : far) < least) continue; G.mark = mark;
        const t = G.t, F = t.face, A = t.next, ix = t.ix; let n = t.n;
        if (!F) { for (let i = G.a * 3; i < G.b * 3; i++) A[n++] = ix[i]; t.sum = (t.sum * 31 + G.a * 7 + G.b) | 0; }
        else for (let f = G.a; f < G.b; f++) {
          if (F[f * 4] * x + F[f * 4 + 1] * y + F[f * 4 + 2] * z - F[f * 4 + 3] < -22) continue;   // 裏側(次に調べるまでに動く分だけ、ゆるめに)
          A[n] = ix[f * 3]; A[n + 1] = ix[f * 3 + 1]; A[n + 2] = ix[f * 3 + 2]; n += 3; t.sum = (t.sum * 31 + f + 1) | 0;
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
    stat, tiles, add, drop, dig, tall,
    // 点(x, z)の高さ top までの物が、見えるかどうか(wide: 横の広がり)
    sees(x, z, top, wide = 0) { if (!on) return true; const d = Math.hypot(x - e.x, z - e.z); for (let i = wide ? -1 : 1; i < 2; i += 2) for (let j = wide ? -1 : 1; j < 2; j += 2) { const c = cell(x + i * wide, z + j * wide); if (c < 0 || done[c] < 9 && (top + 1 - e.y) / Math.max(1, d - 14) >= done[c] - .03) return true; } return false; },
    all() { use(false); },
    // 調べる仕事は 11 コマに分ける(6 コマで視線、5 コマで表の作り直し)。はじめと、大きく飛んだ時は 1 回で
    update({ x, y, z }) {
      use(true); const t0 = performance.now(), move = Math.hypot(x - e.x, z - e.z), jump = move > 45 || y > e.y * 1.5 + 2 || y < e.y * .5 - 1;
      if (jump) { dirty = false; job = null; start(x, y, z, 0, 0); for (let k = 0; k <= LOOK + MAKE; k++) work(k); job = null; }
      else if (job) { work(job.k++); if (job.k > LOOK + MAKE) job = null; }
      else if (dirty || move > 4 || Math.abs(y - e.y) > .5 + e.y * .05) { dirty = false; const v = Math.min(18, move * 2.2) / (move || 1); start(x, y, z, (x - e.x) * v, (z - e.z) * v); work(job.k++); }
      const ms = performance.now() - t0; if (ms > .02) stat.ms = Math.max(stat.ms * .98, jump ? 0 : ms);
    },
  };
}
