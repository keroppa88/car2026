// 築地本願寺: 国の 3D 都市モデルの形に、石の壁・緑青の丸屋根・正面の半円の飾り・柱と階段・塔のとがりを足す(利用者の写真から)
import * as T from '../lib/three.module.js';
const C = [210, 1062], U = [-.685246, -.728312], V = [.728312, -.685246];   // u: 正面(新大橋通り)の向き、v: 横
const at = (u, v) => [C[0] + U[0] * u + V[0] * v, C[1] + U[1] * u + V[1] * v];
export const COPPER = 0x5d9a8a, STONE = 0xc9ba9c;
// 前庭の中か(もとの地図の芝や木を置かない)
export const inCourt = (x, z) => { const a = x - C[0], b = z - C[1], u = a * U[0] + b * U[1], v = a * V[0] + b * V[1]; return u > 24 && u < 94 && v > -48 && v < 46; };
// その三角形は何か: 'copper'(緑青の屋根) / 'roof' / 'temple'(石の壁)
export function honganjiPart(A, B, D, N) {
  const x = (A.x + B.x + D.x) / 3 - C[0], z = (A.z + B.z + D.z) / 3 - C[1], u = x * U[0] + z * U[1], v = x * V[0] + z * V[1], y = (A.y + B.y + D.y) / 3, front = Math.abs(N.x * U[0] + N.z * U[1]) > .8;
  const vault = u > -5 && u < 18 && v > -2 && v < 13 && y > 21.5 || u > 32 && u < 39 && v > 3 && v < 6.5 && y > 13 || u > -16 && u < 1 && (v > -56 && v < -47 || v > 56 && v < 65) && y > 12.5;
  if (vault) return front ? 'stone' : 'copper'; if (Math.hypot(u - 20, v + 34.5) < 4 && y > 11.5 || Math.hypot(u - 20.5, v - 44.3) < 4 && y > 11.5) return 'stone';
  return Math.abs(N.y) > .5 ? 'roof' : 'temple';
}
export function addHonganji(g) {
  const parts = new Map(), put = (geo, hex) => { const q = geo.index ? geo.toNonIndexed() : geo; if (!parts.has(hex)) parts.set(hex, { p: [], n: [] }); const o = parts.get(hex); o.p.push(...q.attributes.position.array); o.n.push(...q.attributes.normal.array); geo.dispose(); };
  // ローカル(x = v 横, y = 高さ, z = u 正面)→ 世界
  const M = new T.Matrix4().makeBasis(new T.Vector3(V[0], 0, V[1]), new T.Vector3(0, 1, 0), new T.Vector3(U[0], 0, U[1])).setPosition(C[0], 0, C[1]), flip = M.determinant() < 0;
  const add = (geo, x, y, z, hex, rx = 0, ry = 0) => { let q = geo.index ? geo.toNonIndexed() : geo; if (rx) q.rotateX(rx); if (ry) q.rotateY(ry); q.translate(x, y, z); if (flip) { for (const n of ['position', 'normal']) { const a = q.attributes[n].array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } } } q.applyMatrix4(M); put(q, hex); };
  const box = (x, y, z, w, h, d, hex) => add(new T.BoxGeometry(w, h, d), x, y + h / 2, z, hex), L = 0xd8cbaf, S = STONE, dark = 0x3b3630;
  // 丸屋根の正面: 半円の輪を重ね、中に蓮の花びらの筋
  const arch = (x, y, z, r, k = 1) => {
    add(new T.CircleGeometry(r, 28, 0, Math.PI), x, y, z + .06, S); for (const [a, w, d, h] of [[r, .55 * k, .7, L], [r * .80, .28 * k, .35, L], [r * .62, .24 * k, .3, L]]) add(new T.TorusGeometry(a, w / 2, 6, 28, Math.PI), x, y, z + d / 2, h);
    for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12; add(new T.BoxGeometry(r * .52, .10 * k, .22).rotateZ(a), x + Math.cos(a) * r * .33, y + Math.sin(a) * r * .33, z + .16, L); }
    add(new T.ConeGeometry(.22 * k, 3.0 * k, 8), x, y + r + 1.6 * k, z - .2, COPPER); add(new T.SphereGeometry(.42 * k, 10, 8), x, y + r + .5 * k, z - .2, COPPER);
  };
  arch(5.45, 22.2, 17.9, 6.7); arch(5, 13.6, 38.4, 3.6, .7);
  for (const x of [-1.6, 12.4]) { add(new T.ConeGeometry(.3, 2.6, 8), x, 23.8, 16.2, COPPER); }
  // 正面の玄関: 柱と軒、大きな階段
  box(5, 11.6, 40, 13.4, 1.5, 6.4, L); box(5, 13.1, 40, 12, .5, 5.6, S); box(5, 5, 37.6, 11.6, 6.6, .5, dark);
  for (const x of [-1, 2.6, 7.4, 11]) { add(new T.CylinderGeometry(.55, .68, 6.6, 14), x, 8.3, 42.3, L); box(x, 5, 42.3, 1.7, .5, 1.7, S); box(x, 11.1, 42.3, 1.6, .5, 1.6, S); }
  for (let i = 0; i < 16; i++) box(5, 0, 43 + (15 - i) * .55 + .3, 12.6, .32 * (i + 1), .56, i % 2 ? 0xb9ae98 : 0xb1a68f); box(5, 0, 40.6, 14.4, 5.1, 5, S);
  for (const x of [-2.2, 12.2]) { box(x, 0, 47.3, 1.7, 3.4, 9.6, L); box(x, 3.4, 51, 1.9, 1.3, 2.2, S); }
  // 両わきの塔(インド風): 段・鐘の形・とがり
  for (const [x, z] of [[-34.5, 19.2], [44.3, 20.3]]) {
    box(x, 12, z, 7.6, 1.6, 7.6, S); box(x, 13.6, z, 6.4, 2.6, 6.4, L); box(x, 16.2, z, 7, .5, 7, S);
    add(new T.LatheGeometry([[3.0, 0], [3.1, .8], [2.7, 1.9], [2.2, 3.0], [1.5, 3.9], [1.15, 4.4], [1.35, 4.8], [.9, 5.3], [.6, 6.4], [.34, 7.6], [.16, 9.0], [0, 10.2]].map(([a, b]) => new T.Vector2(a, b)), 20), x, 16.7, z, L);
    for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { box(x + a * 3.25, 13.9, z + b * 3.25, a ? .12 : 2, 1.9, b ? .12 : 2, dark); }
  }
  // 前庭: まん中の石畳と、左右の丸い芝生
  const flat = (pts, y, hex) => { const s = new T.ShapeGeometry(new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z)))); add(s, 0, y, 0, hex, -Math.PI / 2); };
  const oval = (rx, rz, from, to, x0, z0) => Array.from({ length: 25 }, (_, i) => { const a = from + (to - from) * i / 24; return [x0 + Math.cos(a) * rx, z0 + Math.sin(a) * rz]; });
  flat([[-32, 53], [41, 53], [41, 92], [-32, 92]], .034, 0xa49b8a); for (const [a, b, x0] of [[-Math.PI / 2, Math.PI / 2, 13], [Math.PI / 2, Math.PI * 1.5, -3]]) { flat(oval(25, 16, a, b, x0, 72), .046, 0x8f8776); flat(oval(22.5, 13.6, a, b, x0 + Math.sign(x0 - 5), 72), .055, 0x77804a); }
  for (const x of [-4.5, 14.5]) { box(x, 0, 61, 1.3, 1.2, 1.3, S); add(new T.CylinderGeometry(.3, .42, 2.2, 8), x, 2.3, 61, L); box(x, 3.4, 61, 1.5, .3, 1.5, S); box(x, 3.7, 61, .9, .9, .9, L); add(new T.ConeGeometry(1.1, .8, 6), x, 5, 61, S); }   // 石灯籠
  for (const [hex, o] of parts) { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); const m = new T.Mesh(b, new T.MeshLambertMaterial({ color: hex, side: T.DoubleSide })); m.name = 'tokyo-honganji'; m.matrixAutoUpdate = false; m.userData.noLift = true; g.add(m); }
}
