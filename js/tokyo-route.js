// TOKYO の自動運転(Y): いまの場所から、道をたどって周回の道すじに入るまでの道のり
const left = (a, b, d) => { const x = b[0] - a[0], z = b[1] - a[1], L = Math.hypot(x, z) || 1; return [z / L * d, -x / L * d]; };   // 進む向きの左
export function routeToLoop(roads, loop, x, z, heading) {
  const n = loop.length, key = (p) => Math.round(p[0] * 4) + ',' + Math.round(p[1] * 4), hx = Math.sin(heading), hz = Math.cos(heading);
  const onLoop = (px, pz, dx, dz, far) => {   // 周回の道すじの上で、向きも合う所の番号
    let best = -1, bd = far * far; for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((px - a.x) * ex + (pz - a.z) * ez) / L2)), d = (a.x + ex * u - px) ** 2 + (a.z + ez * u - pz) ** 2; if (d < bd && (ex * dx + ez * dz) / Math.sqrt(L2) > .7) { bd = d; best = i; } } return best;
  };
  if (onLoop(x, z, hx, hz, 14) >= 0) return null;   // もうコースの上にいる
  const links = new Map(), add = (a, b, r) => { const k = key(a); if (!links.has(k)) links.set(k, []); links.get(k).push([b, r]); };
  const starts = [];
  for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1]; add(a, b, r); add(b, a, r.oneway ? { ...r, wrong: true } : r);
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L / L)), d = Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z), f = (dx * hx + dz * hz) / L;
    for (const s of [1, -1]) { const cost = d * 3 + (1 - f * s) * 14 + (r.kind === 'service' ? 12 : 0) + (s < 0 && r.oneway ? 150 : 0); if (cost < 700) starts.push({ c: cost, r, b: s > 0 ? b : a, p: [a[0] + dx * u, a[1] + dz * u] }); }
  }
  starts.sort((a, b) => a.c - b.c); if (!starts.length) return null;
  // 道のりの短い順に広げる(急な折り返しはしない、細い道は遠回りあつかい、逆走はほかに道がない時だけ)
  const heap = [], push = (o) => { let i = heap.push(o) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].c <= o.c) break; heap[i] = heap[p]; i = p; } heap[i] = o; }, pop = () => { const top = heap[0], o = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].c < heap[c].c) c++; if (heap[c].c >= o.c) break; heap[i] = heap[c]; i = c; } heap[i] = o; } return top; };
  const done = new Set(); for (const q of starts.slice(0, 24)) push({ c: (q.c - starts[0].c) * 6, a: q.p, b: q.b, r: q.r, prev: null }); let end = null, join = -1;
  while (heap.length) {
    const s = pop(), k = key(s.a) + '>' + key(s.b); if (done.has(k)) continue; done.add(k);
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1, j = onLoop(s.b[0], s.b[1], dx / L, dz / L, 9); if (j >= 0) { end = s; join = j; break; }
    for (const [q, r] of links.get(key(s.b)) || []) { const ex = q[0] - s.b[0], ez = q[1] - s.b[1], E = Math.hypot(ex, ez) || 1, turn = (dx * ex + dz * ez) / L / E; if (turn < -.8) continue; push({ c: s.c + E * (r.kind === 'service' ? 3 : 1) + (turn < .7 ? 25 : 0) + (r.wrong ? 200 + E * 6 : 0), a: s.b, b: q, r, prev: s }); }
  }
  if (!end) return null;
  const line = []; for (let s = end; s; s = s.prev) { const [ox, oz] = s.r.oneway ? [0, 0] : left(s.a, s.b, Math.min(3.2, Math.max(1.2, (s.r.lanes || 1) * .8))); line.unshift({ x: s.a[0] + ox, z: s.a[1] + oz }, { x: s.b[0] + ox, z: s.b[1] + oz }); }
  const pts = []; for (const p of line) { const q = pts[pts.length - 1]; if (q && Math.hypot(p.x - q.x, p.z - q.z) < 1.5) continue; if (q) { const L = Math.hypot(p.x - q.x, p.z - q.z); for (let d = 8; d < L - 4; d += 8) pts.push({ x: q.x + (p.x - q.x) * d / L, z: q.z + (p.z - q.z) * d / L }); } pts.push(p); }
  const enter = pts.length; for (let i = 1; i <= n; i++) pts.push(loop[(join + i) % n]); pts.enter = enter; return pts;   // enter: ここから先は周回
}
