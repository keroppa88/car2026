// TOKYO: 地区ファイルの読み書きと、「見えない物を省く」ための三角形のまとめ方。裏の処理(tokyo-chunk-worker.js)と表の両方で使う
export const CELL = 18, BIG = 26, GX = 700, GZ = 735, NX = 6, NZ = 8;   // まとめる升 m / 大きい三角形とみなす大きさ m / 地区の大きさ・数
export const FACING = /^(tokyo-(bldg|tower)|plateau-(landmarks|detail))$/;
export const cellRect = (i, j) => [(i - NX / 2) * GX, (j - NZ / 2) * GZ, (i + 1 - NX / 2) * GX, (j + 1 - NZ / 2) * GZ];

// 三角形を、18m 角ごと(大きい三角形は 1 枚ずつ)にまとめ、番号の表を並べ直す
export function group(P, ix, N, nsize, nscale, face, X0, Z0, w, h) {
  const n = (ix ? ix.length : P.length / 3) / 3, C = CELL, q = new Map(), list = [];
  const cell = (x, z) => { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; };
  for (let f = 0; f < n; f++) {
    const a = ix ? ix[f * 3] : f * 3, b = ix ? ix[f * 3 + 1] : f * 3 + 1, c = ix ? ix[f * 3 + 2] : f * 3 + 2, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz), big = Math.max(x1 - x0, z1 - z0) > BIG, hi = Math.max(ay, by, cy), lo = Math.min(ay, by, cy);
    const key = big ? -1 - f : cell((x0 + x1) / 2, (z0 + z1) / 2); let G = q.get(key); if (!G) { q.set(key, G = { tris: [], hi, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, cells: big ? new Set() : null }); list.push(G); } G.tris.push(f); G.hi = Math.max(G.hi, hi);
    if (!big) { if (x0 < G.x0) G.x0 = x0; if (x1 > G.x1) G.x1 = x1; if (z0 < G.z0) G.z0 = z0; if (z1 > G.z1) G.z1 = z1; }
    else if (hi - lo > .6 * (hi - lo + Math.hypot(x1 - x0, z1 - z0)) * .2 && Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < .5 * Math.hypot(x1 - x0, z1 - z0)) {   // 立っている壁: 線にそって
      const L = Math.hypot(x1 - x0, z1 - z0); for (const [u, v, U, V] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) for (let s = 0, m = Math.ceil(L / 6); s <= m; s++) G.cells.add(cell(u + (U - u) * s / m, v + (V - v) * s / m));
    } else for (let z = z0; z < z1 + C; z += C) for (let x = x0; x < x1 + C; x += C) {   // 寝ている面: 重なる升ぜんぶ
      const X = Math.min(x, x1), Z = Math.min(z, z1); let out = false; const s = Math.sign((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) || 1; for (const [u, v, U, V] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) { const l = Math.hypot(U - u, V - v) || 1; if (((U - u) * (Z - v) - (X - u) * (V - v)) * s / l < -C * 1.5) out = true; } if (!out) G.cells.add(cell(X, Z)); }
  }
  const order = new (P.length / 3 > 65535 ? Uint32Array : Uint16Array)(n * 3), F = face && N ? new Float32Array(n * 4) : null, head = new Int32Array(list.length * 3), his = new Float32Array(list.length), cells = []; let t = 0;
  list.forEach((G, g) => {
    head[g * 3] = t; his[g] = G.hi;
    for (const f of G.tris) {
      const a = ix ? ix[f * 3] : f * 3; order[t * 3] = a; order[t * 3 + 1] = ix ? ix[f * 3 + 1] : f * 3 + 1; order[t * 3 + 2] = ix ? ix[f * 3 + 2] : f * 3 + 2;
      if (F) { let x = N[a * nsize] * nscale, y = N[a * nsize + 1] * nscale, z = N[a * nsize + 2] * nscale; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; F[t * 4] = x; F[t * 4 + 1] = y; F[t * 4 + 2] = z; F[t * 4 + 3] = x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]; }
      t++;
    }
    head[g * 3 + 1] = t; head[g * 3 + 2] = cells.length;
    if (G.cells) { for (const k of G.cells) if (k >= 0) cells.push(k); }
    else for (let j = Math.max(0, Math.floor((G.z0 - Z0) / C)); j <= Math.min(h - 1, Math.floor((G.z1 - Z0) / C)); j++) for (let i = Math.max(0, Math.floor((G.x0 - X0) / C)); i <= Math.min(w - 1, Math.floor((G.x1 - X0) / C)); i++) cells.push(j * w + i);
  });
  return { order, face: F, head, hi: his, cells: Int32Array.from(cells) };   // head: [はじめの三角形, 終わり, 升の表のはじめ]
}

