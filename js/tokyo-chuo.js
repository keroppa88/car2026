// 中央大橋: 白い塔(2 本の足が上で寄り、てっぺんは左右に開く)と、扇のように張ったケーブル、塔の下の橋脚。利用者の写真から。
import * as T from '../lib/three.module.js';
import { sculpt, stone, frame } from './tokyo-palace.js?v=5';
const C = [1293.9, 439.2], U = [.405, .914];   // 塔の真ん中(歩道が両わきにふくらむ所)、ローカル x = 佃の方、z = 川上から見て右
// 橋の道の真ん中の線(八丁堀の方 → 佃の方)
const LINE = [[1228.1, 342.9], [1254.8, 377.8], [1269, 396], [1275.2, 405], [1282.3, 416.6], [1286.6, 424.1], [1291.3, 434], [1296, 445.1], [1299.6, 455.3], [1303, 468], [1311.5, 505.5], [1326.3, 574.7]];
const WHITE = 0xe9ebec, SHADE = 0xcfd3d5, WIRE = 0x33383c, CONC = 0x9b988c;
// 塔の足の真ん中: 高さ y の時の、道の真ん中からの離れ
const P = [[-1.2, 15.6], [0, 15.4], [12, 11.3], [24, 6.9], [32, 3.9], [37, 2.5], [40, 2.5], [43, 3.4], [46.5, 5.2], [50, 7.6]], off = (y) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < y) i++; const [a, b] = P[i], [c, d] = P[i + 1]; return b + (d - b) * (y - a) / (c - a); };
const thick = (y) => { const t = Math.min(1, Math.max(0, y / 38)), up = Math.max(0, (y - 40) / 10); return [3.4 - 1.0 * t + .5 * up, 2.5 - .5 * t - .7 * up]; };   // [橋の向き, 横]
export function buildChuo(city) {
  const base = frame(C[0], C[1], ...U), high = sculpt(), wire = sculpt(), low = sculpt();
  for (const e of [1, -1]) {
    const ring = (y) => { const [a, b] = thick(y), z = off(y) * e, c = .42; return [[-a / 2, -b / 2 + c], [-a / 2 + c, -b / 2], [a / 2 - c, -b / 2], [a / 2, -b / 2 + c], [a / 2, b / 2 - c], [a / 2 - c, b / 2], [-a / 2 + c, b / 2], [-a / 2, b / 2 - c]].map(([x, d]) => [x, y, z + d]); };
    const Y = []; for (let y = -1.2; y < 50; y += y > 30 ? 1.7 : 3.9) Y.push(y); Y.push(50);
    for (let i = 0; i + 1 < Y.length; i++) { const a = ring(Y[i]), b = ring(Y[i + 1]); for (let k = 0; k < 8; k++) { const q = (k + 1) % 8; high.quad(a[k], b[k], b[q], a[q], k % 2 ? WHITE : SHADE); } }
    const t = ring(50); for (let k = 1; k < 7; k++) high.tri([t[0], t[k], t[k + 1]], WHITE);
    high.box(0, 0, 15.4 * e, 4.6, .35, 3.8, 0xb9b4aa);   // 足元の台
  }
  for (const y of [33.5, 36.5, 39.5]) high.box(0, y - .5, 0, 1.5, 1.0, off(y) * 2, SHADE);   // 寄った所で 2 本をつなぐ
  // ケーブル: 塔の上の方から、車道の両わきへ
  const inv = base.clone().invert(), way = new T.CurvePath(); for (let i = 0; i + 1 < LINE.length; i++) way.add(new T.LineCurve3(new T.Vector3(LINE[i][0], 0, LINE[i][1]), new T.Vector3(LINE[i + 1][0], 0, LINE[i + 1][1])));
  const L = way.getLength(); let s0 = 0; for (let i = 0, d = 1e9; i <= 400; i++) { const q = way.getPointAt(i / 400), k = Math.hypot(q.x - C[0], q.z - C[1]); if (k < d) { d = k; s0 = L * i / 400; } }
  for (const [dir, far] of [[-1, 62], [1, 112]]) for (let i = 0; i < 13; i++) {
    const s = 13 + (far - 13) * i / 12, y = 25 + 16 * i / 12, u = (s0 + dir * s) / L, q = way.getPointAt(u), g = way.getTangentAt(u);
    for (const e of [1, -1]) {
      const a = new T.Vector3(dir * thick(y)[0] / 2, y, off(y) * e), b = new T.Vector3(q.x - g.z * 9.2 * e, .1, q.z + g.x * 9.2 * e).applyMatrix4(inv), l = a.distanceTo(b);
      const c = new T.CylinderGeometry(.085, .085, l, 4, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); c.translate(...a.clone().add(b).multiplyScalar(.5).toArray()); wire.add(c, WIRE);
      wire.box(b.x, 0, b.z, .42, .55, .42, 0x8b8f90);
    }
  }
  // 橋脚: 両はしが丸い、横に長い台
  const cap = new T.Shape(), R = 3.6, H = 21; cap.moveTo(-R, -H); cap.lineTo(-R, H); cap.absarc(0, H, R, Math.PI, 0, true); cap.lineTo(R, -H); cap.absarc(0, -H, R, 0, -Math.PI, true);
  low.add(new T.ExtrudeGeometry(cap, { depth: 3.4, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, -6, 0), CONC); for (const e of [1, -1]) low.box(0, -2.6, 14.2 * e, 4.6, 2.1, 7, CONC);
  const put = (s, m, name, order = 0) => { const o = new T.Mesh(s.make(base), m); o.name = name; o.matrixAutoUpdate = false; o.renderOrder = order; o.userData.noLift = true; city.add(o); return o; };
  const tower = stone('TokyoChuo'), lit = [put(high, tower, 'tokyo-chuo')]; tower.emissive.set(0xbfd0e6); tower.emissiveIntensity = 0; lit.push(put(wire, stone('TokyoChuoWire'), 'tokyo-chuo')); const pier = put(low, stone('TokyoChuoPier'), 'tokyo-chuo-water', -1.79);
  let was = null; city.userData.lineside = [...(city.userData.lineside || []), { update(p, night) { pier.visible = Math.hypot(p.x - C[0], p.z - C[1]) < 700; if (night !== was) { was = night; tower.emissiveIntensity = night ? .34 : 0; } } }];   // 夜は下から照らされて白く見える
}
