// TOKYO・湘南の地図(Q)。街のデータから、明るい色の地図を 1 枚描く(立体を真上から描くより軽く、道が見やすい)
export function drawTokyoMap(d, f, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), s = W / (f.x1 - f.x0), X = (x) => (x - f.x0) * s, Y = (z) => (z - f.z0) * s;
  const ring = (r) => { r.forEach(([x, z], i) => i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))); g.closePath(); }, fill = (list, col, pick) => { g.fillStyle = col; for (const q of list || []) { g.beginPath(); ring(pick ? pick(q) : q.o); for (const h of q.h?.length && Array.isArray(q.h) ? q.h : []) ring(h); g.fill('evenodd'); } };
  const line = (P, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); P.forEach((p, i) => { const x = X(p[0]), y = Y(p[p.length - 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
  g.fillStyle = '#efece6'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
  fill(d.parks, '#c5e0b0'); fill(d.woods, '#b3d69c'); fill(d.water, '#a5cfe8'); if (!d.palace?.length) { fill(d.beaches, '#f0e0b0'); fill(d.lawns, '#c5e0b0'); } for (const r of d.rivers || []) line(r.pts, Math.max(2, r.w * s), '#a5cfe8');
  g.fillStyle = '#d9d4cb'; for (const b of d.buildings) { if (b.own && b.p.length < 4) continue; g.beginPath(); ring(b.p); g.fill(); }
  const big = /^(trunk|primary|secondary)$/, mid = /^tertiary/, kind = (r) => r.kind.replace('_link', ''), roads = d.roads.filter((r) => r.pts.length > 1), M = roads.filter((r) => big.test(kind(r))), N = roads.filter((r) => mid.test(kind(r))), S = roads.filter((r) => !big.test(kind(r)) && !mid.test(kind(r)));
  for (const r of S) line(r.pts, 2.2, '#ffffff'); for (const r of N) line(r.pts, 4.6, '#cfc8bb'); for (const r of N) line(r.pts, 3.4, '#ffffff'); for (const r of M) line(r.pts, 8, '#d8a94a'); for (const r of M) line(r.pts, 6, '#ffe08a');
  for (const r of d.rails || []) if (r.pts?.length > 1) line(r.pts, 1.6, '#8c8f96');
  for (const h of d.highways || []) line(h.p, 5, '#4f9d78'); for (const h of d.highways || []) line(h.p, 3, '#8ccfa9');
  return c;
}
