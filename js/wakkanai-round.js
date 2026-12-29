// 稚内: 幅のちがう道のつなぎ目をなめらかにすり付ける。角を丸めるのは corners で選んだ所だけ(普通の角は直角のまま)。
// 道の線分(markings.all)から自動で作る。wakkanai-curbs.js が縁石を作る直前に呼ぶ。
//  角     … 縁石の線を丸くつなぎ、とがった先はアスファルトにして、丸みに沿った歩道を置く
//  すり付け … 太い道のふちを S 字で細い道のふちへ寄せる(歩道のない道は、細い方をアスファルトで広げる)
import * as T from '../lib/three.module.js';
const TAU = Math.PI * 2, OVER = 2.4;   // 自動の縁石と重ねる長さ(m)
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const curve = (a, k, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(mix(a, k, i / n), mix(k, b, i / n), i / n));
function meet(a, b, c, d, free) {   // 線分 ab と cd の交点 [ab 上の割合, cd 上の割合]
  const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - c[0], vz = d[1] - c[1], q = ux * vz - uz * vx; if (Math.abs(q) < 1e-6) return null;
  const s = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / q, t = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / q; return free || s >= -1e-6 && s <= 1 + 1e-6 && t >= -1e-6 && t <= 1 + 1e-6 ? [s, t] : null;
}
// 交差点のすぐ手前で幅が変わっている道は、変わり目を交差点の真ん中へ移す(すり付ける長さがなく、角が段になるため)
export function moveJoints(roads) {
  for (const [x, z, u, v] of [[-1858.2, 552.4, -1850.9, 553], [-2232.4, 466.9, -2234.4, 470.31], [-4353.5, 148.5, -4351.8, 145.8]])
    for (const r of roads) for (const i of [3, r.length - 2]) if (Math.hypot(r[i] / 10 - x, r[i + 1] / 10 - z) < .3) { r[i] = u * 10; r[i + 1] = v * 10; }
}
export function roundCorners(roads, { skip, railDistance, drape, asphalt, paint, raise, corners, shapes = [] }) {
  const nodes = new Map(), key = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10), cells = new Map(), cell = (x, z) => Math.floor(x / 16) * 65536 + Math.floor(z / 16);
  let list = roads.filter((r) => !r.landing && r.w <= 12 && Math.hypot(r.u - r.x, r.v - r.z) >= .05), near = new Map(), split = new Map();
  // 点を共有せずに重なっているだけの交差点にも、節を作る
  const index = () => list.forEach((r, i) => { for (let a = Math.floor(Math.min(r.x, r.u) / 32); a <= Math.floor(Math.max(r.x, r.u) / 32); a++) for (let b = Math.floor(Math.min(r.z, r.v) / 32); b <= Math.floor(Math.max(r.z, r.v) / 32); b++) { const k = a * 65536 + b; if (!near.has(k)) near.set(k, []); near.get(k).push(i); } }); index();
  const around = (x, z) => { const out = []; for (const i of [-9, 9]) for (const j of [-9, 9]) out.push(...near.get(Math.floor((x + i) / 32) * 65536 + Math.floor((z + j) / 32)) || []); return out; };
  // 太い道の中にすっぽり隠れている短い枝は、数に入れない
  const inside = (x, z, r) => around(x, z).some((i) => { const q = list[i], t = (x - q.x) * q.dx + (z - q.z) * q.dz; return q.w > r.w + 2 && t > -.5 && t < Math.hypot(q.u - q.x, q.v - q.z) + .5 && Math.abs((x - q.x) * q.dz - (z - q.z) * q.dx) < q.w - .3; });
  const lost = new Set(list.filter((r) => !r.kind && !r.walk && Math.hypot(r.u - r.x, r.v - r.z) < 25 && [0, .25, .5, .75, 1].every((t) => inside(r.x + (r.u - r.x) * t, r.z + (r.v - r.z) * t, r))));
  if (lost.size) { list = list.filter((r) => !lost.has(r)); near.clear(); index(); }
  const seen = new Set(), same = new Map(), root = (k) => { while (same.has(k)) k = same.get(k); return k; };
  for (const l of near.values()) for (let a = 0; a < l.length; a++) for (let b = 0; b < a; b++) {
    const p = list[l[a]], q = list[l[b]], id = l[a] * 65536 + l[b]; if (seen.has(id)) continue; seen.add(id);
    const m = meet([p.x, p.z], [p.u, p.v], [q.x, q.z], [q.u, q.v]); if (!m) continue; const lp = Math.hypot(p.u - p.x, p.v - p.z), lq = Math.hypot(q.u - q.x, q.v - q.z), ip = m[0] * lp > .2 && (1 - m[0]) * lp > .2, iq = m[1] * lq > .2 && (1 - m[1]) * lq > .2;
    if (!ip && !iq) { const a = root(m[0] < .5 ? key(p.x, p.z) : key(p.u, p.v)), b = root(m[1] < .5 ? key(q.x, q.z) : key(q.u, q.v)); if (a !== b) same.set(a, b); continue; }   // ほんの少しずれた 2 つの節は、1 つとみなす
    const x = [p.x + (p.u - p.x) * m[0], p.z + (p.v - p.z) * m[0]], k = ip && iq ? key(...x) : ip ? (m[1] < .5 ? key(q.x, q.z) : key(q.u, q.v)) : (m[0] < .5 ? key(p.x, p.z) : key(p.u, p.v));
    if (ip) { if (!split.has(p)) split.set(p, []); split.get(p).push([m[0], k]); } if (iq) { if (!split.has(q)) split.set(q, []); split.get(q).push([m[1], k]); }
  }
  // 広い道のふちを越えただけで終わり、中心の線まで届いていない枝道も、交差点とみなす
  const used = new Map(); for (const r of list) for (const k of [key(r.x, r.z), key(r.u, r.v)]) used.set(k, (used.get(k) || 0) + 1);
  for (const r of list) for (const [x, z] of [[r.x, r.z], [r.u, r.v]]) {
    if (used.get(key(x, z)) > 1 || split.has(r) && split.get(r).some(([, k]) => k === key(x, z))) continue;
    for (const i of around(x, z)) {
      const q = list[i], L = Math.hypot(q.u - q.x, q.v - q.z), t = (x - q.x) * q.dx + (z - q.z) * q.dz; if (q === r || t < -.05 || t > L + .05 || Math.abs((x - q.x) * q.dz - (z - q.z) * q.dx) > q.w - .3) continue;
      if (t < .2 || t > L - .2) { const a = root(key(x, z)), b = root(t < .2 ? key(q.x, q.z) : key(q.u, q.v)); if (a !== b) same.set(a, b); break; }
      if (!split.has(q)) split.set(q, []); split.get(q).push([t / L, key(x, z)]); break;
    }
  }
  for (const r of list) {
    const L0 = Math.hypot(r.u - r.x, r.v - r.z), d = [(r.u - r.x) / L0, (r.v - r.z) / L0], stops = [[0, key(r.x, r.z)], ...(split.get(r) || []).sort((a, b) => a[0] - b[0]), [1, key(r.u, r.v)]].map(([f, k]) => [f, root(k)]);
    // 節から外へ出ていく腕。at(v): 節の側の断面、to(v): 先の断面。v は「外を向いて右回りの側」が正。f0・f1: 線分の中の範囲
    const add = (k, arm) => { if (!nodes.has(k)) nodes.set(k, []); nodes.get(k).push(arm); }, sec = (f, v) => (f <= 0 ? r.a(v) : f >= 1 ? r.b(v) : mix(r.a(v), r.b(v), f));
    for (let i = 1; i < stops.length; i++) {
      const [f0, k0] = stops[i - 1], [f1, k1] = stops[i], L = L0 * (f1 - f0); if (L < .05 || k0 === k1) continue;
      add(k0, { r, L, d, s: 1, f0, f1, at: (v) => sec(f0, v), to: (v) => sec(f1, v), next: k1 }); add(k1, { r, L, d: [-d[0], -d[1]], s: -1, f0, f1, at: (v) => sec(f1, -v), to: (v) => sec(f0, -v), next: k0 });
    }
  }
  const walkOf = (arm, side) => arm.r.walkSide && arm.r.walkSide !== side * arm.s ? 0 : arm.r.walk;
  // 腕を、枝分かれか幅の変わり目まで(26m まで)たどる
  function chain(arm, same) {
    const out = [arm]; let len = arm.L;
    while (len < 26) { const last = out.at(-1), n = nodes.get(last.next); if (n.length !== 2 && len > 4) break; const q = n.length === 2 ? n.find((v) => v.r !== last.r || v.s === last.s) : n.find((v) => v.d[0] * last.d[0] + v.d[1] * last.d[1] > .94 && Math.abs(v.r.w - arm.r.w) < .3);   // 4 m 以内でずれて並んだ枝道は、通り越してたどる
      if (!q || same && Math.abs(q.r.w - arm.r.w) > .3 || q.d[0] * last.d[0] + q.d[1] * last.d[1] < .8) break; out.push(q); len += q.L; }
    return out;
  }
  // ふちの折れ線。各点に [腕の番号, 割合] を付けて、歩道の外側の線と対応させる
  const edge = (arms, side, off) => { const p = [], o = typeof off === 'function' ? off : () => off; arms.forEach((a, i) => { const v = o(a); if (!i || Math.abs(v - o(arms[i - 1])) > .02) { p.push(a.at(side * v)); if (i) p.steps = true; } p.push(a.to(side * v)); }); return p; };
  const wide = (a) => a.r.w;
  const run = (line, from) => { const s = [0]; for (let i = 1; i < line.length; i++) s.push(s[i - 1] + gap(line[i], line[i - 1])); return { line, s, end: s.at(-1), at(d) { let i = 1; while (i < s.length - 1 && s[i] < d) i++; return mix(line[i - 1], line[i], (d - s[i - 1]) / (s[i] - s[i - 1] || 1)); }, part(d) { let i = 1; while (i < s.length - 1 && s[i] < d) i++; return [i - 1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1)]; } }; };
  const cutLine = (R, a, b) => { const out = [R.at(a)]; if (a < b) R.s.forEach((v, i) => { if (v > a + .05 && v < b - .05) out.push(R.line[i]); }); else for (let i = R.s.length - 1; i >= 0; i--) if (R.s[i] < a - .05 && R.s[i] > b + .05) out.push(R.line[i]); out.push(R.at(b)); return out; };
  const pieces = [], tips = [], stat = { 角: 0, 平らな角: 0, 外角: 0, すり付け: 0, 広げ: 0, 見送り: 0 };
  function keep(list, poly) { const x = poly.map((p) => p[0]), z = poly.map((p) => p[1]), q = { poly, list }; for (let i = Math.floor(Math.min(...x) / 16); i <= Math.floor(Math.max(...x) / 16); i++) for (let j = Math.floor(Math.min(...z) / 16); j <= Math.floor(Math.max(...z) / 16); j++) { const k = i * 65536 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); } }
  const fill = (poly, out) => { for (const t of T.ShapeUtils.triangulateShape(poly.map((p) => new T.Vector2(...p)), [])) drape(t.map((i) => poly[i]), out); };
  // 自動の縁石を止める区間を、線分ごとに覚える
  function trim(arms, side, R, a, b) { if (R.line?.steps) { let d = 0; arms.forEach((arm) => { const q0 = arm.at(side * arm.r.w), q1 = arm.to(side * arm.r.w), n = Math.ceil(arm.L); for (let i = 0; i < n; i++) { const m = mix(q0, q1, (i + .5) / n); let on = false; for (let v = a; v <= b && !on; v += .4) on = gap(R.at(v), m) < .8; if (on) { let f = i / n, g = (i + 1) / n; if (arm.s < 0) [f, g] = [1 - g, 1 - f]; ((arm.r.cuts ??= {})[side * arm.s] ??= []).push([arm.f0 + f * (arm.f1 - arm.f0) - .001, arm.f0 + g * (arm.f1 - arm.f0) + .001]); } } }); return; } arms.forEach((arm, i) => { const s0 = R.s[i], s1 = R.s[i + 1], lo = Math.max(a, s0), hi = Math.min(b, s1); if (hi <= lo + .01) return; let f = (lo - s0) / (s1 - s0), g = (hi - s0) / (s1 - s0); if (arm.s < 0) [f, g] = [1 - g, 1 - f]; [f, g] = [arm.f0 + f * (arm.f1 - arm.f0), arm.f0 + g * (arm.f1 - arm.f0)]; ((arm.r.cuts ??= {})[side * arm.s] ??= []).push([f - .001, g + .001]); }); }
  // 置こうとする歩道が、つなぐ 2 本以外の道の車道にかぶらないか
  function clash(kerb, back, own) {
    const mine = new Set(own.map((a) => a.r)), pts = [...kerb, ...back, ...kerb.map((p, i) => mix(p, back[back.length - 1 - Math.round(i / (kerb.length - 1) * (back.length - 1))], .5))];
    return pts.some(([x, z]) => (near.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32)) || []).some((i) => { const r = list[i]; if (mine.has(r)) return false; const a = x - r.x, b = z - r.z, t = a * r.dx + b * r.dz; return t > 0 && t < Math.hypot(r.u - r.x, r.v - r.z) && Math.abs(a * r.dz - b * r.dx) < r.w - .35; }));
  }
  // 角で折れている外側の白線を、角の丸みに沿わせる(線を引き直すのは repaint)
  const LINE = .395, bends = [], hidden = [], avoid = [];
  function corner(cA, cB, n, half) {
    if (!cA[0].r.kind || !cB[0].r.kind) return; const inset = (a) => a.r.w - LINE, P = edge(cA, -1, inset), Q = edge(cB, 1, inset), R = run(P), S = run(Q);
    for (let a = 1; a < P.length; a++) for (let b = 1; b < Q.length; b++) {
      const m = meet(P[a - 1], P[a], Q[b - 1], Q[b]); if (!m) continue;
      const i = R.s[a - 1] + m[0] * gap(P[a - 1], P[a]), j = S.s[b - 1] + m[1] * gap(Q[b - 1], Q[b]), t = Math.min(n + LINE / Math.tan(half), R.end - i - .1, S.end - j - .1);
      if (t > .7) bends.push({ legs: [cutLine(R, i, i + t), cutLine(S, j, j + t)], t }); return;
    }
  }
  // 近すぎる点と、後戻りする点を除く(縁石がとげのように飛び出すため)
  const tidy = (line) => { const p = line.slice(); for (let i = 1; i < p.length - 1;) { const a = p[i - 1], b = p[i], c = p[i + 1]; if (gap(a, b) < .12 || gap(b, c) < .12 && i === p.length - 2 || (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) { p.splice(i, 1); if (i > 1) i--; } else i++; } return p; };
  function place(kerb, back) { kerb = tidy(kerb); back = tidy(back); const poly = [...kerb, ...back]; raise({ kerb, back, poly }); keep('walk', poly); pieces.push(poly); }

  // 自動では決められない所の、手で決めた縁石の線と歩道の外側の線
  function shape({ kerb, back, tip, pave, from = 0 }) {   // tip: アスファルトにする角の先、from: 白線を引き始める所(m)
    if (pave) fill(pave, asphalt); if (tip) { fill(tip, asphalt); keep('tip', tip); } place(kerb, back); const R = run(kerb), hit = (p) => { for (let d = 0; d <= R.end; d += .5) if (gap(R.at(d), p) < 1.3) return d > .3 && d < R.end - .3; return at(...p) === 'walk'; };
    const [x0, x1, z0, z1] = [Math.min(...kerb.map((p) => p[0])), Math.max(...kerb.map((p) => p[0])), Math.min(...kerb.map((p) => p[1])), Math.max(...kerb.map((p) => p[1]))], line = [];
    for (const r of roads) { if (Math.max(r.x, r.u) < x0 - 12 || Math.min(r.x, r.u) > x1 + 12 || Math.max(r.z, r.v) < z0 - 12 || Math.min(r.z, r.v) > z1 + 12) continue;
      for (const side of [-1, 1]) { const n = Math.ceil(Math.hypot(r.u - r.x, r.v - r.z) * 4); let on = -1; const put = (a, b) => { if (a < 16) a = 0; if (n - b < 16) b = n; ((r.cuts ??= {})[side] ??= []).push([a / n - .001, b / n + .001]); hidden.push([mix(r.a(side * (r.w - LINE)), r.b(side * (r.w - LINE)), a / n), mix(r.a(side * (r.w - LINE)), r.b(side * (r.w - LINE)), b / n)]); }; for (let i = 0; i <= n; i++) { const h = hit(mix(r.a(side * r.w), r.b(side * r.w), i / n)); if (h && on < 0) on = i; if ((!h || i === n) && on >= 0) { if (i > on) put(on, h ? i : i - 1); on = -1; } } } }
    const e = back.at(-1), way = Math.sign((e[0] - kerb[0][0]) * -(kerb[1][1] - kerb[0][1]) + (e[1] - kerb[0][1]) * (kerb[1][0] - kerb[0][0]));
    for (let d = from; d <= R.end + 1e-6; d += .5) { const p = R.at(d), a = R.at(Math.max(0, d - .6)), b = R.at(Math.min(R.end, d + .6)), l = gap(a, b), nx = (b[1] - a[1]) / l * way, nz = (a[0] - b[0]) / l * way; line.push([p[0] + nx * (LINE - .075), p[1] + nz * (LINE - .075), p[0] + nx * (LINE + .075), p[1] + nz * (LINE + .075)]); }
    for (let i = 1; i < line.length; i++) { const [a, b, c, d] = line[i - 1], [e, f, g, h] = line[i]; drape([[a, b], [c, d], [g, h], [e, f]], paint); }
  }

  return {
    plan(gate) {
      shapes.forEach(shape);   // gate(x, z): 車の出入口・横断歩道までの余裕(m。0 以下なら、かかっている)
      const room = (R, a, b) => { for (let d = a; d < b; d += .6) if (gate(...R.at(Math.min(d, R.end))) < .3) return d - .6; return b; };
      for (const list of nodes.values()) {
        if (list.length < 2) continue; const [nx, nz] = list[0].at(0); if (skip(nx, nz) || railDistance(nx, nz) < 9) continue;
        const arms = list.map((a) => ({ ...a, f: Math.atan2(a.d[1], a.d[0]) })).sort((a, b) => a.f - b.f);
        arms.forEach((A, i) => {
          const B = arms[(i + 1) % arms.length]; if (A === B || skip(nx, nz, A.r, B.r)) return; let th = B.f - A.f; if (th <= 0) th += TAU; if (arms.length === 2 && i && Math.abs(th - TAU) < 1e-6) return;
          const deg = th * 180 / Math.PI, wA = A.r.w, wB = B.r.w, kA = walkOf(A, -1), kB = walkOf(B, 1);
          if (deg < 22) return; let cA = chain(A, true), cB = chain(B, true);
          if (deg > 150 && deg < 212) { seam(A, B, Math.min(wA, wB)); if (Math.abs(wA - wB) > .3 || kA && kB && Math.abs(kA - kB) > .4) taper(cA, cB, wA, wB, kA, kB, Math.abs(deg - 180) * Math.PI / 360); return; }
          if (!corners(nx, nz)) return;   // 普通の交差点・曲がり角の角は、丸めない
          const outer = deg >= 212; if (outer && arms.length > 2) return;
          let P = edge(cA, -1, wA), Q = edge(cB, 1, wB), at = null;
          const cross = () => { const R = run(P), S = run(Q); for (let a = 1; a < P.length; a++) for (let b = 1; b < Q.length; b++) { const m = meet(P[a - 1], P[a], Q[b - 1], Q[b]); if (m) return [R.s[a - 1] + m[0] * gap(P[a - 1], P[a]), S.s[b - 1] + m[1] * gap(Q[b - 1], Q[b])]; } return null; };
          if (outer) { const m = meet(P[1], P[0], Q[1], Q[0], true); if (!m) return; const K = mix(P[1], P[0], m[0]); if (gap(K, P[0]) > 8) return; if (gap(K, P[0]) > .05) { fill(kA && kB ? [[nx, nz], P[0], K, Q[0]] : [[nx, nz], ...curve(P[0], K, Q[0], 6)], asphalt); P.unshift(K); Q.unshift(K); } at = [0, 0]; }
          else {
            at = cross();
            const tight = () => { if (!at) return true; const R = run(P), S = run(Q); return R.end - at[0] < 3.5 || S.end - at[1] < 3.5; };
            if (tight()) { const keepP = P, keepQ = Q, keepAt = at, a0 = cA, b0 = cB; cA = chain(A); cB = chain(B); P = edge(cA, -1, wide); Q = edge(cB, 1, wide); at = cross(); if (!at) { if (!keepAt) { stat.見送り++; return; } P = keepP; Q = keepQ; at = keepAt; cA = a0; cB = b0; } }
          }
          if (outer && (!kA || !kB)) return;
          const stepped = P.steps || Q.steps, R = run(P), S = run(Q), K = R.at(at[0]), a1 = R.at(at[0] + 1), b1 = S.at(at[1] + 1), dot = ((a1[0] - K[0]) * (b1[0] - K[0]) + (a1[1] - K[1]) * (b1[1] - K[1])) / (gap(a1, K) * gap(b1, K) || 1), half = Math.acos(Math.max(-1, Math.min(1, dot))) / 2;
          if (half > 1.35 || half < .15) return;
          const small = Math.min(kA || 9, kB || 9), deep = kA || kB ? Math.min(1.7, Math.max(small * .68, kA && kB && Math.max(kA, kB) > 1.5 ? .3 * (kA + kB) : 0)) : 1.2, r = outer ? Math.max(wA, wB) + 2 : Math.min(kA || kB ? (wA + wB > 8 ? 6.5 : 5) : 3.4, deep / (1 / Math.sin(half) - 1));
          let t = Math.min(r / Math.tan(half), 9, R.end - at[0] - .3, S.end - at[1] - .3);
          if (t < .7) { stat.見送り++; return; }
          const shift = P.length - cA.length - 1, arc = (n) => curve(R.at(at[0] + n), K, S.at(at[1] + n), 9), zone = (n) => { corner(cA, cB, n, half); trim(cA, -1, shift ? { s: R.s.slice(1) } : R, 0, at[0] + n); trim(cB, 1, shift ? { s: S.s.slice(1) } : S, 0, at[1] + n); };
          if (kA && kB && !stepped) {
            // 歩道の外側の線と、その角
            const E = edge(cA, -1, wA + kA), F = edge(cB, 1, wB + kB); let k2 = null;
            if (outer) { const m = meet(E[1], E[0], F[1], F[0], true); if (m) { const K2 = mix(E[1], E[0], m[0]); E.unshift(K2); F.unshift(K2); k2 = [0, 0]; } }
            else { const G = run(E), H = run(F); for (let a = 1; a < E.length && !k2; a++) for (let b = 1; b < F.length && !k2; b++) { const m = meet(E[a - 1], E[a], F[b - 1], F[b]); if (m) k2 = [G.s[a - 1] + m[0] * gap(E[a - 1], E[a]), H.s[b - 1] + m[1] * gap(F[b - 1], F[b])]; } }
            if (k2) {
              const G = run(E), H = run(F), t2 = outer ? t : Math.min(1.6, t * .5);
              for (const n of [t, t * .7, t * .45]) {
                const a = at[0] + n + OVER, b = at[1] + n + OVER; if (n < .7 || a > R.end || b > S.end) continue;
                // 縁石のはし a・b に向かい合う、外側の線の位置
                const far = (X, Y, d, e) => { const p = X.at(d), o = X.at(Math.min(X.end, d + .1)), q = X.at(d - .1), u = [o[0] - q[0], o[1] - q[1]]; let best = 0, near = 1e9; for (let c = 0; c <= Y.end; c += .1) { const v = Y.at(c), w = Math.abs((v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1]); if (gap(v, p) < e * 1.6 && w < near) { near = w; best = c; } } return near < .1 ? best : -1; };
                const ga = far(R, G, a, kA), hb = far(S, H, b, kB); if (ga < k2[0] + t2 + .1 || hb < k2[1] + t2 + .1) continue;
                if (room(R, at[0], a) < a || room(S, at[1], b) < b) continue;
                const kerb = [...cutLine(R, a, at[0] + n).slice(0, -1), ...arc(n), ...cutLine(S, at[1] + n, b).slice(1)], back = [...cutLine(H, hb, k2[1] + t2).slice(0, -1), ...curve(H.at(k2[1] + t2), G.at(k2[0]), G.at(k2[0] + t2), 6), ...cutLine(G, k2[0] + t2, ga).slice(1)];
                if (clash(kerb, back, [...cA, ...cB])) continue;
                if (!outer) { fill([K, ...arc(n)], asphalt); keep('tip', [K, ...arc(n)]); }
                place(kerb, back); zone(n); stat[outer ? '外角' : '角']++; return;
              }
            }
          }
          if (outer) { stat.見送り++; return; }
          // 横断歩道・出入口のそば、歩道が片側だけ、歩道のない道: 段差なしで、角のアスファルトだけ丸くする
          fill([K, ...arc(t)], asphalt); keep('tip', [K, ...arc(t)]); zone(t); stat.平らな角++;
        });
      }
      // 広げたアスファルトの上に、ほかの道の縁石を残さない
      function widened(ease, flat) {
        const m = flat.length >> 1, back = flat.slice().reverse(), poly = [...back.slice(m), ...ease, ...back.slice(0, m)]; keep('tip', poly);
        for (const q of new Set(poly.flatMap(([x, z]) => around(x, z)))) { const r = list[q]; if (!r.walk) continue; const n = Math.ceil(Math.hypot(r.u - r.x, r.v - r.z) * 2); for (const side of [-1, 1]) for (let i = 0; i <= n; i++) if (at(...mix(r.a(side * r.w), r.b(side * r.w), i / n)) === 'tip') ((r.cuts ??= {})[side] ??= []).push([(i - 1) / n, (i + 1) / n]); }
      }
      // ほぼまっすぐつながる 2 本の道のはしの、細いすき間(地面が線のように見える)をふさぐ
      function seam(A, B, w) {
        if (gap(A.at(-w), B.at(w)) < .02 && gap(A.at(0), B.at(0)) < .02) return; const at = (arm, v, q = Math.min(.5, arm.L)) => mix(arm.at(v), arm.to(v), q / arm.L);
        fill([at(A, 0), at(A, -w), at(B, w), at(B, 0)], asphalt); stat.すき間 = (stat.すき間 || 0) + 1;
      }
      function taper(cA, cB, wA, wB, kA, kB, turn) {
        const thick = wA > wB || wA === wB && kA > kB, [c, d, side, w, v, k, l] = thick ? [cA, cB, -1, wA, wB, kA, kB] : [cB, cA, 1, wB, wA, kB, kA], D = w - v, soft = (t) => t * t * (3 - 2 * t);
        const patch = () => { const near0 = (arm, v, q = Math.min(.3, arm.L)) => mix(arm.at(v), arm.to(v), q / arm.L); fill([near0(c[0], side * (v - .3)), near0(c[0], side * w), near0(d[0], -side * w), near0(d[0], -side * (v - .3))], asphalt); };   // 太い道のはしの、細いすき間をふさぐ
        // 腕に沿って、中心からの離れを変えながら線を引く
        const base = run(edge(c, side, w)), trace = (R, arms, sd, a, b, off) => { const out = [], n = Math.max(1, Math.ceil(Math.abs(b - a) / 1.2)); for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n, [j, f] = R.part(s), o = off(s); out.push(mix(arms[j].at(sd * o), arms[j].to(sd * o), f)); } return out; };
        if (!k || !l) {   // 歩道のない道: 細い方を広げる
          if (D < .3) return; const R = run(edge(d, -side, v)), L = Math.min(R.end - .2, 3 + D * 5); if (L < 1) return; const ease = trace(R, d, -side, 0, L, (s) => v + D * soft(1 - s / L)), flat = trace(R, d, -side, 0, L, () => v - .3);
          for (let i = 1; i < ease.length; i++) drape([flat[i - 1], ease[i - 1], ease[i], flat[i]], asphalt); patch(); widened(ease, flat); if (!k && !l) { stat.広げ++; return; } trim(d, -side, R, 0, L); stat.広げ++; return;
        }
        const cut0 = (v + l) * Math.tan(turn) + (turn > .03 ? .8 : 0), link = (p, q) => { const m = p.length > 1 && q.length > 1 && meet(p.at(-2), p.at(-1), q[1], q[0], true), K = m && gap(mix(p.at(-2), p.at(-1), m[0]), p.at(-1)) < 9 && m[0] > 0 && m[1] > 0 ? mix(p.at(-2), p.at(-1), m[0]) : mix(p.at(-1), q[0], .5); return [...p, ...curve(p.at(-1), K, q[0], 5).slice(1, -1), ...q]; };
        const R2 = run(edge(d, -side, v)); let L = Math.min(base.end - OVER - .2, Math.max(6, D * 6)); const tail = Math.min(cut0 + OVER + .4, R2.end - .1);
        L = Math.min(L, room(base, 0, L + OVER) - OVER); if (L < Math.max(2.4, D * 1.6) || tail < 1 || room(R2, 0, tail) < tail) {
          let M = Math.min(R2.end - OVER - .2, Math.max(6, D * 6)); M = Math.min(M, room(R2, 0, M + OVER) - OVER); const n0 = Math.max(.1, (w + k) * Math.tan(turn) + (turn > .03 ? .8 : 0)), t2 = Math.min(n0 + 1.2, base.end - .05); if (t2 < n0 + .2 || n0 > M * .7 || M < Math.max(2.4, D * 1.6)) { stat.見送り++; return; }
          const off = (s) => v + D * soft(Math.max(0, 1 - s / M)), wk = (s) => l + (k - l) * soft(Math.max(0, 1 - s / M)), ease = trace(R2, d, -side, 0, M, off), flat = trace(R2, d, -side, 0, M, () => v - .3), both = [link(trace(base, c, side, t2, n0, () => w), trace(R2, d, -side, n0, M + OVER, off)), link(trace(R2, d, -side, M + OVER, n0, (s) => off(s) + wk(s)), trace(base, c, side, n0, t2, () => w + k))];
          if (clash(...both, [...c, ...d])) { stat.見送り++; return; } for (let i = 1; i < ease.length; i++) drape([flat[i - 1], ease[i - 1], ease[i], flat[i]], asphalt);
          widened(ease, flat); patch();
          place(...both); trim(d, -side, R2, 0, M); stat.すり付け++; return;
        }
        const off = (s) => v + D * soft(Math.max(0, Math.min(1, s / L))), wk = (s) => l + (k - l) * soft(Math.max(0, Math.min(1, s / L)));
        if (cut0 > L * .7 || cut0 > tail - .6) { stat.見送り++; return; } const n0 = Math.max(.1, cut0), extra = w + k - v - l;
        // 歩道の外側の線も、細い道の側でなだらかに寄せる。場所がなければ、太い道の側で寄せる
        const build = (T) => { const end = T ? Math.max(tail, T) : tail, sk = !!T; return [link(trace(base, c, side, L + OVER, n0, off), trace(R2, d, -side, n0, end, () => v)), link(trace(R2, d, -side, end, n0, (s) => v + l + (sk ? extra * soft(Math.max(0, 1 - s / T)) : 0)), trace(base, c, side, n0, L + OVER, (s) => sk ? Math.max(w + k, off(s) + wk(s)) : Math.max(off(s) + wk(s), v + l + extra * soft(Math.min(1, s / Math.max(1, extra * .9)))))), end]; };
        const T = Math.min(R2.end - .3, Math.max(4, extra * 2)); let [kerb, back, end] = build(0), soften = false;
        if (extra > .5 && T > extra * 1.2 && room(R2, 0, T + .3) >= T + .3) { const q = build(T); if (!clash(q[0], q[1], [...c, ...d])) { [kerb, back, end] = q; soften = true; } }
        if (!soften && clash(kerb, back, [...c, ...d])) { stat.見送り++; return; }
        place(kerb, back); trim(c, side, base, 0, L); trim(d, -side, R2, 0, soften ? end - OVER : Math.max(.2, cut0)); stat.すり付け++; avoid.push(trace(base, c, side, L, 0, (s) => off(s) - LINE)); if (D > .3) hidden.push(trace(base, c, side, 0, L, () => w - LINE));
        if (c[0].r.kind && D > .3) { const o = trace(base, c, side, L, 0, (s) => off(s) - .32), q = trace(base, c, side, L, 0, (s) => off(s) - .47); for (let i = 1; i < o.length; i++) drape([o[i - 1], o[i], q[i], q[i - 1]], paint); }
      }
      return stat;
    },
    // 外側の白線(線分の四角形の一覧)を、丸い角に合わせて引き直す
    repaint(quads, dashes) {
      // すり付けで寄ってきた外側の線にさわる車線の破線は、描かない
      const edgeNear = ([x, z]) => avoid.some((l) => Math.abs(l[0][0] - x) < 45 && Math.abs(l[0][1] - z) < 45 && l.some((p) => gap(p, [x, z]) < 1.5));
      for (const q of dashes) if (!avoid.length || ![0, .5, 1].some((t) => edgeNear(mix(mix(q[0], q[1], .5), mix(q[2], q[3], .5), t)))) drape(q, paint);
      const near = new Map(), half = .075, at = ([x, z]) => Math.floor(x / 8) * 65536 + Math.floor(z / 8);
      const segs = quads.map((quad) => { const p = mix(quad[0], quad[1], .5), q = mix(quad[2], quad[3], .5); return { quad, p, q, L: gap(p, q), off: [] }; });
      for (const s of segs) for (let d = 0, last = null; ; d = Math.min(d + 2, s.L)) { const k = at(mix(s.p, s.q, s.L ? d / s.L : 0)); if (k !== last) { if (!near.has(k)) near.set(k, new Set()); near.get(k).add(s); last = k; } if (d >= s.L) break; }
      const scan = (leg, t, cuts, plain) => {   // この線の上に、いまの白線がどれだけあるか
          const R = run(leg), close = new Set(); for (const c of [...leg, ...Array.from({ length: Math.ceil(R.end / 4) }, (_, i) => R.at(i * 4))]) for (const i of [-8, 0, 8]) for (const j of [-8, 0, 8]) for (const s of near.get(at([c[0] + i, c[1] + j])) || []) close.add(s);
          let sum = 0; for (const s of close) {
            const u = [(s.q[0] - s.p[0]) / s.L, (s.q[1] - s.p[1]) / s.L]; let lo = 1e9, hi = -1e9;
            for (let d = 0; d <= t + .02; d += .1) { const c = R.at(d), x = c[0] - s.p[0], z = c[1] - s.p[1], e = x * u[0] + z * u[1], b = R.at(Math.max(0, d - .1)), f = R.at(d + .1), dir = Math.abs((f[0] - b[0]) * u[0] + (f[1] - b[1]) * u[1]) / (gap(f, b) || 1); if (e > -.25 && e < s.L + .25 && Math.abs(x * u[1] - z * u[0]) < .16 && dir > .9) { lo = Math.min(lo, e); hi = Math.max(hi, e); } }
            if (hi > lo) { cuts.push([s, lo - .12, hi + .001]); if (!plain && Math.min(gap(s.p, leg[0]), gap(s.q, leg[0])) < .3) { const c = cuts.at(-1); c[1] = lo - .3; c[2] = hi + .3; const T = R.at(t), e = (T[0] - s.p[0]) * u[0] + (T[1] - s.p[1]) * u[1]; if (gap(s.p, leg[0]) < .3) c[2] = Math.min(s.L, e); else c[1] = Math.max(0, e); } sum += hi - lo; }
          }
          return sum;
        };
      for (const leg of hidden) { const cuts = []; scan(leg, run(leg).end, cuts, true); for (const [s, a, b] of cuts) s.off.push([a, b]); }
      let done = 0;
      for (const { legs, t } of bends) {
        const cuts = [], covered = legs.map((leg) => scan(leg, t, cuts));
        if (Math.min(...covered) < t * .6) continue;   // もともと線がつながっていない角(横断歩道など)は、そのまま
        for (const [s, a, b] of cuts) s.off.push([a, b]);
        const c = curve(legs[0].at(-1), legs[0][0], legs[1].at(-1), 9), side = c.map((p, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = gap(a, b); return [(b[1] - a[1]) / l * half, (a[0] - b[0]) / l * half]; });
        for (let i = 1; i < c.length; i++) drape([[c[i - 1][0] - side[i - 1][0], c[i - 1][1] - side[i - 1][1]], [c[i - 1][0] + side[i - 1][0], c[i - 1][1] + side[i - 1][1]], [c[i][0] + side[i][0], c[i][1] + side[i][1]], [c[i][0] - side[i][0], c[i][1] - side[i][1]]], paint);
        done++;
      }
      for (const { quad, L, off } of segs) {
        let from = 0; const part = (a, b) => { if (b - a > .05) drape([mix(quad[0], quad[3], a / L), mix(quad[1], quad[2], a / L), mix(quad[1], quad[2], b / L), mix(quad[0], quad[3], b / L)], paint); };
        if (!off.length) { drape(quad, paint); continue; }
        for (const [a, b] of off.sort((x, y) => x[0] - y[0])) { part(from, Math.min(a, L)); from = Math.max(from, b); } part(from, L);
      }
      return done;
    },
    // その場所が 'walk'(丸みの歩道の上)か 'tip'(アスファルトにした角の先)か
    at,
    // 角の先に立つ物を、丸みの外(歩道の上)へ下げた位置
    back(x, z) {
      for (const { poly, list } of cells.get(cell(x, z)) || []) {
        if (list !== 'tip' || at(x, z) !== 'tip') continue; const [kx, kz] = poly[0], [mx, mz] = poly[poly.length >> 1], l = Math.hypot(mx - kx, mz - kz) || 1; let u = x, v = z;
        for (let i = 0; i < 24 && at(u, v) === 'tip'; i++) { u += (mx - kx) / l * .1; v += (mz - kz) / l * .1; }
        if (at(u, v) !== 'tip') return [u + (mx - kx) / l * .45, v + (mz - kz) / l * .45];
      }
      return [x, z];
    },
  };
  function at(x, z) {
      for (const { poly, list } of cells.get(cell(x, z)) || []) { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) hit = !hit; } if (hit) return list; }
    return null;
  }
}
