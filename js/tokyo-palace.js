// 皇居: 正門石橋(手前の石の橋)・二重橋(奥の鉄の橋)・伏見櫓・正門・広場。利用者の写真と航空写真から。
// 石橋のまわりの水面には、橋と櫓が映る(上下をひっくり返した形を水の下に置き、水面を少し透かす)。
import * as T from '../lib/three.module.js';
const WATER_Y = -3, NOISE = `float pn(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float pv(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(pn(i), pn(i + vec2(1., 0.)), f.x), mix(pn(i + vec2(0., 1.)), pn(i + 1.), f.x), f.y); }\n`;
// kind: 1 切石(橋) 2 野面の石垣 3 瓦 4 しっくい 5 玉砂利・草 0 そのまま
function stone(name, color = 0xffffff) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, name, color });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float kind; varying float vKind; varying vec3 pAt; varying vec3 pN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; pAt = position; pN = normal;');
    sh.fragmentShader = 'varying float vKind; varying vec3 pAt; varying vec3 pN;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(pN); float k = floor(vKind + .5); vec2 q = abs(n.y) > .75 ? pAt.xz : vec2(dot(pAt, normalize(vec3(n.z, 0., -n.x) + 1e-5)), pAt.y); float near = 1. - smoothstep(.05, .32, length(fwidth(q)));
        if (k == 1.) { vec2 s = q / vec2(1.05, .46); s.x += .5 * mod(floor(s.y), 2.); vec2 e = abs(fract(s) - .5); float g = max(smoothstep(.465, .5, e.x), smoothstep(.43, .5, e.y)); diffuseColor.rgb *= (.80 + .34 * pn(floor(s))) * (1. - g * .5 * near) * (.82 + .3 * pv(q * vec2(.5, .16))); }
        else if (k == 2.) { vec2 s = q / vec2(1.35, .85); s.x += .5 * mod(floor(s.y), 2.) + .3 * pn(vec2(floor(s.y), 3.)); s.y += .12 * pv(q * .8); vec2 e = abs(fract(s) - .5); float g = max(smoothstep(.42, .5, e.x), smoothstep(.38, .5, e.y)); diffuseColor.rgb *= (.66 + .55 * pn(floor(s))) * (1. - g * .6 * near); }
        else if (k == 3.) { float r = abs(fract(q.x / .36) - .5); diffuseColor.rgb *= 1. - .42 * smoothstep(.30, .5, r) * near; diffuseColor.rgb *= .9 + .2 * pv(q * .7); }
        else if (k == 4.) diffuseColor.rgb *= .93 + .1 * pv(q * .6);
        else if (k == 5.) diffuseColor.rgb *= .84 + .2 * pv(pAt.xz * .35) + .16 * near * (pn(floor(pAt.xz * 9.)) - .3); }`);
  };
  m.customProgramCacheKey = () => 'tokyo-palace'; return m;
}
function sculpt() {   // 色と質を頂点に持たせて 1 つにまとめる
  const p = [], n = [], c = [], k = [], C = new T.Color();
  const add = (geo, hex, kind = 0) => { const q = geo.index ? geo.toNonIndexed() : geo; if (!q.attributes.normal) q.computeVertexNormals(); C.set(hex); p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) { c.push(C.r, C.g, C.b); k.push(kind); } };
  const box = (x, y, z, w, h, d, hex, kind) => add(new T.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex, kind);
  const tri = (list, hex, kind) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(list.flat(2), 3)); g.computeVertexNormals(); add(g, hex, kind); };
  const quad = (a, b, d, e, hex, kind) => tri([a, b, d, a, d, e], hex, kind);
  const make = (M) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setAttribute('kind', new T.Float32BufferAttribute(k, 1)); if (M) g.applyMatrix4(M); return g; };
  return { add, box, tri, quad, make };
}
const frame = (x, z, ax, az, y = 0) => { const l = Math.hypot(ax, az), u = [ax / l, az / l]; return new T.Matrix4().makeBasis(new T.Vector3(u[0], 0, u[1]), new T.Vector3(0, 1, 0), new T.Vector3(-u[1], 0, u[0])).setPosition(x, y, z); };   // ローカル x = 長い向き
const TILE = 0x5f6d69, RIDGE = 0x46524f, PLASTER = 0xece9e0, DARK = 0x3a3733, WOOD = 0x4c3f33;
// 反りのある屋根。lower = 軒の大きさ, upper = 上の大きさ
function skirt(s, w, d, y, W, D, Y, lift = .55) {
  const N = 5, M = 8, at = (i, j, side) => { const t = i / N, e = 1 - (1 - t) ** .72, x = w + (W - w) * t, z = d + (D - d) * t, u = j / M * 2 - 1, h = y + (Y - y) * (.35 * t + .65 * (1 - (1 - t) ** .6) * t ** .6 + 0 * e) + lift * (1 - t) * Math.abs(u) ** 5; return side === 0 ? [u * x / 2, h, z / 2] : side === 1 ? [x / 2, h, -u * z / 2] : side === 2 ? [-u * x / 2, h, -z / 2] : [-x / 2, h, u * z / 2]; };
  for (let k = 0; k < 4; k++) { for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) s.quad(at(i, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i + 1, j, k), TILE, 3); for (let j = 0; j < M; j++) { const a = at(0, j, k), b = at(0, j + 1, k), f = ([x, h, z], q) => [x * (1 - q * .07), h - .28 - q * .02, z * (1 - q * .07)]; s.quad(a, b, f(b, 0), f(a, 0), PLASTER, 4); s.quad(f(a, 0), f(b, 0), f(b, 2.2), f(a, 2.2), PLASTER, 4); } }
}
function hipGable(s, w, d, y, h) {   // 入母屋。棟は x 方向
  const gw = w * .72, gd = d * .60, my = y + h * .42; skirt(s, w, d, y, gw, gd, my, .7); const top = y + h, F = [];
  for (const m of [1, -1]) { let a = [gd / 2 * m, my - .05]; for (let i = 1; i <= 4; i++) { const t = i / 4, b = [gd / 2 * m * (1 - t), my + (top - my) * (t ** 1.25)]; s.quad([-gw / 2 - .5, a[1], a[0]], [gw / 2 + .5, a[1], a[0]], [gw / 2 + .5, b[1], b[0]], [-gw / 2 - .5, b[1], b[0]], TILE, 3); if (m > 0) F.push([a, b]); a = b; } }
  for (const e of [1, -1]) for (const [a, b] of F) s.quad([gw / 2 * e, a[1], a[0]], [gw / 2 * e, a[1], -a[0]], [gw / 2 * e, b[1], -b[0]], [gw / 2 * e, b[1], b[0]], 0xd9d6cc, 4);
  s.box(0, top - .1, 0, gw + 1.2, .55, .5, RIDGE, 3); for (const e of [1, -1]) { s.box(e * (gw / 2 + .5), top + .3, 0, .4, .75, .4, RIDGE); for (const m of [1, -1]) { const q = new T.BoxGeometry(.32, .3, Math.hypot(w / 2 - gw / 2, d / 2 - gd / 2, my - y) - 1.1); q.lookAt(new T.Vector3((w - gw) / 2 * e, -(my - y) - .5, (d - gd) / 2 * m)); q.translate((w + gw) / 4 * e, (my + y) / 2 + .45, (d + gd) / 4 * m); s.add(q, RIDGE); } }
}
function slits(s, w, d, y, h, nx, nz) {   // 白壁に黒い格子窓と、腰の下見板
  for (const m of [1, -1]) { for (let i = 0; i < nx; i++) s.box((i - (nx - 1) / 2) * w / nx, y, m * (d / 2 + .03), Math.min(1.3, w / nx * .5), h, .08, DARK); for (let i = 0; i < nz; i++) s.box(m * (w / 2 + .03), y, (i - (nz - 1) / 2) * d / nz, .08, h, Math.min(1.3, d / nz * .5), DARK); }
}
function turret(s, y) {   // 伏見櫓: 二重の櫓
  s.box(0, y, 0, 13.4, 4.6, 11.4, PLASTER, 4); slits(s, 13.4, 11.4, y + 1.7, 1.1, 4, 3); s.box(0, y + 3.7, 0, 13.7, .18, 11.7, 0xcfccc2, 4); skirt(s, 16.6, 14.6, y + 4.35, 10.2, 8.4, y + 6.7);
  s.box(0, y + 6.2, 0, 10, 3.9, 8.2, PLASTER, 4); slits(s, 10, 8.2, y + 7.7, 1.1, 3, 2); hipGable(s, 13.2, 11.4, y + 9.7, 5.1);
}
function wing(s, l, y) { s.box(0, y, 0, l, 3.5, 5.6, PLASTER, 4); slits(s, l, 5.6, y + 1.5, .9, Math.round(l / 4.2), 1); hipGable(s, l + 2.4, 8, y + 3.3, 3.3); }   // 多聞(長い平屋)

// ---- 石橋 ----  x = 橋の向き。長さ 40, 幅 12.8
function stoneBridge(s) {
  const L = 40.4, W = 12.8, top = 1.35, base = -3.4, P = 2.9, span = (L - P * 3) / 2, rise = 3.75, y0 = -2.95, R = (span * span / 4 + rise * rise) / (2 * rise), cy = y0 + rise - R, A = Math.asin(span / 2 / R), body = 0x716b62, pale = 0xb5a88e, ring = 0x8b8377;
  const arc = (cx, r, t) => [cx + Math.sin(t) * r, cy + Math.cos(t) * r], N = 18;
  for (const f of [1, -1]) {
    const z = f * W / 2;
    for (const cx of [-(span + P) / 2, (span + P) / 2]) {
      for (let i = 0; i < N; i++) { const a = -A + 2 * A * i / N, b = -A + 2 * A * (i + 1) / N, p = arc(cx, R + .95, a), q = arc(cx, R + .95, b), g = .012;
        const lo = (v) => [Math.max(cx - span / 2, Math.min(cx + span / 2, v[0])), Math.min(top, Math.max(v[1], base))], u = arc(cx, R, a), v = arc(cx, R, b); s.quad([u[0], u[1], z], [v[0], v[1], z], [v[0], top, z], [u[0], top, z], body, 1);   // 橋の横の面
        const h = z + f * .16, a1 = a + g, b1 = b - g, c = [arc(cx, R, a1), arc(cx, R, b1), arc(cx, R + .95 + (i % 2) * .22, b1), arc(cx, R + .95 + (i % 2) * .22, a1)]; void lo; void p; void q;
        s.quad(...c.map(([x, y]) => [x, y, h]), i % 2 ? ring : 0x7d766b, 4); s.quad([...c[3], z], [...c[2], z], [...c[2], h], [...c[3], h], ring, 4); s.quad([...c[0], z], [...c[1], z], [...c[1], h], [...c[0], h], 0x5c564e, 4); }
      if (f > 0) for (let i = 0; i < N; i++) { const u = arc(cx, R, -A + 2 * A * i / N), v = arc(cx, R, -A + 2 * A * (i + 1) / N); s.quad([u[0], u[1], W / 2], [v[0], v[1], W / 2], [v[0], v[1], -W / 2], [u[0], u[1], -W / 2], 0x4b463f, 1); }   // アーチの裏
    }
    for (const x of [-(span + P), 0, span + P]) { s.box(x, base, f * (W / 2 + .1), P, top - base, .75, pale, 1); s.box(x, base, f * (W / 2 + .2), P + .5, .9, 1.1, 0x8f8571, 1); s.box(x, top - .1, f * (W / 2), P + .35, .35, 1.25, pale); s.box(x, top + .2, f * (W / 2), P - .3, 1.15, .95, pale, 1); s.box(x, top + 1.35, f * (W / 2), P + .1, .28, 1.3, 0xc3b79d); lampPost(s, x, top + 1.6, f * W / 2); }
    s.box(0, top - .35, f * (W / 2 + .12), L, .3, .5, 0xa3977f, 4); s.box(0, top - .05, f * (W / 2 + .02), L, .22, .7, pale, 4); s.box(0, top + 1.0, f * W / 2, L, .24, .52, pale, 4);
    for (const c of [-(span + P) / 2, (span + P) / 2]) for (let i = 0; i < 34; i++) { const x = c + (i + .5 - 17) * span / 34; s.add(new T.CylinderGeometry(.075, .13, .84, 6).translate(x, top + .59, f * W / 2), 0xbdb197); }
  }
  s.box(0, base, 0, P, top - base, W, body, 1); for (const e of [1, -1]) s.box(e * (span + P), base, 0, P, top - base, W, body, 1); s.quad([-L / 2, top, W / 2], [L / 2, top, W / 2], [L / 2, top, -W / 2], [-L / 2, top, -W / 2], 0x9a9282, 5);
  for (const e of [1, -1]) { const x = e * L / 2, X = e * (L / 2 + 9); s.quad([x, top, W / 2], [X, .06, W / 2], [X, .06, -W / 2], [x, top, -W / 2], 0x9a9282, 5); for (const f of [1, -1]) { s.tri([[x, top, f * W / 2], [X, .02, f * W / 2], [x, .0, f * W / 2]], pale, 1); s.box(e * (L / 2 + 2.6), 0, f * (W / 2 + .1), 5.6, 1.75, .7, pale, 1); s.box(e * (L / 2 + 5.6), 0, f * (W / 2 + .1), 1.1, 2.3, 1.1, pale, 1); } }
}
const globes = [];
function lampPost(s, x, y, z) {   // 白い丸灯が 6 つ付いた柱
  s.box(x, y, z, .7, .5, .7, 0x5d615c); s.add(new T.CylinderGeometry(.1, .17, 2.5, 8).translate(x, y + 1.6, z), 0x4f5752); s.add(new T.SphereGeometry(.2, 8, 6).translate(x, y + 1.7, z), 0x4f5752);
  globes.push([x, y + 3.35, z, .34]); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + .3, X = x + Math.cos(a) * .78, Z = z + Math.sin(a) * .78; const g = new T.BoxGeometry(.06, .06, .8).rotateY(-a + Math.PI / 2).translate(x + Math.cos(a) * .4, y + 2.35, z + Math.sin(a) * .4); s.add(g, 0x4f5752); globes.push([X, y + 2.68, Z, .27]); }
}
function ironBridge(s) {   // 奥の二重橋(鉄橋)
  const L = 25, W = 10, top = 2.6, I = 0x3f4b47;
  for (const f of [1, -1]) { const z = f * W / 2; s.box(0, top - .7, z, L, .7, .35, I); for (let i = 0; i < 14; i++) { const h = (t) => top - .7 - 3.6 * (t * 2 - 1) ** 2 * .9 - .2, a = i / 14, b = (i + 1) / 14, x = (a - .5) * L, X = (b - .5) * L; s.quad([x, h(a), z], [X, h(b), z], [X, h(b) - .55, z], [x, h(a) - .55, z], I); if (i) s.box(x, h(a), z, .16, top - .7 - h(a), .16, I); }
    s.box(0, top + 1.05, z, L, .14, .16, I); s.box(0, top + .1, z, L, .1, .12, I); for (let i = 0; i <= 50; i++) s.box((i / 50 - .5) * L, top + .1, z, .06, 1, .06, I); for (const e of [1, -1]) { s.box(e * (L / 2 + .9), -3.4, z, 2.4, top + 5, 1.5, 0xa99d86, 1); s.box(e * (L / 2 + .9), top + 1.6, z, 2.7, .3, 1.8, 0xb9ad95); lampPost(s, e * (L / 2 + .9), top + 1.9, z); } }
  s.box(0, top - .25, 0, L + 3, .3, W, 0x8f887a, 5); for (const e of [1, -1]) s.quad([e * (L / 2 + 1.5), top, W / 2], [e * (L / 2 + 14), .06, W / 2], [e * (L / 2 + 14), .06, -W / 2], [e * (L / 2 + 1.5), top, -W / 2], 0x8f887a, 5);
}
function terrace(s, ring, h, batter, hex = 0x77736a) {   // 石垣の台と、上の草
  const n = ring.length, cx = ring.reduce((a, p) => a + p[0], 0) / n, cz = ring.reduce((a, p) => a + p[1], 0) / n, up = ring.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x - (x - cx) / l * batter, z - (z - cz) / l * batter]; });
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], A = up[i], B = up[(i + 1) % n], m = [(a[0] + A[0]) / 2 + (A[0] - a[0]) * .18, h * .5, (a[1] + A[1]) / 2 + (A[1] - a[1]) * .18], q = [(b[0] + B[0]) / 2 + (B[0] - b[0]) * .18, h * .5, (b[1] + B[1]) / 2 + (B[1] - b[1]) * .18]; s.quad([a[0], -.2, a[1]], [b[0], -.2, b[1]], q, m, hex, 2); s.quad(m, q, [B[0], h, B[1]], [A[0], h, A[1]], hex, 2); }
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(up.map(([x, z]) => new T.Vector2(x, z)), [])) s.tri([a, b, c].map((i) => [up[i][0], h, up[i][1]]), 0x5b6a33, 5);
}

export function buildPalace(plan, city, water) {
  const mat = stone('TokyoPalace'), late = stone('TokyoPalaceWater'), wet = stone('TokyoPalaceWater', 0x7c8478), low = [], high = [], flat = []; globes.length = 0; const lights = [];
  const place = (f, M, list) => { const s = sculpt(), k = globes.length; f(s); for (let i = k; i < globes.length; i++) { const v = new T.Vector3(...globes[i]).applyMatrix4(M); lights.push([v.x, v.y, v.z, globes[i][3]]); } list.push(s.make(M)); };
  const A = [-1377.5, -459], B = [-1392.4, -421.6];   // 石橋の両はし(堀のデータに残っていた橋台の位置)
  place(stoneBridge, frame((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, B[0] - A[0], B[1] - A[1]), low); place(ironBridge, frame(-1484.8, -466.8, -4, -23.5), low);
  const H = 10.5, u = [80, 5.5]; place((s) => terrace(s, plan.terrace, H, 2.6), new T.Matrix4(), high);
  place((s) => turret(s, 0), frame(-1561, -499, ...u, H).multiply(new T.Matrix4().makeScale(1.2, 1.2, 1.2)), high); place((s) => wing(s, 38, 0), frame(-1535, -494.5, ...u, H), high); place((s) => wing(s, 34, 0), frame(-1570, -523, -16, -40, H), high);
  // 二重橋濠の西の岸: 石垣と草の斜面。その上に大きな木(木の根元は土の中)
  place((s) => { terrace(s, [[-1445, -479], [-1431, -494], [-1396, -606], [-1361, -706], [-1378, -712], [-1418, -614], [-1452, -500]], 5.2, 1.8); }, new T.Matrix4(), high);
  // 正門(石橋を渡った先): 白壁と瓦の門
  place((s) => { for (const e of [1, -1]) s.box(e * 6.6, 0, 0, 5.4, 4.8, 6, 0x77736a, 2); s.box(0, 4.3, 0, 18.4, .6, 6.6, WOOD); s.box(0, 0, -.4, 7.8, 4.3, .4, WOOD); s.box(0, 4.8, 0, 17.4, 3.6, 5.8, PLASTER, 4); slits(s, 17.4, 5.8, 6.1, 1, 5, 1); hipGable(s, 20.4, 9, 8.2, 3.9); }, frame(-1400.5, -404, 37.4, 14.9), high);
  // 広場: 玉砂利と、堀ぎわの低い石のふち
  place((s) => { const v = plan.way; for (const f of T.ShapeUtils.triangulateShape(v.map(([x, z]) => new T.Vector2(x, z)), [])) s.tri(f.map((i) => [v[i][0], .045, v[i][1]]), 0x625c50, 5); const g = plan.lawn; for (let i = 0; i < g.length; i += 6) s.tri([[g[i], .04, g[i + 1]], [g[i + 2], .04, g[i + 3]], [g[i + 4], .04, g[i + 5]]], 0x4f5d2f, 5); }, new T.Matrix4(), flat);
  place((s) => { for (const [a, b] of [[[-1365.5, -455.6], [-1306.4, -429]], [[-1306.4, -429], [-1341.5, -349]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new T.BoxGeometry(l, .55, .5).translate(0, .27, 0); g.applyMatrix4(frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1])); s.add(g, 0xa39b8b, 1); } }, new T.Matrix4(), flat);
  // 橋の入り口の柵(ふだんは渡れない)
  place((s) => { for (let i = 0; i < 9; i++) s.add(new T.CylinderGeometry(.06, .06, 1, 6).translate(0, .5, (i - 4) * 1.4), 0x2f3331); s.box(0, .82, 0, .05, .05, 11.2, 0x2f3331); s.box(0, .45, 0, .05, .05, 11.2, 0x2f3331); }, frame(A[0] + 4.4, A[1] - 11, B[0] - A[0], B[1] - A[1]), high);
  const join = (list) => { const o = new T.BufferGeometry(); for (const k of Object.keys(list[0].attributes)) { const z = list[0].attributes[k].itemSize, a = new Float32Array(list.reduce((t, g) => t + g.attributes[k].array.length, 0)); let i = 0; for (const g of list) { a.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new T.BufferAttribute(a, z)); } return o; };
  const put = (g, m, name, order = 0) => { const o = new T.Mesh(g, m); o.name = name; o.matrixAutoUpdate = false; o.renderOrder = order; o.userData.noLift = true; city.add(o); return o; };
  const lowG = join(low), highG = join(high); put(highG, mat, 'tokyo-palace'); const own = [put(lowG, late, 'tokyo-palace-water', -1.79)]; put(join(flat), mat, 'tokyo-palace');
  // 映り込み: 上下を返した形
  const flip = (g) => { const o = g.clone(), a = o.attributes.position.array; for (let i = 1; i < a.length; i += 3) a[i] = 2 * WATER_Y - a[i]; return o; };
  own.push(put(flip(lowG), wet, 'tokyo-palace-water', -1.79), put(flip(highG), wet, 'tokyo-palace-water', -1.79));
  // 映る空と木立
  const [x0, z0, x1, z1] = plan.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sky = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { dim: { value: 0 } }, vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: NOISE + 'varying vec3 v; uniform float dim; void main() { float a = atan(v.x, v.z), h = -v.y - 3., west = smoothstep(.1, .5, -sin(a)), tree = (14. + 34. * west) * (.72 + .5 * pv(vec2(a * 26., 1.)) + .22 * pv(vec2(a * 90., 4.))); vec3 s = mix(vec3(.40, .47, .50), vec3(.17, .26, .33), smoothstep(0., 130., h)); vec3 t = vec3(.075, .105, .05) * (.7 + .7 * pv(vec2(a * 60., h * .3))); vec3 c = mix(t, s, smoothstep(tree - 1.5, tree + 1.5, h)); gl_FragColor = vec4(mix(c, vec3(.004, .006, .010), dim), 1.); }' });
  { const o = put(new T.CylinderGeometry(260, 260, 420, 96, 1, true).translate(0, -213, 0), sky, 'tokyo-palace-water', -1.795); o.matrix.makeTranslation(cx, 0, cz); own.push(o); const f = put(new T.CircleGeometry(262, 32).rotateX(Math.PI / 2).translate(0, -300, 0), sky, 'tokyo-palace-water', -1.795); f.matrix.copy(o.matrix); own.push(f); }
  // 水面: もとの水の色をうすく重ねる。まわりの水とのつぎ目は、だんだん濃くする
  const P = []; for (let i = 0; i < plan.pool.length; i += 2) P.push(plan.pool[i], WATER_Y, plan.pool[i + 1]);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3));
  const wm = new T.MeshLambertMaterial({ color: 0x3d6b66, side: T.DoubleSide }); water(wm, 1); const base = wm.onBeforeCompile;
  wm.onBeforeCompile = (sh) => { base(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n{ vec2 b = min(waterAt.xz - vec2(${x0.toFixed(1)}, ${z0.toFixed(1)}), vec2(${x1.toFixed(1)}, ${z1.toFixed(1)}) - waterAt.xz); float r = (wv(waterAt.xz * vec2(.5, .8) + flow * .25) - .5) * .10; gl_FragColor.a = mix(1., .44 + r, smoothstep(0., 22., min(b.x + 12., b.y))); }`); };
  wm.customProgramCacheKey = () => 'tokyo-palace-pool'; Object.assign(wm, { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor }); own.push(put(g, wm, 'tokyo-palace-water', -1.78));
  // 丸い灯
  const bulb = new T.MeshLambertMaterial({ color: 0xe9ebe6, emissive: 0xffe2b0, emissiveIntensity: 0 }), balls = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), bulb, lights.length * 2), M = new T.Matrix4();
  lights.forEach(([x, y, z, r], i) => { balls.setMatrixAt(i * 2, M.makeScale(r, r, r).setPosition(x, y, z)); balls.setMatrixAt(i * 2 + 1, M.makeScale(r, r, r).setPosition(x, 2 * WATER_Y - y, z)); }); balls.name = 'tokyo-palace-water'; balls.renderOrder = -1.785; balls.frustumCulled = false; balls.userData.noLift = true; city.add(balls); own.push(balls);
  let was = null; const near = { update(p, night) { const on = Math.hypot(p.x - cx, p.z - cz) < 620; for (const o of own) o.visible = on; if (night !== was) { was = night; bulb.emissiveIntensity = night ? 1.5 : 0; sky.uniforms.dim.value = night ? 1 : 0; } } };
  city.userData.lineside = [...(city.userData.lineside || []), near]; near.update({ x: cx, z: cz }, false);
}
// まわりの水面から、映り込みを描く所をくりぬく(pad: 下に敷いた水は、斜めに見える分だけ広く)
export function holeInWater(m, box, pad = 0) {
  const b = m.onBeforeCompile, k = m.customProgramCacheKey?.() ?? '';
  m.onBeforeCompile = (sh, r) => { b?.(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if (waterAt.x > ${(box[0] - pad).toFixed(1)} && waterAt.x < ${(box[2] + pad).toFixed(1)} && waterAt.z > ${(box[1] - pad).toFixed(1)} && waterAt.z < ${(box[3] + pad).toFixed(1)}) discard;`); };
  m.customProgramCacheKey = () => k + '-hole' + pad;
}
