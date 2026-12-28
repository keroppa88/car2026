// TOKYO: 自車のまわりに現れて、車線にそって走る車。赤信号で止まり、前の車・自車・駐車の車にぶつからないように止まる。
// 車線と停止線は map/nihonbashi-traffic.json(tools/tokyo_tidy/traffic.py)。ここは動きだけ(描くのは tokyo-life.js)。
const PI2 = Math.PI * 2, wrap = (a) => a - PI2 * Math.round(a / PI2), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function loadNet(segs) {
  const net = segs.map(([v, lanes, next, ways = []]) => ({ v, next, ways, lanes: lanes.map(([c, st, role = 0]) => {
    const p = [], s = [0], stops = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i + 1]]);
    for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    for (let i = 0; i < st.length; i += 2) stops.push([st[i], st[i + 1]]);
    return { p, s, L: s[s.length - 1], stops, v, role };
  }) }));
  net.forEach((g, id) => g.lanes.forEach((l, k) => { l.seg = g; l.k = k; l.id = id; }));
  return net;
}
function on(l, s, o) {   // 車線の上の点と向き
  const S = l.s; let i = 1; while (i < S.length - 1 && S[i] < s) i++;
  const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i], d = S[i] - S[i - 1] || 1, t = clamp((s - S[i - 1]) / d, 0, 1);
  o.x = ax + (bx - ax) * t; o.z = az + (bz - az) * t; o.dx = (bx - ax) / d; o.dz = (bz - az) / d; return o;
}
// 角: 入る車線と出る車線の交わる所まで詰める(交差点の真ん中まで行ってから曲がり直さないように)
const joints = new Map();
function joint(a, b) {
  const key = a.id * 64 + a.k + ',' + (b.id * 64 + b.k); let j = joints.get(key); if (j) return j;
  const A = on(a, a.L, {}), B = on(b, 0, {}), det = A.dx * B.dz - A.dz * B.dx; j = [a.L, 0];
  if (Math.abs(det) > .42) {
    const X = B.x - A.x, Z = B.z - A.z, u = (X * B.dz - Z * B.dx) / det, w = (X * A.dz - Z * A.dx) / det;   // A + u·a = B + w·b
    if (u < 3 && w > -3) j = [clamp(a.L + u, a.L * .25, a.L), clamp(w, 0, b.L * .75)];
  }
  joints.set(key, j); return j;
}

