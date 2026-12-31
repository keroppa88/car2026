// 日本銀行: 本館(石造り、緑の銅屋根とドーム、コの字の棟と中庭、門のある塀)を作り込む。新館と奥の旧館は 3D 都市モデルの形のまま、色と窓を写真に合わせる
import * as T from '../lib/three.module.js';
import { sculpt, stone, frame } from './tokyo-palace.js?v=5';
const O = [138.7, -1121], V = [.9433, -.332];   // ローカル x = 東, z = 南
const loc = (x, z) => [(x - O[0]) * V[0] + (z - O[1]) * V[1], -(x - O[0]) * V[1] + (z - O[1]) * V[0]];
export function planBoj(lm) {
  const L = lm?.landmarks.find((q) => q.label === '日本銀行本店本館'); if (!L) return false; L.own = true;
  const part = { tower: { walls: [], roofs: [] }, old: { walls: [], roofs: [] } };
  for (const k of ['walls', 'roofs']) for (let i = 0, A = L[k]; i + 8 < A.length; i += 9) {
    const [a, b] = loc((A[i] + A[i + 3] + A[i + 6]) / 3, (A[i + 2] + A[i + 5] + A[i + 8]) / 3), y = (A[i + 1] + A[i + 4] + A[i + 7]) / 3;
    if (b > -31 && b < 36 && a < 33.4 && !(b < -29.7 && a > 19.5 && a < 24.5) || a >= 33.4 && b > -27.8 && b < 36 && a < (b < -2.6 ? 41.2 : 42.6)) continue;   // 本館とつなぎの所は自分で描く
    const t = b < -27.8 && (a < 44.5 || y < 11.9 && a < 60 && b < -45) ? part.tower : part.old; for (let q = 0; q < 9; q++) t[k].push(A[i + q]);
  }
  const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => [O[0] + V[0] * a - V[1] * b, O[1] + V[1] * a + V[0] * b]);   // 低い塀の当たり
  lm.landmarks.push({ label: '日銀 新館', style: 0, color: '#e6e4dd', roofColor: '#a9a9a4', fp: [box(-35.8, -33.2, -33.5, 38.8), box(-35.8, -17.2, 36.2, 38.8)], ...part.tower }, { label: '日銀 旧館', style: 6, color: '#b0a48e', roofColor: '#5f9f86', fp: [], ...part.old });
  return true;
}
export function buildBoj(city) {
  const base = frame(O[0], O[1], V[0], V[1]), lit = [], H = 19.6, STONE = 0x8d8472, PALE = 0x9d9483, DEEP = 0x7f7665, COPPER = 0x63ab92, EDGE = 0x4f927b;
  const sheet = (w, h, draw, wrap) => { const make = (night) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'); draw(q, night); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = T.RepeatWrapping; return t; }; const m = new T.MeshLambertMaterial({ map: make(false), emissiveMap: make(true), emissive: 0xffffff, emissiveIntensity: 0, side: T.DoubleSide }); lit.push(m); return m; };
  // 壁の柄(窓 1 列ぶん 4.4m、高さ 19.6m)
  const facade = sheet(256, 1024, (q, night) => {
    const Y = (m) => 1024 - m / H * 1024, R = (x, y0, w, y1, c) => { q.fillStyle = c; q.fillRect(x, Y(y1), w, (y1 - y0) / H * 1024); }, g = q.createLinearGradient(0, 1024, 0, 0); for (const [t, c] of night ? [[0, '#30281c'], [.4, '#14110c'], [1, '#0a0907']] : [[0, '#7f7768'], [.38, '#8f8776'], [1, '#968e7d']]) g.addColorStop(t, c); q.fillStyle = g; q.fillRect(0, 0, 256, 1024);
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, joint = night ? 'rgba(0,0,0,.5)' : 'rgba(62,54,42,.62)';
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { q.fillStyle = `rgba(${rnd() < .5 ? '40,34,24' : '235,225,205'},${.04 + rnd() * .10})`; q.fillRect(j * 64 - (i % 2) * 32, Y((i + 1) * .6), 64, .6 / H * 1024); } q.fillStyle = joint; for (let i = 0; i <= 12; i++) { q.fillRect(0, Y(i * .6), 256, 3.4); for (let j = 0; j < 4; j++) q.fillRect(j * 64 + (i % 2) * 32, Y((i + 1) * .6), 3, .6 / H * 1024); }
    q.fillStyle = night ? 'rgba(0,0,0,.3)' : 'rgba(62,54,42,.28)'; for (let y = 8.6; y < 18.6; y += .55) q.fillRect(0, Y(y), 256, 1.5);
    const pane = night ? '#1b1a18' : '#2f3538', warm = '#c89a52', frameC = night ? '#241e15' : '#c2b8a3';
    R(74, 1.7, 108, 5.4, frameC); R(84, 1.9, 88, 5.2, pane); q.fillStyle = night ? '#0a0a0a' : '#15181a'; for (let i = 0; i < 9; i++) q.fillRect(86 + i * 10, Y(5.2), 2.5, 3.3 / H * 1024); for (let y = 2.3; y < 5.2; y += .55) q.fillRect(84, Y(y), 88, 2.5);   // 1 階: 鉄格子の窓
    R(0, 6.7, 256, 7.5, night ? '#221c13' : '#b8ae99'); R(0, 6.55, 256, 6.75, night ? '#000' : '#6c6352');
    R(70, 8.7, 116, 12.6, frameC); R(84, 8.9, 88, 12.3, night ? warm : pane); q.fillStyle = frameC; q.fillRect(126, Y(12.3), 4, 3.4 / H * 1024); q.fillRect(84, Y(11.2), 88, 4); R(62, 12.6, 132, 12.9, frameC); q.beginPath(); q.moveTo(58, Y(12.9)); q.lineTo(128, Y(13.75)); q.lineTo(198, Y(12.9)); q.fill();   // 2 階: 三角の飾りの付いた窓
    R(80, 14.7, 96, 17.1, frameC); R(88, 14.9, 80, 16.9, night ? '#3a2c18' : pane); q.fillStyle = frameC; q.fillRect(126, Y(16.9), 4, 2 / H * 1024); R(0, 17.7, 256, 18.2, night ? '#1c1710' : '#b8ae99'); R(0, 18.2, 256, 18.32, night ? '#000' : '#6c6352');
  }, true);
  const art = sheet(1024, 512, (q, night) => {   // 門・手すり・ペディメント
    q.fillStyle = night ? '#000' : '#8f8675'; q.fillRect(0, 0, 1024, 512); const st = night ? '#2a2318' : '#928a78', dk = night ? '#120f0a' : '#6c6352', door = night ? '#26262c' : '#8f8f9c';
    const gate = (x, w, r) => { q.fillStyle = st; q.fillRect(x, 0, w, 300); const c = x + w / 2; q.strokeStyle = dk; q.lineWidth = 3; for (let y = 24; y < 300; y += 25) { q.beginPath(); q.moveTo(x, y); q.lineTo(x + w, y); q.stroke(); } q.fillStyle = night ? '#3a3020' : '#beb49f'; q.beginPath(); q.arc(c, 300 - 178, r + 26, Math.PI, 0); q.lineTo(c + r + 26, 300); q.lineTo(c - r - 26, 300); q.fill(); for (let k = 0; k <= 9; k++) { const a = Math.PI + k * Math.PI / 9; q.beginPath(); q.moveTo(c + Math.cos(a) * r, 122 + Math.sin(a) * r); q.lineTo(c + Math.cos(a) * (r + 26), 122 + Math.sin(a) * (r + 26)); q.stroke(); } q.fillStyle = door; q.beginPath(); q.arc(c, 122, r, Math.PI, 0); q.lineTo(c + r, 300); q.lineTo(c - r, 300); q.fill(); q.strokeStyle = night ? '#111' : '#6b6b77'; q.lineWidth = 3; q.beginPath(); q.moveTo(c, 122 - r); q.lineTo(c, 300); q.stroke(); for (const s of [-1, 1]) for (const y of [118, 180, 242]) q.strokeRect(c + (s > 0 ? 8 : -r + 8), y, r - 16, 50); };
    gate(0, 256, 76); gate(262, 160, 42);
    q.fillStyle = st; q.fillRect(430, 0, 300, 300); q.strokeStyle = dk; q.lineWidth = 3; for (let i = 0; i < 12; i++) { q.beginPath(); q.moveTo(430, i * 25); q.lineTo(730, i * 25); q.stroke(); for (let j = 0; j < 5; j++) { q.beginPath(); q.moveTo(430 + j * 75 + (i % 2) * 37, i * 25); q.lineTo(430 + j * 75 + (i % 2) * 37, i * 25 + 25); q.stroke(); } } q.fillStyle = night ? '#1a1712' : '#2f3538'; q.fillRect(565, 60, 30, 56);   // 塀(小さな窓)
    q.fillStyle = night ? '#0c1512' : '#63ab92'; q.fillRect(740, 0, 280, 60); q.fillStyle = night ? '#050807' : '#2f6654'; for (let i = 0; i < 14; i++) q.fillRect(748 + i * 20, 14, 9, 34);   // 緑の手すり
    q.fillStyle = night ? '#1c1710' : '#b2a892'; q.fillRect(740, 70, 280, 60); q.fillStyle = night ? '#080705' : '#4c4538'; for (let i = 0; i < 14; i++) q.fillRect(748 + i * 20, 84, 9, 34);   // 石の手すり
    q.fillStyle = night ? '#2a2318' : '#b8ae99'; q.fillRect(740, 140, 280, 100); q.fillStyle = night ? '#1a150e' : '#9b917d'; q.beginPath(); q.moveTo(780, 226); q.lineTo(880, 160); q.lineTo(980, 226); q.fill();
  });
  const W = { p: [], n: [], u: [] }, G = { p: [], n: [], u: [] }, s = sculpt();
  const quad = (o, a, b, y0, y1, [u0, v0, u1, v1]) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; for (const [p, y, u, v] of [[a, y0, u0, v0], [b, y0, u1, v0], [b, y1, u1, v1], [a, y0, u0, v0], [b, y1, u1, v1], [a, y1, u0, v1]]) { o.p.push(p[0], y, p[1]); o.n.push(-z / l, 0, x / l); o.u.push(u, v); } };
  const at = (x, y, w, h) => [x / 1024, 1 - (y + h) / 512, (x + w) / 1024, 1 - y / 512], GATE = at(0, 0, 256, 300), DOOR = at(262, 0, 160, 300), WALL = at(430, 0, 300, 300), RAIL = at(740, 0, 280, 60), BAL = at(740, 70, 280, 60);
  const wall = (P, y0 = 0, y1 = H) => { for (let i = 1; i < P.length; i++) { const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), n = L < 2.2 ? L / 4.4 * .2 : Math.max(1, Math.round(L / 4.4)); quad(W, P[i - 1], P[i], y0, y1, [0, y0 / H, n, y1 / H]); } };
  const rail = (P, y, h, r) => { for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 6)); for (let k = 0; k < n; k++) { const f = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; quad(G, f(k / n), f((k + 1) / n), y, y + h, r); } } };
  const ring = (P, y, h, d, hex) => { for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; s.add(new T.BoxGeometry(l + d * 1.6, h, d * 2).rotateY(-Math.atan2(z, x)).translate((a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2), hex, 4); } };
  // 外まわり(西の 3 つの張り出しと、南の 2 つの正面)。中庭の側も続ける
  const OUT = [[-28.5, -29.5], [-28.5, -26.4], [-30, -26.4], [-30, -15.2], [-28.5, -15.2], [-28.5, -3], [-29.6, -3], [-29.6, 6.2], [-28.5, 6.2], [-28.5, 18], [-30, 18], [-30, 31.6], [-27.2, 31.6], [-27.2, 33.6], [-16, 33.6], [-16, 32.6], [-14.2, 32.6], [-14.2, 6.6], [-5.4, 6.6], [-2.9, 9.6], [6.6, 9.6], [9, 6.6], [18, 6.6], [18, 32.8], [19.8, 32.8], [19.8, 33.6], [31, 33.6], [31, 32.8], [33, 32.8], [33, -29.5], [-28.5, -29.5]];
  wall(OUT); ring(OUT, 6.75, .6, .22, PALE); ring(OUT, 17.75, .45, .22, PALE); ring(OUT, H - .35, .55, .62, PALE); ring(OUT, H + .2, .22, .80, EDGE); rail(OUT, H + .42, 1.05, RAIL); ring(OUT, H + 1.42, .14, .16, COPPER);
  // 屋根: 棟ごとの低い寄せ棟(緑の銅板)
  const hip = (a0, a1, b0, b1, y, h, m = 3.2) => { const A = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], B = [[a0 + m, b0 + m], [a1 - m, b0 + m], [a1 - m, b1 - m], [a0 + m, b1 - m]]; for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; s.quad([A[i][0], y, A[i][1]], [A[k][0], y, A[k][1]], [B[k][0], y + h, B[k][1]], [B[i][0], y + h, B[i][1]], COPPER, 3); } s.quad(...B.map(([x, z]) => [x, y + h, z]), 0x6fb69d, 0); };
  const top = H + .3; hip(-29.4, -14.4, -29, 32.4, top, 2.5); hip(18.2, 32.8, -29, 32.4, top, 2.5); hip(-16, 20, -29, -14, top, 2.5); hip(-16, 20, -15.5, 6.5, top, 1.2, 5); hip(-3.2, 7, 2, 9.3, top, 2.6, 2.2); s.box(-9, top + 1.1, -9.5, 9, .8, 7, 0x9a9c98); s.box(12, top + 1.1, -9.5, 8, .8, 7, 0x9a9c98); s.box(-23.2, top + 2, 1.6, 6, 1.9, 8, 0x86b5a2); s.box(27, top + 2, 1.6, 6, 1.9, 8, 0x86b5a2);
  // ドーム
  { const x = 2, z = 1.8, y = top + 1.1; s.add(new T.CylinderGeometry(6.6, 6.9, 1.5, 8).rotateY(Math.PI / 8).translate(x, y + .75, z), COPPER); s.add(new T.CylinderGeometry(5.1, 5.3, 1.3, 16).translate(x, y + 2.1, z), 0x7fc0a8); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2, P = [[4.9, 2.7], [4.7, 4.1], [3.9, 5.5], [2.5, 6.6], [.9, 7.2]]; for (let i = 0; i < 4; i++) { const f = (t, [r, h]) => [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r]; s.quad(f(a, P[i]), f(b, P[i]), f(b, P[i + 1]), f(a, P[i + 1]), k % 2 ? COPPER : 0x7cc0a7); } } s.add(new T.CylinderGeometry(.7, .95, 1.1, 8).translate(x, y + 7.7, z), COPPER); s.add(new T.ConeGeometry(.75, 1.5, 8).translate(x, y + 9, z), EDGE); }
  // 円柱・ペディメント
  const col = (x, z, y0, y1, r = .46) => { s.box(x, y0, z, r * 2.7, .35, r * 2.7, PALE); s.add(new T.CylinderGeometry(r * .84, r, y1 - y0 - .8, 10, 1, true).translate(x, (y0 + y1) / 2, z), PALE); s.box(x, y1 - .55, z, r * 2.6, .55, r * 2.6, PALE); };
  const gable = (x0, x1, z, y, h, back) => { const m = (x0 + x1) / 2; s.tri([[x0, y, z], [x1, y, z], [m, y + h, z]], PALE, 4); for (const [a, b] of [[x0, m], [x1, m]]) { const l = Math.hypot(b - a, h); s.add(new T.BoxGeometry(l + .5, .34, 1).rotateZ(Math.atan2(h, Math.abs(b - a)) * (a < b ? 1 : -1)).translate((a + b) / 2, y + h / 2 + .1, z), EDGE); } s.quad([x0, y, z], [m, y + h, z], [m, y + h, z - back], [x0, y, z - back], COPPER, 3); s.quad([x1, y, z], [m, y + h, z], [m, y + h, z - back], [x1, y, z - back], COPPER, 3); };
  for (const c of [-21.6, 25.4]) { for (const d of [-4.6, -3.1, 3.1, 4.6]) col(c + d, 34.1, 7.4, 17.7); s.box(c, 17.7, 34, 11.6, 1.6, 1.5, PALE, 4); s.box(c, 6.4, 34.1, 11.8, 1, 1.7, PALE, 1); gable(c - 6.1, c + 6.1, 34.9, H + .5, 2.3, 5); quad(G, [c - 2.4, 34.7], [c + 2.4, 34.7], 7.4, 8.4, BAL); }
  for (const [b, n] of [[-20.8, 5.2], [1.6, 4.2], [24.8, 6.2]]) { for (const d of [-n + .4, -n + 1.7, n - 1.7, n - .4]) col(-30.5, b + d, 7.4, 17.7); s.box(-30.3, 17.7, b, 1.4, 1.6, n * 2 + .6, PALE, 4); s.box(-30.4, 6.4, b, 1.6, 1, n * 2 + .8, PALE, 1); quad(G, [-31.1, b - 2], [-31.1, b + 2], 7.4, 8.4, BAL); }
  // 中庭: 正面の玄関(上下の円柱)と、まわりの柱の廊下
  for (const x of [-2.2, -.4, 4.2, 6]) { col(x, 12.6, .4, 7.6, .42); col(x, 10.4, 8.9, 17.7, .42); } s.box(1.9, 7.6, 11, 10.6, 1.1, 4.2, PALE, 1); quad(G, [-3.3, 13.1], [7.1, 13.1], 8.7, 9.7, BAL); s.box(1.9, 17.7, 10.2, 10, 1.7, 1.4, PALE, 4); gable(-3.5, 7.3, 11, H + .5, 2.4, 6); for (let k = 0; k < 4; k++) s.box(1.9, .05, 13.4 + k * .5, 12 - k * .01, .55 - k * .14, .55, PALE);
  for (const [x0, x1, z0, z1] of [[-14.2, -11.6, 6.6, 26], [15.4, 18, 6.6, 26]]) { s.box((x0 + x1) / 2, 8.2, (z0 + z1) / 2, x1 - x0, .8, z1 - z0, PALE, 1); const x = x0 < 0 ? x1 - .3 : x0 + .3; for (let z = 9; z < 26; z += 3.3) col(x, z, .1, 8.2, .3); quad(G, [x, z0], [x, z1], 9, 9.9, BAL); }
  s.quad([-14.2, .07, 6.6], [18, .07, 6.6], [18, .07, 31.6], [-14.2, .07, 31.6], 0x8d8778, 5);
  // 南の塀: 門が 2 組。上は赤茶色の屋上
  const Zf = 31.8, T0 = 9.4, piece = (a, b, r) => quad(G, [a, Zf], [b, Zf], 0, T0, r); piece(-14.2, -11, DOOR); piece(-11, -5.6, GATE); for (let k = 0; k < 3; k++) piece(-5.6 + k * 5, -.6 + k * 5, WALL); piece(9.4, 14.8, GATE); piece(14.8, 18, DOOR); quad(G, [-14.2, 25.4], [18, 25.4], 0, T0, WALL); s.quad([-14.2, T0, 25.4], [18, T0, 25.4], [18, T0, Zf], [-14.2, T0, Zf], 0x7a4438);
  for (const z of [Zf, 25.4]) { s.box(1.9, T0 - .9, z, 32.2, .45, .75, PALE, 4); s.box(1.9, T0, z, 32.2, .95, .5, PALE, 1); s.box(1.9, T0 + .9, z, 32.2, .16, .72, PALE); } for (const x of [-11, -5.6, 9.4, 14.8]) s.box(x, 0, Zf + .1, .8, T0 - .6, .5, PALE, 1);
  // 奥の旧館へのつなぎ。南の塀は、となりの建物に当たるまで伸ばす(すき間をなくす)
  for (const [z0, z1, h] of [[-2, 2.4, 19.6], [25.4, 32, 9.6]]) { const e = h > 12 ? 43.1 : 46.6, m = (32.9 + e) / 2, w = e - 32.9; s.box(m, 0, (z0 + z1) / 2, w, h, z1 - z0, STONE, 1); s.box(m, h, (z0 + z1) / 2, w + .2, .35, z1 - z0 + .4, h > 12 ? COPPER : PALE); } quad(G, [34.4, 32.05], [39.8, 32.05], 0, 9, GATE);
  // 石垣の低い塀と植え込み(西と南西の角)
  for (const [x, z, w, d] of [[-35.4, 2.5, .6, 72], [-26.5, 38.4, 18.4, .6]]) { s.box(x, 0, z, w, 1.15, d, STONE, 1); s.box(x, 1.12, z, w + .16, .14, d + .16, PALE); } s.box(-34.1, 0, 2, 1.8, 1.65, 70, 0x3f5a2c, 5); s.box(-26, 0, 37.1, 16, 1.65, 1.8, 0x3f5a2c, 5);
  const put = (o, m) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); add(g.applyMatrix4(base), m); }, add = (g, m) => { const q = new T.Mesh(g, m); q.name = 'tokyo-ginza'; q.matrixAutoUpdate = false; q.userData.noLift = true; city.add(q); };
  put(W, facade); put(G, art); add(s.make(base), stone('TokyoBoj')); void DEEP;
  let was = null; city.userData.lineside = [...(city.userData.lineside || []), { update(_, night) { if (night !== was) { was = night; for (const m of lit) { m.emissiveIntensity = night ? .8 : 0; m.color.setScalar(night ? .45 : 1); } } } }];
}
