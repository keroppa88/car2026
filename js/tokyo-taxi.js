// タクシー 2 種類(黒 / 緑に白い帯と黄色の斜め帯)。利用者の写真から: 平らなボンネットの先が、まっすぐ下へ落ちる角ばったセダン。前は +z
import * as T from '../lib/three.module.js';
export const KINDS = ['black', 'green'];
// 八重洲口の乗り場に停まっている車: [x, z, 向き, 種類]
export const RANK = [[-65.19, -571.65, 0.497, 0], [-61.72, -577.5, 0.497, 1], [-58.35, -583.31, 0.503, 0], [-50.28, -594.94, 0.53, 1], [-46.67, -600.06, 0.55, 0], [-104.73, -551.27, 0.47, 1], [-98.84, -555.45, 0.59, 0], [-93.42, -559.8, 1.03, 0], [-87.36, -560.81, 1.46, 1]];
const R = { side: [0, 0, 1024, 160], win: [0, 168, 640, 110], wind: [648, 168, 180, 110], back: [836, 168, 180, 110], front: [0, 286, 400, 130], rear: [410, 286, 400, 130], sign: [820, 286, 200, 90], plate: [820, 384, 160, 80], hub: [0, 424, 80, 80], word: [330, 424, 200, 60] };
const DOT = { paint: 90, black: 120, chrome: 150, tire: 180, white: 210, orange: 240, red: 270, lamp: 300 }, W = 1024, H = 512, Z = 2.22, YB = .27, YT = 1.0;
function atlas(kind) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'), green = kind === 'green', paint = green ? '#1d7a3a' : '#131417', F = 'Arial,sans-serif', box = (r, x, y, w, h, f) => { q.fillStyle = f; q.fillRect(r[0] + x * r[2], r[1] + y * r[3], w * r[2], h * r[3]); }, text = (t, x, y, w, size, f, weight = 900) => { q.font = `${weight} ${size}px ${F}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = f; q.fillText(t, x, y, w); };
  q.fillStyle = paint; q.fillRect(0, 0, W, H);
  { const r = R.side, u = (z) => (Z - z) / (2 * Z) * r[2], v = (y) => r[1] + (YT - y) / (YT - YB) * r[3];   // 横: 左が前
    const slant = (z, w, y0, y1, f) => { q.fillStyle = f; q.beginPath(); q.moveTo(u(z), v(y0)); q.lineTo(u(z - w), v(y0)); q.lineTo(u(z - w - .22), v(y1)); q.lineTo(u(z - .22), v(y1)); q.fill(); };
    if (green) { q.fillStyle = '#f1f1ec'; q.fillRect(0, v(.86), r[2], v(.72) - v(.86)); for (const z of [.72, -.02, -.66]) slant(z, .34, .34, .72, '#efa81c'); } else { q.fillStyle = 'rgba(150,170,190,.28)'; q.fillRect(0, v(.92), r[2], 5); for (const z of [-.30, -.62]) slant(z, .17, .50, .80, '#b8761c'); }
    q.fillStyle = green ? '#101210' : '#3b3e42'; q.fillRect(u(1.0), v(.575), u(-1.9) - u(1.0), 5); q.fillStyle = '#0a0b0c'; q.fillRect(0, v(.36), r[2], r[3]);
    q.strokeStyle = green ? 'rgba(0,20,6,.75)' : 'rgba(120,130,140,.45)'; q.lineWidth = 2.5; for (const z of [.90, -.12, -1.02]) { q.beginPath(); q.moveTo(u(z), v(YT)); q.lineTo(u(z), v(.36)); q.stroke(); } q.fillStyle = green ? '#111' : '#a9adb0'; for (const z of [.12, -.80]) q.fillRect(u(z), v(.80), u(z - .17) - u(z), 6);
    q.fillStyle = '#050505'; for (const z of [1.36, -1.34]) { q.beginPath(); q.ellipse(u(z), v(.31), .40 / (2 * Z) * r[2], .40 / (YT - YB) * r[3], 0, 0, 7); q.fill(); } }
  const glass = (r, night) => { const g = q.createLinearGradient(0, r[1], 0, r[1] + r[3]); g.addColorStop(0, '#87a0b2'); g.addColorStop(.45, '#4e626f'); g.addColorStop(1, '#27323a'); q.fillStyle = g; void night; };
  { const [x, y, w, h] = R.win; q.fillStyle = paint; q.fillRect(x, y, w, h); q.fillStyle = '#0c0d0e'; q.beginPath(); q.moveTo(x + 14, y + h - 5); q.lineTo(x + 156, y + 9); q.lineTo(x + 506, y + 9); q.lineTo(x + 606, y + h - 5); q.fill(); glass(R.win); q.beginPath(); q.moveTo(x + 34, y + h - 9); q.lineTo(x + 160, y + 15); q.lineTo(x + 274, y + 15); q.lineTo(x + 274, y + h - 9); q.fill(); q.beginPath(); q.moveTo(x + 290, y + h - 9); q.lineTo(x + 290, y + 15); q.lineTo(x + 500, y + 15); q.lineTo(x + 584, y + h - 9); q.fill(); q.fillStyle = '#0c0d0e'; q.fillRect(x + 486, y + 12, 6, h - 20); q.fillStyle = 'rgba(236,236,230,.75)'; for (const s of [204, 398]) { q.beginPath(); q.roundRect(x + s, y + 46, 62, h - 55, 12); q.fill(); } }   // 白いシートカバー
  for (const r of [R.wind, R.back]) { q.fillStyle = '#0c0d0e'; q.fillRect(...r); glass(r); q.fillRect(r[0] + 7, r[1] + 7, r[2] - 14, r[3] - 13); q.fillStyle = 'rgba(236,236,230,.55)'; for (const s of [.18, .58]) { q.beginPath(); q.roundRect(r[0] + r[2] * s, r[1] + r[3] * .46, r[2] * .24, r[3] * .4, 8); q.fill(); } }
  box(R.front, 0, 0, 1, 1, paint); box(R.front, 0, .74, 1, .26, '#0b0c0d'); box(R.front, .02, .14, .96, .56, '#2a2d30'); box(R.front, .27, .08, .46, .64, '#c9cdd0'); box(R.front, .285, .13, .43, .55, '#24272a'); for (let i = 0; i < 17; i++) box(R.front, .29 + i * .0252, .13, .010, .55, '#d5d9dc'); box(R.front, .285, .39, .43, .035, '#d5d9dc');
  box(R.rear, 0, 0, 1, 1, paint); if (green) box(R.rear, 0, .14, 1, .18, '#f1f1ec'); box(R.rear, 0, .80, 1, .20, '#0b0c0d'); box(R.rear, .02, .34, .96, .36, green ? '#17602e' : '#25272a'); box(R.rear, .3, .30, .4, .03, '#c9cdd0');
  { const [x, y, w, h] = R.sign; q.fillStyle = '#fbfbf6'; q.fillRect(x, y, w, h); q.fillStyle = '#1d7a3a'; q.fillRect(x, y + h - 16, w, 16); text('TAXI', x + w / 2, y + 40, w - 24, 58, '#17602e'); }
  { const [x, y, w, h] = R.plate; q.fillStyle = '#0c5a34'; q.fillRect(x, y, w, h); text('500', x + w / 2, y + 17, w, 20, '#eef3ec', 700); text('95-12', x + w / 2, y + 52, w - 16, 46, '#eef3ec', 700); }
  { const [x, y, w] = R.hub, o = w / 2; q.fillStyle = '#0b0b0c'; q.fillRect(x, y, w, w); q.fillStyle = '#c3c7ca'; q.beginPath(); q.arc(x + o, y + o, 25, 0, 7); q.fill(); q.fillStyle = '#5b6064'; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; q.beginPath(); q.arc(x + o + Math.cos(a) * 18, y + o + Math.sin(a) * 18, 2.6, 0, 7); q.fill(); } q.fillStyle = '#e8eaec'; q.beginPath(); q.arc(x + o, y + o, 9, 0, 7); q.fill(); }
  { const [x, y, w, h] = R.word; q.fillStyle = green ? '#f1f1ec' : paint; q.fillRect(x, y, w, h); text('タクシー', x + w / 2, y + h / 2 + 2, w - 14, 42, green ? '#c22a1e' : '#d9dbdd'); }
  for (const [k, f] of [['paint', paint], ['black', '#101112'], ['chrome', '#c3c7ca'], ['tire', '#0b0b0c'], ['white', '#fbfbf6'], ['orange', '#f08a1c'], ['red', '#d8281c'], ['lamp', '#fff8e6']]) { q.fillStyle = f; q.fillRect(DOT[k], 424, 28, 28); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function shape() {
  const make = () => ({ p: [], u: [] }), body = make(), glow = make(), tail = make(), uv = (r, s, t) => [(r[0] + r[2] * s) / W, 1 - (r[1] + r[3] * t) / H], dot = (k) => { const v = uv([DOT[k], 424, 28, 28], .5, .5); return [v, v, v, v]; };
  const quad = (o, a, b, c, d, U) => { for (const [p, v] of [[a, U[0]], [b, U[1]], [c, U[2]], [a, U[0]], [c, U[2]], [d, U[3]]]) { o.p.push(...p); o.u.push(...v); } }, area = (r) => [uv(r, 0, 1), uv(r, 1, 1), uv(r, 1, 0), uv(r, 0, 0)];   // 左下 → 右下 → 右上 → 左上(見る側から)
  const box = (o, x0, x1, y0, y1, z0, z1, k) => { const U = dot(k); quad(o, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], U); quad(o, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], U); quad(o, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], U); quad(o, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], U); quad(o, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], U); };
  const hw = .84, sh = .78, top = [[2.2, .85], [.96, .925], [-1.52, .955], [-2.2, .93]], P = dot('paint');
  for (const s of [1, -1]) {
    const V = (z, y) => uv(R.side, (Z - z) / (2 * Z), (YT - y) / (YT - YB)), S = (a, b, c, d, U) => s > 0 ? quad(body, a, b, c, d, U) : quad(body, b, a, d, c, [U[1], U[0], U[3], U[2]]);
    for (let i = 0; i < 3; i++) { const [z0, y0] = top[i], [z1, y1] = top[i + 1]; S([s * hw, YB, z0], [s * hw, YB, z1], [s * hw, y1, z1], [s * hw, y0, z0], [V(z0, YB), V(z1, YB), V(z1, y1), V(z0, y0)]); S([s * hw, y0, z0], [s * hw, y1, z1], [s * sh, y1 + .035, z1], [s * sh, y0 + .03, z0], P); }
    // 窓
    const w = (z) => (.96 - z) / 2.5; S([s * .785, .955, .96], [s * .785, .985, -1.52], [s * .62, 1.42, -1.04], [s * .62, 1.42, .36], [uv(R.win, w(.96), 1), uv(R.win, w(-1.52), 1), uv(R.win, w(-1.04), 0), uv(R.win, w(.36), 0)]);
    S([s * .62, 1.42, .36], [s * .62, 1.42, -1.04], [s * .53, 1.465, -.98], [s * .53, 1.465, .28], P);
    // タイヤ(平たい筒)とホイール
    for (const z of [1.36, -1.34]) { const n = 12, r = .31, C = (k, x) => [s * x, .31 + Math.sin(k / n * Math.PI * 2) * r, z + Math.cos(k / n * Math.PI * 2) * r], K = dot('tire'), h = (k) => uv(R.hub, .5 + Math.cos(k / n * Math.PI * 2) * .5, .5 - Math.sin(k / n * Math.PI * 2) * .5); for (let k = 0; k < n; k++) { quad(body, C(k, .68), C(k + 1, .68), C(k + 1, .865), C(k, .865), K); const a = C(k, .867), b = C(k + 1, .867), m = [s * .867, .31, z], mu = uv(R.hub, .5, .5); for (const [p, v] of [[m, mu], [a, h(k)], [b, h(k + 1)]]) { body.p.push(...p); body.u.push(...v); } } }
    // フェンダーミラー
    box(body, s * .70 - .015, s * .70 + .015, .88, 1.06, 1.60, 1.63, 'black'); box(body, s * .71 - .075, s * .71 + .075, 1.03, 1.14, 1.56, 1.64, 'black');
    // 前の角の「タクシー」の字(左右とも読める向き)
    { const x = s * (hw + .004), a = 1.92, b = 1.30, U = area(R.word); s > 0 ? quad(body, [x, .73, 2.02], [x, .73, 1.56], [x, .84, 1.56], [x, .84, 2.02], U) : quad(body, [x, .73, 1.56], [x, .73, 2.02], [x, .84, 2.02], [x, .84, 1.56], U); void a; void b; }
  }
  // 前: まっすぐ下へ落ちる面。ボンネットはほぼ平ら
  quad(body, [-hw, .42, 2.22], [hw, .42, 2.22], [hw, .85, 2.22], [-hw, .85, 2.22], area(R.front)); quad(body, [-hw, .85, 2.22], [hw, .85, 2.22], [sh, .88, 2.2], [-sh, .88, 2.2], P); quad(body, [-sh, .88, 2.2], [sh, .88, 2.2], [sh, .96, .96], [-sh, .96, .96], P); box(body, -.30, .30, .845, .885, 2.16, 2.245, 'chrome');
  quad(body, [-.785, .955, .96], [.785, .955, .96], [.62, 1.42, .36], [-.62, 1.42, .36], area(R.wind)); quad(body, [-.62, 1.42, .36], [.62, 1.42, .36], [.53, 1.465, .28], [-.53, 1.465, .28], P); quad(body, [-.53, 1.465, .28], [.53, 1.465, .28], [.53, 1.465, -.98], [-.53, 1.465, -.98], P); quad(body, [-.53, 1.465, -.98], [.53, 1.465, -.98], [.62, 1.42, -1.04], [-.62, 1.42, -1.04], P);
  quad(body, [.785, .985, -1.52], [-.785, .985, -1.52], [-.62, 1.42, -1.04], [.62, 1.42, -1.04], area(R.back)); quad(body, [-sh, .99, -1.52], [sh, .99, -1.52], [sh, .965, -2.2], [-sh, .965, -2.2], P); quad(body, [sh, .965, -2.2], [-sh, .965, -2.2], [-hw, .93, -2.22], [hw, .93, -2.22], P); quad(body, [hw, .42, -2.22], [-hw, .42, -2.22], [-hw, .93, -2.22], [hw, .93, -2.22], area(R.rear));
  box(body, -.89, .89, .30, .47, 2.16, 2.37, 'black'); box(body, -.89, .89, .30, .47, -2.37, -2.16, 'black'); box(body, -.89, .89, .455, .475, 2.17, 2.375, 'chrome'); box(body, -.70, .70, .17, .32, -2.1, 2.1, 'tire');
  // 光る物: 前のライト(四角)と角のオレンジ、屋根の白い表示、緑のナンバー
  for (const s of [1, -1]) { const a = s * .42, b = s * .74, c = s * .83, y0 = .565, y1 = .775, z = 2.228, f = (o, x0, x1, zz, k) => quad(o, [Math.min(x0, x1), y0, zz], [Math.max(x0, x1), y0, zz], [Math.max(x0, x1), y1, zz], [Math.min(x0, x1), y1, zz], dot(k)); f(glow, a, b, z, 'lamp'); f(glow, b, c, z, 'orange'); const g = (x0, x1, k) => quad(tail, [Math.max(x0, x1), .60, -2.228], [Math.min(x0, x1), .60, -2.228], [Math.min(x0, x1), .775, -2.228], [Math.max(x0, x1), .775, -2.228], dot(k)); g(s * .36, s * .64, 'red'); g(s * .64, s * .82, 'orange'); }
  { const y0 = 1.50, y1 = 1.67, a = .21, b = .15, z = -.02, d = .10, e = .06, K = dot('white'); box(body, -.17, .17, 1.46, 1.505, z - .08, z + .08, 'chrome'); quad(glow, [-a, y0, z + d], [a, y0, z + d], [b, y1, z + e], [-b, y1, z + e], area(R.sign)); quad(glow, [a, y0, z - d], [-a, y0, z - d], [-b, y1, z - e], [b, y1, z - e], area(R.sign)); quad(glow, [a, y0, z + d], [a, y0, z - d], [b, y1, z - e], [b, y1, z + e], K); quad(glow, [-a, y0, z - d], [-a, y0, z + d], [-b, y1, z + e], [-b, y1, z - e], K); quad(glow, [-b, y1, z + e], [b, y1, z + e], [b, y1, z - e], [-b, y1, z - e], K); }
  quad(glow, [-.17, .315, 2.376], [.17, .315, 2.376], [.17, .455, 2.376], [-.17, .455, 2.376], area(R.plate)); quad(glow, [.17, .61, -2.23], [-.17, .61, -2.23], [-.17, .755, -2.23], [.17, .755, -2.23], area(R.plate));
  const geo = (o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); g.computeVertexNormals(); return g; }; return { body: geo(body), glow: geo(glow), tail: geo(tail) };
}
// count[k]: 種類 k の台数(走る車 + 停まっている車)
export function buildTaxis(scene, count) {
  const G = shape(); return KINDS.map((kind, k) => {
    const map = atlas(kind), side = T.DoubleSide, mats = { body: new T.MeshLambertMaterial({ map, side }), glow: new T.MeshBasicMaterial({ map, side }), tail: new T.MeshBasicMaterial({ map, side }) };
    // 映像処理は緑を草木と見なすので、「車の色」の印(不透明度 .5)を付ける
    for (const m of Object.values(mats)) { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = .5;'); }; m.customProgramCacheKey = () => 'tokyo-taxi'; }
    const o = Object.fromEntries(Object.entries(mats).map(([n, m]) => { const q = new T.InstancedMesh(G[n], m, count[k]); q.name = 'tokyo-taxi-' + n; q.frustumCulled = false; scene.add(q); return [n, q]; })); o.tail.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count[k] * 3).fill(1), 3); return o;
  });
}
