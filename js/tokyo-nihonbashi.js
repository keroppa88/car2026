// 日本橋: 御影石の手すり、獅子と「日本橋」の銘板が付いた親柱、羽のある麒麟の灯柱、二連の石のアーチ、高架の表示板。利用者の写真から。
import * as T from '../lib/three.module.js';
import { stone, sculpt, frame } from './tokyo-palace.js?v=5';
const C = [406.4, -891], U = [.215, -.9766], WATER = -5.1;   // C: 橋の上の点, U: 北へ(ローカル x)。ローカル z は東
const S0 = -23.5, S1 = 25.5, MID = 1, EDGE = [-13.75, 13.9];   // 橋のはし(南・北)、真ん中、手すりの位置(西・東)
const ROCK = 0xb3ab9c, PALE = 0xc6bfb0, DEEP = 0x8d8678, IRON = 0x33443f, DARK = 0x24312e, WORN = 0x4c645d;
// 橋の車道の道路: ふつうの低い壁は作らない。歩道の真ん中に立つ高架の柱は、橋の外の川へずらす
export function planNihonbashi(d) {
  for (const r of d.roads) if (r.bridge && /中央通り$/.test(r.name || '') && r.pts.every(([x, z]) => Math.hypot(x - C[0], z - C[1]) < 40)) r.flat = true;
  for (const q of [...(d.pillars?.piers || []), ...(d.pillars?.beams || [])]) if (Math.hypot(q[0] - 392.3, q[1] + 881.07) < 1) { q[0] -= 5.4 * .9766; q[1] -= 5.4 * .215; }
}
const ball = (s, M, x, y, z, a, b, c, hex, seg = 8) => s.add(new T.SphereGeometry(1, seg > 7 ? 7 : 5, seg > 7 ? 4 : 3).scale(a, b, c).translate(x, y, z).applyMatrix4(M), hex);
const rod = (s, M, x, y, z, X, Y, Z, r, q, hex, seg = 7) => { const a = new T.Vector3(x, y, z), b = new T.Vector3(X, Y, Z), g = new T.CylinderGeometry(q, r, a.distanceTo(b), Math.min(seg, 8), 1, seg < 12); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate(...a.add(b).multiplyScalar(.5).toArray()); s.add(g.applyMatrix4(M), hex); };
const slab = (s, M, x, y, z, w, h, d, hex, kind = 0) => s.add(new T.BoxGeometry(w, h, d).translate(x, y + h / 2, z).applyMatrix4(M), hex, kind);
// 上がすぼまる四角い柱
const taper = (s, M, y, h, a, b, hex, kind = 0, A = a, B = b) => { const g = new T.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, h, 4, 1).rotateY(Math.PI / 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setX(i, p.getX(i) * (up ? A : a)); p.setZ(i, p.getZ(i) * (up ? B : b)); } const q = g.toNonIndexed(); q.computeVertexNormals(); s.add(q.translate(0, y + h / 2, 0).applyMatrix4(M), hex, kind); };
const place = (x, y, z, turn) => new T.Matrix4().makeRotationY(turn).setPosition(x, y, z);   // turn 0 = +x を向く
function beast(s, M, wings) {   // 座った獅子(前足を丸い盾に)/ 麒麟(角と羽)
  const h = wings ? .22 : 0;
  ball(s, M, -.38, .40, .20, .42, .40, .24, IRON); ball(s, M, -.38, .40, -.20, .42, .40, .24, IRON);                        // 後ろ足のもも
  for (const e of [1, -1]) { ball(s, M, .02, .10, e * .30, .26, .10, .13, DARK, 6); rod(s, M, .28, 1.0, e * .22, .42, .08, e * .22, .15, .10, IRON); ball(s, M, .50, .09, e * .22, .19, .10, .13, DARK, 6); }
  rod(s, M, -.42, .42, 0, .22, 1.18, 0, .43, .36, IRON, 9); ball(s, M, .24, 1.02, 0, .34, .42, .36, WORN);                    // 胴・胸
  if (!wings) {
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ball(s, M, .16, 1.50 + Math.cos(a) * .30, Math.sin(a) * .32, .22, .22, .20, k % 2 ? DARK : IRON, 6); }   // たてがみ
    ball(s, M, .40, 1.10, 0, .15, .22, .30, DARK, 6);
    rod(s, M, .66, .52, .02, .82, .52, .02, .40, .40, WORN, 16); rod(s, M, .80, .52, .02, .87, .52, .02, .15, .13, IRON, 12); for (let k = 0; k < 4; k++) { const a = (k + .5) / 4 * Math.PI * 2; slab(s, M, .74, .46 + Math.sin(a) * .44, .02 + Math.cos(a) * .44, .13, .12, .12, WORN); }   // 丸い盾
  } else { rod(s, M, .20, 1.20, 0, .34, 1.72, 0, .25, .17, IRON); ball(s, M, .12, 1.52, 0, .13, .36, .10, DARK, 6); rod(s, M, .40, 2.02, 0, .22, 2.42, 0, .05, .015, WORN, 5); }
  ball(s, M, .36, 1.58 + h, 0, .27, .25, .24, IRON); slab(s, M, .60, 1.45 + h, 0, .26, .13, .27, WORN); slab(s, M, .56, 1.34 + h, 0, .22, .08, .24, DARK); for (const e of [1, -1]) { ball(s, M, .26, 1.80 + h, e * .17, .07, .11, .05, DARK, 5); ball(s, M, .54, 1.66 + h, e * .11, .06, .06, .06, WORN, 5); }   // 顔
  rod(s, M, -.75, .30, 0, -.92, 1.0, 0, .08, .13, DARK); ball(s, M, -.92, 1.16, 0, .15, .26, .15, WORN, 6);                  // 尾
  if (wings) for (const e of [1, -1]) for (let k = 0; k < 6; k++) { const a = .62 + k * .19, l = 1.35 - k * .13; const g = new T.PlaneGeometry(l, .20).translate(l / 2, 0, 0).rotateZ(Math.PI - a).rotateY(e * .42).translate(-.02 - k * .02, .92 + k * .05, e * .30); s.add(g.applyMatrix4(M), k % 2 ? WORN : IRON); }   // 広げた羽
}
export function buildNihonbashi(city) {
  const low = [], high = [], lamps = [], rails = [], L = S1 - S0, make = (f, list) => { const s = sculpt(); f(s); list.push(s.make(base)); }, base = frame(C[0], C[1], U[0], U[1]);
  const lantern = (s, x, y, z, r) => { const M = place(x, y, z, 0); rod(s, M, 0, 0, 0, 0, .28, 0, .12, .20, DARK); for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; rod(s, M, Math.cos(a) * .16, .28, Math.sin(a) * .16, Math.cos(a) * r, .28 + r * 1.7, Math.sin(a) * r, .02, .02, DARK, 3); } rod(s, M, 0, .28 + r * 1.75, 0, 0, .28 + r * 2.15, 0, r * 1.15, .05, IRON, 8); rod(s, M, 0, .28 + r * 2.1, 0, 0, .28 + r * 2.9, 0, .03, .01, IRON, 3); lamps.push([x, y + .28 + r * .95, z, r * .82]); };
  const post = (s, x, z, h, w) => { const M = place(x, 0, z, 0); taper(s, M.clone().setPosition(x, h[0], z), 0, .35, w * 1.5, w * 1.5, DARK); taper(s, M.clone().setPosition(x, h[0] + .35, z), 0, h[1], w, w, IRON, 0, w * .82, w * .82); for (const e of [1, -1]) { for (let k = 0; k < 2; k++) { const y = h[0] + .95 + k * h[1] * .3, r = .22 - k * .06; ball(s, M, e * w * .45, y, 0, .07, .46, r, k % 2 ? DARK : WORN, 6); ball(s, M, 0, y, e * w * .45, r, .46, .07, k % 2 ? DARK : WORN, 6); } } const t = h[0] + .35 + h[1]; for (const [k, a] of [[0, 1.12], [.16, 1.5], [.5, 1.28], [.62, 1.62]]) slab(s, M, 0, t - .5 + k, 0, w * a, .14, w * a, k > .4 ? DARK : IRON); for (const e of [1, -1]) { ball(s, M, e * w * .55, t - .16, 0, .13, .16, .18, WORN, 6); ball(s, M, 0, t - .16, e * w * .55, .18, .16, .13, WORN, 6); } lantern(s, x, t + .26, z, .34); };
  EDGE.forEach((z, side) => {
    const f = side ? 1 : -1;
    make((s) => {   // 手すり
      s.box((S0 + S1) / 2, .05, z, L, .34, .62, ROCK, 1); s.box((S0 + S1) / 2, .98, z, L, .20, .66, PALE, 4); s.box((S0 + S1) / 2, .93, z, L, .06, .50, DEEP);
      for (const [a, b] of [[S0 + 1, S0 + 11.7], [S0 + 12.7, MID - 1.4], [MID + 1.4, S1 - 12.7], [S1 - 11.7, S1 - 1]]) rails.push([a, b, z]);   // 手すり子は、切り抜きの絵を張った板
      for (const x of [S0 + 12.2, S1 - 12.2]) { s.box(x, .05, z, 1.05, 1.22, .78, ROCK, 1); s.box(x, 1.24, z, 1.2, .16, .92, PALE); const M = place(x, 0, z, 0); rod(s, M, 0, 1.4, 0, 0, 2.7, 0, .15, .08, IRON); lantern(s, x, 2.6, z, .22); for (const e of [1, -1]) { rod(s, M, 0, 2.0, 0, e * .52, 2.25, 0, .05, .04, DARK, 5); lantern(s, x + e * .52, 2.2, z, .19); } }
      // 真ん中: 背中合わせの麒麟と高い灯柱
      s.box(MID, .05, z, 2.9, 1.35, 1.05, ROCK, 1); s.box(MID, 1.36, z, 3.1, .20, 1.22, PALE); post(s, MID, z, [1.56, 3.5], .62); for (const e of [1, -1]) beast(s, place(MID + e * .62, 1.56, z, e > 0 ? 0 : Math.PI), true);
      // はし: 銘板の付いた親柱と獅子
      for (const [x, e] of [[S0, -1], [S1, 1]]) { taper(s, place(x, .05, z, 0), 0, .30, 2.45, 2.05, DEEP, 1); taper(s, place(x, .35, z, 0), 0, 1.55, 2.15, 1.75, ROCK, 1, 1.85, 1.5); taper(s, place(x, 1.9, z, 0), 0, .14, 2.0, 1.62, PALE, 0, 2.3, 1.9); s.box(x, 2.04, z, 2.3, .16, 1.9, PALE); s.box(x + e * .30, 2.2, z, 1.5, .12, 1.0, WORN);
        post(s, x - e * .55, z, [2.2, 3.2], .66); beast(s, place(x + e * .34, 2.32, z, e > 0 ? 0 : Math.PI).scale(new T.Vector3(.98, .98, .98)), false);
        s.box(x + e * 3.2, .05, z + f * .25, 4.6, .85, .5, ROCK, 1); s.box(x + e * 3.2, .88, z + f * .25, 4.8, .14, .66, PALE); }
    }, high);
    make((s) => {   // 川から見える横の面: 二連のアーチ
      const y0 = -4.3, rise = 3.1, P = 3.2, span = (L - P) / 2 - .6, R = (span * span / 4 + rise * rise) / (2 * rise), cy = y0 + rise - R, A = Math.asin(span / 2 / R), N = 20, Z = z + f * .34, at = (c, r, t) => [c + Math.sin(t) * r, cy + Math.cos(t) * r];
      for (const c of [MID - (span + P) / 2, MID + (span + P) / 2]) for (let i = 0; i < N; i++) { const a = -A + 2 * A * i / N, b = -A + 2 * A * (i + 1) / N, u = at(c, R, a), v = at(c, R, b); s.quad([...u, Z], [...v, Z], [v[0], .06, Z], [u[0], .06, Z], ROCK, 1);
        const q = Z + f * .14, k = [at(c, R, a + .003), at(c, R, b - .003), at(c, R + .85, b - .003), at(c, R + .85, a + .003)].map(([x, y]) => [x, Math.min(y, 0), q]); s.quad(...k, i % 2 ? PALE : ROCK, 4); s.quad([...u, Z], [...v, Z], [...v, q], [...u, q], DEEP, 4);
        if (side) s.quad([...u, EDGE[0]], [...v, EDGE[0]], [...v, z], [...u, z], 0x4f4a43, 1); }   // アーチの裏
      for (const [x, w] of [[MID, P], [S0 - 1, 3.4], [S1 + 1, 3.4]]) { s.box(x, WATER - .6, Z - f * .2, w, 5.7, .8, ROCK, 1); s.box(x, WATER - .6, Z, w + .5, 1.7, 1.3, DEEP, 1); }
      s.add(new T.CylinderGeometry(1.7, 1.9, 2.3, 10).translate(MID, WATER + .4, Z), DEEP, 1); s.box((S0 + S1) / 2, -.16, Z + f * .06, L + 3, .26, .5, PALE, 4); if (side) s.box(MID, WATER - .6, 0, P, 5.5, EDGE[1] - EDGE[0], 0x5c564e, 1);
    }, low);
  });
  // 「日本橋」の銘板(親柱)と、高架の表示板
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const q = c.getContext('2d'), F = '"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP","Noto Serif CJK JP",serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
  q.fillStyle = '#2f4a43'; q.fillRect(0, 0, 160, 512); q.strokeStyle = '#7fa596'; q.lineWidth = 7; q.strokeRect(12, 12, 136, 488); q.fillStyle = '#a9c6b8'; q.font = `900 112px ${F}`; [...'日本橋'].forEach((t, i) => q.fillText(t, 80, 116 + i * 140));
  q.fillStyle = '#1f6b72'; q.fillRect(170, 0, 342, 124); q.strokeStyle = '#c9a75a'; q.lineWidth = 8; q.strokeRect(178, 8, 326, 108); q.fillStyle = '#e2c477'; q.font = `900 80px ${F}`; [...'日本橋'].forEach((t, i) => q.fillText(t, 341 + (i - 1) * 98, 66));
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; const pos = [], uv = [], nor = [];
  const plate = (M, w, h, [u0, v0, u1, v1]) => { const g = new T.PlaneGeometry(w, h).toNonIndexed().applyMatrix4(M).applyMatrix4(base), a = g.attributes; pos.push(...a.position.array); nor.push(...a.normal.array); for (let i = 0; i < a.uv.count; i++) uv.push(u0 + (u1 - u0) * a.uv.getX(i), v0 + (v1 - v0) * a.uv.getY(i)); };
  for (const z of EDGE) for (const [x, e] of [[S0, -1], [S1, 1]]) { plate(place(x + e * 1.075, 1.12, z, e * Math.PI / 2).multiply(new T.Matrix4().makeRotationX(-.095)), .52, 1.32, [0, 0, 160 / 512, 1]); const f = Math.sign(-z); plate(place(x, 1.12, z + f * .885, f > 0 ? 0 : Math.PI).multiply(new T.Matrix4().makeRotationX(-.08)), .52, 1.32, [0, 0, 160 / 512, 1]); }
  plate(place(-16.35, 12.5, 0, -Math.PI / 2 + .16), 4.0, 1.45, [170 / 512, 388 / 512, 1, 1]); plate(place(15.55, 11.9, 0, Math.PI / 2 + .09), 4.0, 1.45, [170 / 512, 388 / 512, 1, 1]);
  const join = (list) => { const o = new T.BufferGeometry(); for (const k of Object.keys(list[0].attributes)) { const n = list[0].attributes[k].itemSize, a = new Float32Array(list.reduce((t, g) => t + g.attributes[k].array.length, 0)); let i = 0; for (const g of list) { a.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new T.BufferAttribute(a, n)); } return o; };
  const put = (g, m, name, order = 0) => { const o = new T.Mesh(g, m); o.name = name; o.matrixAutoUpdate = false; o.renderOrder = order; o.userData.noLift = true; city.add(o); return o; };
  put(join(high), stone('TokyoNihonbashi'), 'tokyo-nihonbashi'); const own = [put(join(low), stone('TokyoNihonbashiArch'), 'tokyo-nihonbashi-water', -1.79)];
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); put(g, new T.MeshLambertMaterial({ map }), 'tokyo-nihonbashi'); }
  { const k = document.createElement('canvas'); k.width = 64; k.height = 128; const w = k.getContext('2d'), G = w.createLinearGradient(12, 0, 52, 0); G.addColorStop(0, '#8f897c'); G.addColorStop(.4, '#d2ccbf'); G.addColorStop(1, '#8a8477'); w.fillStyle = G; w.fillRect(12, 0, 40, 12); w.fillRect(12, 114, 40, 14); w.beginPath(); w.moveTo(22, 10); w.bezierCurveTo(22, 46, 8, 62, 12, 86); w.bezierCurveTo(14, 104, 22, 104, 20, 116); w.lineTo(44, 116); w.bezierCurveTo(42, 104, 50, 104, 52, 86); w.bezierCurveTo(56, 62, 42, 46, 42, 10); w.fill();
    const tex = new T.CanvasTexture(k); tex.colorSpace = T.SRGBColorSpace; tex.wrapS = T.RepeatWrapping; tex.anisotropy = 4; const P = [], V = [], N = [];
    for (const [a, b, z] of rails) for (const e of [.07, -.07]) { const n = Math.round((b - a) / .40), Q = [[a, .38, 0, 0], [b, .38, n, 0], [b, .97, n, 1], [a, .38, 0, 0], [b, .97, n, 1], [a, .97, 0, 1]]; for (const [x, y, u, v] of Q) { const t = new T.Vector3(x, y, z + e).applyMatrix4(base), d = Math.sign(e); P.push(t.x, t.y, t.z); V.push(u, v); N.push(-U[1] * d, 0, U[0] * d); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); put(g, new T.MeshLambertMaterial({ map: tex, alphaTest: .5, side: T.DoubleSide }), 'tokyo-nihonbashi'); }
  const bulb = new T.MeshLambertMaterial({ color: 0xe6e2d2, emissive: 0xffdca0, emissiveIntensity: 0 }), glow = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), bulb, lamps.length), M = new T.Matrix4(); lamps.forEach(([x, y, z, r], i) => glow.setMatrixAt(i, M.makeScale(r, r * 1.15, r).setPosition(x, y, z).premultiply(base))); glow.name = 'tokyo-nihonbashi-water'; glow.frustumCulled = false; glow.userData.noLift = true; city.add(glow); own.push(glow);
  let was = null; city.userData.lineside = [...(city.userData.lineside || []), { update(p, night) { const on = Math.hypot(p.x - C[0], p.z - C[1]) < 520; for (const o of own) o.visible = on; if (night !== was) { was = night; bulb.emissiveIntensity = night ? 1.4 : 0; } } }];
}