// ---- 地区ファイル ---- [見出しの長さ u32][見出し JSON][中身]。中身は列ごとに差を取り、上位・下位のバイトを分けて並べる(縮みやすい)
const planes = (a, bytes) => { const n = a.length, o = new Uint8Array(n * bytes), s = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let b = 0; b < bytes; b++) for (let i = 0; i < n; i++) o[b * n + i] = s[i * bytes + b]; return o; };
const unplane = (s, at, n, bytes, out) => { const o = new Uint8Array(out.buffer, out.byteOffset, n * bytes); for (let b = 0; b < bytes; b++) for (let i = 0, k = at + b * n; i < n; i++) o[i * bytes + b] = s[k + i]; return at + n * bytes; };
// 1 つの塊(三角形ばらばら: at = { position, normal?, color?, ... : { a, size } })を、同じ頂点をまとめて縮める
export function pack(at, count, meta) {
  const keys = Object.keys(at), stride = keys.reduce((s, k) => s + at[k].size, 0), I = new Int32Array(count * stride), F = new Float32Array(1), U = new Int32Array(F.buffer), out = [];
  const tall = (() => { let a = 1e9, b = -1e9; const p = at.position.a; for (let i = 1; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a > 125; })(), yu = tall ? .005 : .002;
  { let o = 0; for (const k of keys) { const { a, size } = at[k]; for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) { const v = a[i * size + c]; let q; if (k === 'position') q = Math.round(v / (c === 1 ? yu : .01)); else if (k === 'normal') q = Math.round(v * 127); else if (k === 'color') q = Math.round(Math.min(1, Math.max(0, v)) * 65535); else { F[0] = Math.round(v * 2048) / 2048; q = U[0]; } I[i * stride + o + c] = q; } o += size; } }
  let size = 1; while (size < count * 2) size *= 2; const H = new Int32Array(size).fill(-1), first = [], ix = new Uint32Array(count);
  for (let i = 0; i < count; i++) { let h = 2166136261; for (let c = 0; c < stride; c++) h = Math.imul(h ^ I[i * stride + c], 16777619); h ^= h >>> 15; let k = h & (size - 1); for (;;) { const v = H[k]; if (v < 0) { H[k] = first.length; ix[i] = first.length; first.push(i); break; } let same = true; for (let c = 0; c < stride; c++) if (I[first[v] * stride + c] !== I[i * stride + c]) { same = false; break; } if (same) { ix[i] = v; break; } k = k + 1 & size - 1; } }
  const tri = []; for (let i = 0; i < count; i += 3) if (ix[i] !== ix[i + 1] && ix[i + 1] !== ix[i + 2] && ix[i] !== ix[i + 2]) tri.push(ix[i], ix[i + 1], ix[i + 2]);
  const n = first.length, wide = n > 65535 ? 4 : 2, col = (c) => { const o = new Int32Array(n); for (let i = 0; i < n; i++) o[i] = I[first[i] * stride + c]; return o; }, mins = [], wides = []; let o = 0;
  for (const k of keys) { for (let c = 0; c < at[k].size; c++) { const v = col(o + c); if (k === 'position') { let lo = 1e9, hi = -1e9; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); } mins.push(lo); const w = hi - lo > 65535 ? 4 : 2; wides.push(w); const d = w === 2 ? new Uint16Array(n) : new Uint32Array(n); let was = 0; for (let i = 0; i < n; i++) { d[i] = v[i] - lo - was; was = v[i] - lo; } out.push(planes(d, w)); } else if (k === 'normal') out.push(new Uint8Array(Int8Array.from(v).buffer)); else if (k === 'color') { const d = new Uint16Array(n); let was = 0; for (let i = 0; i < n; i++) { d[i] = v[i] - was; was = v[i]; } out.push(planes(d, 2)); } else out.push(planes(v, 4)); } o += at[k].size; }
  { const d = wide === 2 ? new Uint16Array(tri.length) : new Uint32Array(tri.length); let top = 0; for (let i = 0; i < tri.length; i++) { d[i] = top - tri[i]; if (tri[i] === top) top++; } out.push(planes(d, wide)); }
  return { head: { ...meta, v: n, i: tri.length, w: wide, y: yu, o: mins, p: wides, a: keys.slice(1).map((k) => [k, at[k].size]) }, parts: out };
}
export function unpack(s, at, m) {
  const n = m.v, P = new Float32Array(n * 3), out = { position: P }; let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let c = 0; c < 3; c++) { const w = m.p[c], d = w === 2 ? new Uint16Array(n) : new Uint32Array(n); at = unplane(s, at, n, w, d); let v = 0; const u = c === 1 ? m.y : .01, lo = m.o[c], mask = w === 2; for (let i = 0; i < n; i++) { v = mask ? v + d[i] & 65535 : v + d[i] >>> 0; const x = (v + lo) * u; P[i * 3 + c] = x; if (x < min[c]) min[c] = x; if (x > max[c]) max[c] = x; } }
  for (const [k, size] of m.a) {
    if (k === 'normal') { const N = new Int8Array(n * 4); for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) N[i * 4 + c] = s[at++] << 24 >> 24; out.normal = N; }
    else if (k === 'color') { const N = new Uint16Array(n * 4).fill(65535), d = new Uint16Array(n); for (let c = 0; c < 3; c++) { at = unplane(s, at, n, 2, d); let v = 0; for (let i = 0; i < n; i++) { v = v + d[i] & 65535; N[i * 4 + c] = v; } } out.color = N; }
    else { const F = new Float32Array(n * size), d = new Float32Array(n); for (let c = 0; c < size; c++) { at = unplane(s, at, n, 4, d); for (let i = 0; i < n; i++) F[i * size + c] = d[i]; } out[k] = F; }
  }
  const d = m.w === 2 ? new Uint16Array(m.i) : new Uint32Array(m.i); at = unplane(s, at, m.i, m.w, d); let top = 0; for (let i = 0; i < m.i; i++) { const v = m.w === 2 ? top - d[i] & 65535 : top - d[i] >>> 0; d[i] = v; if (v === top) top++; }
  return { at, attrs: out, index: d, box: [...min, ...max] };
}
export function toFile(meshes, extra = {}) {
  const head = new TextEncoder().encode(JSON.stringify({ ...extra, meshes: meshes.map((m) => m.head) })), size = 4 + head.length + meshes.reduce((t, m) => t + m.parts.reduce((q, p) => q + p.length, 0), 0), o = new Uint8Array(size); new DataView(o.buffer).setUint32(0, head.length, true); o.set(head, 4); let at = 4 + head.length; for (const m of meshes) for (const p of m.parts) { o.set(p, at); at += p.length; } return o;
}
export function fromFile(s, X0, Z0, w, h) {
  const len = new DataView(s.buffer, s.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(s.subarray(4, 4 + len))); let at = 4 + len;
  const meshes = head.meshes.map((m) => { const u = unpack(s, at, m); at = u.at; const o = { n: m.n, k: m.k, m: m.m, r: m.r, box: u.box, attrs: u.attrs, index: u.index }; if (m.k === 'support') { o.down = downTable(u.attrs.position, u.index); o.attrs = {}; o.index = null; } else if (m.k) { o.group = group(u.attrs.position, u.index, u.attrs.normal, 4, 1 / 127, FACING.test(m.k), X0, Z0, w, h); o.index = null; } return o; });
  return { head, meshes };
}
// 真下へのレイ用の表(歩道の支えの面): 24m の升ごとに、かかる三角形の番号
export function downTable(P, ix) {
  const n = ix.length / 3, W = new Float32Array(n * 9), grid = new Map(); for (let i = 0; i < n * 3; i++) for (let c = 0; c < 3; c++) W[i * 3 + c] = P[ix[i] * 3 + c];
  for (let f = 0; f < n; f++) { const o = f * 9, x0 = Math.floor(Math.min(W[o], W[o + 3], W[o + 6]) / 24), x1 = Math.floor(Math.max(W[o], W[o + 3], W[o + 6]) / 24), z0 = Math.floor(Math.min(W[o + 2], W[o + 5], W[o + 8]) / 24), z1 = Math.floor(Math.max(W[o + 2], W[o + 5], W[o + 8]) / 24); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 65536 + j; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(f); } }
  const keys = new Int32Array(grid.size * 2 + 1), refs = []; let k = 0; for (const [key, l] of grid) { keys[k++] = key; keys[k++] = refs.length; for (const f of l) refs.push(f); } keys[k] = refs.length; return { W, keys, refs: Uint32Array.from(refs) };
}