export function createTraffic(net, { count = 28, signal = () => 0, random = Math.random, parked = () => [] } = {}) {
  const CELL = 60, cells = new Map(), key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL), q = {}, w = {};
  for (const g of net) for (const l of g.lanes) for (let s = Math.min(4, l.L / 2); s < l.L; s += 12) { on(l, s, q); const k = key(q.x, q.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([l, s, q.x, q.z]); }
  const cars = Array.from({ length: count }, (_, id) => ({ id, placed: false, x: 0, y: .04, z: 0, heading: 0, v: 0, halfL: 2.2, halfW: .9, paint: id, wait: 0, brake: false }));
  const pickNext = (l) => {   // 次の道: まっすぐが多め。左折は左はし、右折は右はしの車線から
    const o = l.seg.next, n = l.seg.lanes.length; if (!o.length) return null;
    const ok = o.filter(([, a]) => (a > .5 ? l.k === 0 : a < -.5 ? l.k === n - 1 : true)), list = ok.length ? ok : o;
    const wt = list.map(([, a]) => (Math.abs(a) < .5 ? 5 : Math.abs(a) > 1.9 ? .15 : 1.1)); let r = random() * wt.reduce((a, b) => a + b, 0), i = 0; while (i < wt.length - 1 && (r -= wt[i]) > 0) i++;
    const [id, a] = list[i], T = net[id].lanes, m = T.length;
    if (a > .5) return T[0]; if (a < -.5) return T[m - 1];
    const e = on(l, l.L, {}); let best = T[0], bd = Infinity; for (const c of T) { on(c, 0, w); const d = Math.abs((w.x - e.x) * e.dz - (w.z - e.z) * e.dx); if (d < bd) { bd = d; best = c; } } return best;   // まっすぐ: 正面の車線へ
  };
  // 信号のある交差点: 車線の役割(1 左折 2 直進 4 右折)の中から行き先を決め、その道すじを入れる
  const choose = (l) => { const w = l.seg.ways.filter(([k]) => k & l.role); if (!w.length) return null; const g = w.map(([k]) => (k === 2 ? 6 : k === 1 ? 1.3 : l.role === 4 ? 6 : 1)); let r = random() * g.reduce((a, b) => a + b, 0), i = 0; while (i < g.length - 1 && (r -= g[i]) > 0) i++; return w[i]; };
  const lay = (path) => {   // いまの最後の車線から先へ、決めた道すじの車線を並べる
    const l = path[path.length - 1], w = l.stops.length ? choose(l) : null; if (!w) return false; let at = l;
    for (const id of w[1]) { const nx = at.seg.next.find(([q]) => q === id); if (!nx) return at !== l; const T = net[id].lanes, a = nx[1]; let to; if (a > .5) to = T[0]; else if (a < -.5) to = T[T.length - 1]; else { const e = on(at, at.L, {}); let bd = Infinity; for (const c of T) { on(c, 0, {}); const h = on(c, 0, {}), d = Math.abs((h.x - e.x) * e.dz - (h.z - e.z) * e.dx); if (d < bd) { bd = d; to = c; } } } to.way = 0; path.push(to); at = to; }
    return true;
  };
  const plan = (c) => {  while (c.path.length < 5) { if (lay(c.path)) continue; const n = pickNext(c.path[c.path.length - 1]); if (!n) return false; c.path.push(n); } return true; };
  // 道すじの上の、いまから d 先
  function ahead(c, d, o) {
    let k = 0, s = c.s; for (;;) {
      const l = c.path[k], n = c.path[k + 1], end = n ? joint(l, n)[0] : l.L;
      if (s + d <= end || !n) { on(l, Math.min(s + d, end), o); o.k = k; return o; }
      d -= Math.max(0, end - s); s = joint(l, n)[1]; k++;
    }
  }
  const near = [], P = Array.from({ length: 14 }, () => ({}));
  function spawn(c, pl, first) {
    const f = [Math.sin(pl.heading), Math.cos(pl.heading)], lead = first ? 0 : Math.min(110, pl.v * 5), cx = pl.x + f[0] * lead, cz = pl.z + f[1] * lead;
    for (let n = 0; n < 14; n++) {
      const mine = n < 9 && random() < .8, a = random() * PI2, r = first ? 25 + random() * 190 : 70 + random() * 200;   // 多くは、いま走っている道の前と後ろに出す
      const t = first ? (random() < .7 ? 24 + random() * 230 : -24 - random() * 110) : random() < .72 ? 192 + random() * 120 : -62 - random() * 90, X = mine ? pl.x + f[0] * t : cx + Math.sin(a) * r, Z = mine ? pl.z + f[1] * t : cz + Math.cos(a) * r;
      let list = cells.get(key(X, Z)); if (!list) continue; if (mine) { list = list.filter((o) => Math.abs((o[2] - pl.x) * f[1] - (o[3] - pl.z) * f[0]) < 20); if (!list.length) continue; }
      const [l, s, x, z] = list[Math.floor(random() * list.length)], dx = x - pl.x, dz = z - pl.z, d = Math.hypot(dx, dz), front = (dx * f[0] + dz * f[1]) / (d || 1);
      if (d > 330 || d < (first ? 22 : front > .5 ? 190 : front > -.2 ? 110 : 60)) continue;   // 目の前に急に出さない
      if (l.stops.some(([q0]) => s > q0 && s < q0 + 30) || s > l.L - 1) continue;
      if (cars.some((o) => o.placed && (o.x - x) ** 2 + (o.z - z) ** 2 < 15 * 15) || parked(x, z, 4).length) continue;
      c.path = [l]; if (!plan(c)) continue; on(l, s, q);
      c.s = s; c.x = q.x; c.z = q.z; c.heading = Math.atan2(q.dx, q.dz); c.pace = .82 + random() * .33; c.v = l.v * c.pace * .8; c.placed = true; c.wait = 0; c.ghost = 0; c.by = null; c.paint = Math.floor(random() * 1000); return true;
    }
    return false;
  }
  let started = false, clock = 0; const stat = { spawned: 0, stuck: 0, dead: 0 };
  function step(c, dt, all, pl) {
    let l = c.path[0]; const look = Math.max(4.5, c.v * .6);
    // この先の曲がりと、通る所
    const D = 9 + c.v * 2.1, m = Math.min(P.length, Math.ceil(D / 3.2)); for (let i = 0; i < m; i++) ahead(c, 1 + (i + 1) * 3.2, P[i]);
    let bend = 0, first = 99; for (let i = 0; i < m; i++) { const a = Math.abs(wrap(Math.atan2(P[i].dx, P[i].dz) - c.heading)); if (a > .45 && first === 99) first = 1 + (i + 1) * 3.2; if (i < 8) bend = Math.max(bend, a); }
    let goal = l.v * c.pace; if (bend > .3) goal = Math.min(goal, bend > .9 ? 4.8 : bend > .55 ? 6.5 : 9.5);
    // 信号: 停止線までの道のり
    let room = Infinity; { let base = -c.s, k = 0; for (; k < 3 && base < 55; k++) { const p = c.path[k], n = c.path[k + 1], [end, from] = n ? joint(p, n) : [p.L, 0]; for (const [at, ph] of p.stops) { const d = base + at - 2.3; if (d < -1.5 || at > end + .5) continue; const st = signal(ph); let no = st === 2 || (st === 1 && d > c.v * c.v / 7); if (st === 3) { let a = 0; const h = on(p, Math.min(p.L, at), w), h0 = Math.atan2(h.dx, h.dz); for (let i = k + 1; i < Math.min(c.path.length, k + 5) && a > -.75; i++) { const L2 = c.path[i]; if (L2.L < 13) continue; on(L2, Math.min(L2.L, 8), w); a = wrap(Math.atan2(w.dx, w.dz) - h0); } no = a > -.75; }   // 矢印の間は、右折する車だけ進む
      if (no) room = Math.min(room, d); } base += end - from; } }
    const red = room < 60;
    // 前の車・自車・駐車の車
    c.by = null; let gap = Infinity, gv = 0;
    if (!(c.ghost > 0)) for (const o of all) {
      if (o === c || (o.x - c.x) ** 2 + (o.z - c.z) ** 2 > (D + 7) ** 2) continue;
      if (o.by === c && c.id < o.id && o.v < .6) continue;   // おたがいに待ち合ったら、番号の小さい方が先に行く
      const hx = Math.sin(o.heading), hz = Math.cos(o.heading), same = hx * Math.sin(c.heading) + hz * Math.cos(c.heading);
      if (same > .5 && (o.x - c.x) * Math.sin(c.heading) + (o.z - c.z) * Math.cos(c.heading) < 0) continue;   // うしろの車
      for (let i = 0; i < m; i++) {
        const p = P[i], rx = p.x - o.x, rz = p.z - o.z, lo = Math.abs(rx * hx + rz * hz), la = Math.abs(rx * hz - rz * hx); let hit = lo < o.halfL + .9 && la < o.halfW + 1.05;
        if (!hit && same < -.3 && o.v > 2 && bend > .5 && first < 99 && 1 + (i + 1) * 3.2 > first - 5) { const f = rx * hx + rz * hz; hit = f > 0 && f < o.v * 2.6 + 3 && la < 2; }   // 右折: 対向車が来ていたら待つ
        if (hit) { const d = 1 + (i + 1) * 3.2 - 2.4 - 2.4; if (d < gap) { gap = d; gv = Math.max(0, same) * o.v; c.by = o; } break; }
      }
    }
    // 止まっている物(自車・駐車)で進めない時は、空いている隣の車線へ
    if (c.by && (c.by.still || c.by.player) && c.v < 2 && !red && (c.wait += dt) > 1.6) {
      for (const k of [l.k + 1, l.k - 1]) { const n = l.seg.lanes[k]; if (!n || c.s > l.L - 10) continue; on(n, Math.min(n.L, c.s), q); if (all.some((o) => o !== c && (o.x - q.x) ** 2 + (o.z - q.z) ** 2 < 81)) continue; c.path = [n]; plan(c); c.wait = 0; break; }
    }
    if (l.role === 4 && l.stops.length && c.hop !== l) { const left = l.stops[l.stops.length - 1][0] - c.s; if (c.sure !== l) { c.sure = l; c.want = random() < .62; } if (!c.want || left < 26) c.hop = l;
      else if (c.v > 3) { const n = l.seg.lanes[l.k - 1]; if (n) { on(n, Math.min(n.L, c.s), q); if (!all.some((o) => o !== c && (o.x - q.x) ** 2 + (o.z - q.z) ** 2 < 130)) { c.path = [n]; plan(c); c.hop = l; } } } }
    const brake = (d, v) => Math.sqrt(Math.max(0, v * v + 2 * 3.4 * Math.max(0, d - 1.2)));
    let want = goal; if (red) want = Math.min(want, room < .4 ? 0 : brake(room + 1, 0)); if (gap < Infinity) want = Math.min(want, gap < 1.6 ? gv * .7 : brake(gap, gv));
    c.v = Math.max(0, c.v + clamp(want - c.v, -7.5 * dt, 2.3 * dt)); if (want < .05 && c.v < .25) c.v = 0; c.brake = want < c.v - .4 || c.v < .3;
    // 長く動けない車は、見えない所なら出し直し、そうでなければ少しの間すり抜ける
    if (c.v < .3 && !red && c.by && !c.by.player) c.jam = (c.jam || 0) + dt; else if (c.v > 2) c.jam = 0;
    if (c.jam > 9 && !c.by?.red) { stat.stuck++; c.jam = 0; if (Math.hypot(c.x - pl.x, c.z - pl.z) > 60) { c.placed = false; return; } c.ghost = 3; } c.ghost = Math.max(0, (c.ghost || 0) - dt); c.red = red || !!c.by?.red;
    // 進む: 少し先を見てハンドルを切る
    ahead(c, look, q); const a = wrap(Math.atan2(q.x - c.x, q.z - c.z) - c.heading), dist = Math.max(3, Math.hypot(q.x - c.x, q.z - c.z)), k = clamp(2 * Math.sin(clamp(a, -1.4, 1.4)) / dist, -.21, .21);
    c.heading = wrap(c.heading + k * c.v * dt); const fx = Math.sin(c.heading), fz = Math.cos(c.heading); c.x += fx * c.v * dt; c.z += fz * c.v * dt;
    on(l, c.s, q); c.s += Math.max(c.v * dt * .25, clamp((c.x - q.x) * q.dx + (c.z - q.z) * q.dz, 0, c.v * dt * 2.2));
    for (let n = 0; n < 4; n++) { const [end, from] = joint(c.path[0], c.path[1]); if (c.s < end - .01) break; c.s = from + Math.max(0, c.s - end); c.path.shift(); if (!plan(c)) { c.placed = false; stat.dead++; return; } }
    ahead(c, 0, q); c.off = Math.hypot(q.x - c.x, q.z - c.z); if (c.off > 9) { c.placed = false; stat.dead++; }
  }
  const lines = new Map(); for (const g of net) for (const l of g.lanes) for (const [s, code] of l.stops) { const o = on(l, s, {}); o.code = code; const k = key(o.x, o.z); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(o); }
  const me = { x: 0, z: 0, heading: 0, v: 0, halfL: 2.3, halfW: .95, player: true, id: -1 }, walker = { x: 0, z: 0, heading: 0, v: 0, halfL: .5, halfW: .5, player: true, id: -2 };
  return {
    cars, stat,
    // foot: 車を降りて歩いている人(位置)。その時は、人のまわりに車を出し、車は人の前で止まる
    update(dt, player, foot = null) {
      dt = Math.min(dt, .1); const hub = foot ? walker : me; if (foot) { walker.x = foot.x; walker.z = foot.z; } me.x = player.pos.x; me.z = player.pos.z; me.heading = player.heading; me.v = Math.hypot(player.vel.x, player.vel.z);
      for (const c of cars) if (c.placed) { const dx = c.x - hub.x, dz = c.z - hub.z, d = Math.hypot(dx, dz); if (d > 350 || (d > 210 && dx * Math.sin(hub.heading) + dz * Math.cos(hub.heading) < -.5 * d && hub.v > 3)) c.placed = false; }
      if (!started) { for (const c of cars) if (!c.placed) spawn(c, hub, true); started = true; }
      else if ((clock -= dt) <= 0) { clock = .12; const c = cars.find((o) => !o.placed); if (c && spawn(c, hub, false)) stat.spawned++; }
      const live = cars.filter((c) => c.placed);
      for (const c of live) for (const o of live) if (o.id > c.id && c.placed && o.placed && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < 5 && (c.x - hub.x) ** 2 + (c.z - hub.z) ** 2 > 45 * 45) o.placed = false;   // 重なった車は片方を消す
      for (const c of live) { if (!c.placed) continue; near.length = 0; if (foot) near.push(walker); near.push(me, ...live.filter((o) => o.placed), ...parked(c.x, c.z, 32)); step(c, dt, near, hub); }
    },
    reset() { started = false; for (const c of cars) c.placed = false; },
    // 自動運転の自車が、前の車に追いついた時の速さの上限(m/s)
    cap(player) {
      const fx = Math.sin(player.heading), fz = Math.cos(player.heading), v = Math.hypot(player.vel.x, player.vel.z); let out = Infinity;
      for (const c of cars) if (c.placed) { const dx = c.x - player.pos.x, dz = c.z - player.pos.z, f = dx * fx + dz * fz, r = Math.abs(dx * fz - dz * fx); if (f < 2 || f > 12 + v * 2.2 || r > 1.7) continue; const same = Math.max(0, Math.sin(c.heading) * fx + Math.cos(c.heading) * fz); out = Math.min(out, f < 9.5 ? c.v * same * .8 : Math.sqrt((c.v * same) ** 2 + 2 * 3.2 * (f - 9.5))); }
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of lines.get(key(player.pos.x + i * CELL, player.pos.z + j * CELL)) || []) {   // 赤信号の停止線
        const dx = o.x - player.pos.x, dz = o.z - player.pos.z, f = dx * fx + dz * fz; if (f < 1 || f > 58 || Math.abs(dx * fz - dz * fx) > 1.9 || o.dx * fx + o.dz * fz < .85) continue; const st = signal(o.code); if (st === 0 || st === 1 && f < v * v / 6.5 + 2) continue; out = Math.min(out, f < 3.2 ? 0 : Math.sqrt(2 * 3 * (f - 3)));
      }
      return out;
    },
  };
}
