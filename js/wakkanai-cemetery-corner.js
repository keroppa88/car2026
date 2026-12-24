// 墓地の北西の角。塗ってもらった形(m)をそのまま使う。
// 赤: 駐車場(道路と同じアスファルト)
export const cornerLot = [[-4796, -1857.75], [-4778.25, -1861.75], [-4775, -1836.75], [-4786.75, -1835.75], [-4789.75, -1834],
  [-4792.75, -1829.75], [-4794.75, -1827.25], [-4796.5, -1823.25], [-4797.75, -1819.25], [-4798.25, -1817.75], [-4806.75, -1814.75],
  [-4842, -1800.25], [-4846, -1809.25], [-4840.5, -1846], [-4838.25, -1855.5], [-4835.75, -1858], [-4833, -1860], [-4829.75, -1861], [-4798.5, -1857]];
// 白: 道・歩道・通路をなくす所(凸の六角形)
const closed = [[-4790.25, -1822.75], [-4783.25, -1831.5], [-4787, -1836], [-4790.5, -1834.5], [-4795.75, -1826.5], [-4796.75, -1822]];
// 水色: 墓地の白い通路をつなぐ線
const guide = [[-4784, -1828.25], [-4788, -1823]];

const around = (x, z, r = 0) => x > -4847 - r && x < -4774 + r && z > -1862 - r && z < -1800 + r;
function within(x, z, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) hit = !hit;
  }
  return hit;
}
export const onCornerLot = (x, z) => around(x, z) && within(x, z, cornerLot);
export const onClosedCorner = (x, z) => around(x, z) && within(x, z, closed);
// 駐車場の中か、ふちから r m 以内(木の枝が張り出さないように)
export function nearCornerLot(x, z, r) {
  if (!around(x, z, r)) return false;
  return within(x, z, cornerLot) || cornerLot.some(([a, b], i) => {
    const [c, d] = cornerLot[(i + 1) % cornerLot.length], u = c - a, v = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)));
    return Math.hypot(a + t * u - x, b + t * v - z) < r;
  });
}

// 白い所を切り取った残り。関係のない場所なら null。
export function outsideClosed(poly) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  if (x1 <= -4796.75 || x0 >= -4783.25 || z1 <= -1836 || z0 >= -1822) return null;
  const out = [];
  let rest = poly;
  for (let i = 0; i < closed.length && rest.length > 2; i++) {
    const [a, b] = closed[i], [c, d] = closed[(i + 1) % closed.length];
    const side = ([x, z]) => (c - a) * (z - b) - (d - b) * (x - a);   // 負なら六角形の外
    const inner = [], outer = [];
    let p = rest.at(-1), s = side(p) * turn;
    for (const q of rest) {
      const e = side(q) * turn;
      if (s * e < 0) {
        const t = s / (s - e), m = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
        inner.push(m); outer.push(m);
      }
      if (e >= 0) inner.push(q);
      if (e <= 0) outer.push(q);
      p = q; s = e;
    }
    if (outer.length > 2) out.push(outer);
    rest = inner;
  }
  return out;
}
const turn = Math.sign(closed.reduce((sum, [a, b], i) => {
  const [c, d] = closed[(i + 1) % closed.length];
  return sum + a * d - c * b;
}, 0));

// 2 本の道(幅 4 m)が角で突き当たっていた。白い所を通らないように、
// 角の 16 m 手前から丸く曲げて駐車場の中でつなぐ。座標は dm。
export function bendCemeteryRoad(roads) {
  const X = -47902, Z = -18295;
  const north = roads.find((r) => r[3] === -47133 && r.at(-2) === X && r.at(-1) === Z);
  const west = roads.find((r) => r[3] === X && r[4] === Z && r[5] === -48137);
  if (!north || !west) return;
  const unit = (x, z) => { const l = Math.hypot(x - X, z - Z); return [(x - X) / l, (z - Z) / l]; };
  const u = unit(north.at(-4), north.at(-3)), v = unit(west[5], west[6]);
  const reach = 160, half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2, r = reach * Math.tan(half);
  const m = Math.hypot(u[0] + v[0], u[1] + v[1]), far = r / Math.sin(half);
  const cx = X + (u[0] + v[0]) / m * far, cz = Z + (u[1] + v[1]) / m * far;
  const from = Math.atan2(Z + u[1] * reach - cz, X + u[0] * reach - cx);
  let sweep = Math.atan2(Z + v[1] * reach - cz, X + v[0] * reach - cx) - from;
  sweep = Math.atan2(Math.sin(sweep), Math.cos(sweep));
  const arc = [];
  for (let i = 0; i <= 8; i++) arc.push(cx + r * Math.cos(from + sweep * i / 8), cz + r * Math.sin(from + sweep * i / 8));
  north.splice(-2, 2, ...arc);
  west.splice(3, 2, ...arc.slice(-2));
  joint = arc.slice(-2).map((v) => v / 10);
}
let joint = null;
// 西の道は 16 m 短く始まる。電柱を元の場所のままにするため、その分だけ数え始めをずらす。
export const poleStart = (x, z) => joint && Math.hypot(x - joint[0], z - joint[1]) < .1 ? 8 + 29 - 16 : 8;

// 角で折り返していた墓地の通路を、水色の線でつなぎ直す。
export function linkCemeteryPath(paths) {
  for (const path of paths) {
    const i = path.findIndex(([x, z]) => x === -4790.2 && z === -1829.5);
    if (i < 1 || i > path.length - 2) continue;
    const [a, b] = guide, forward = path[i - 1][1] < path[i + 1][1];   // 北側の通路から入るか
    path.splice(i, 1, ...(forward ? [a, b] : [b, a]));
  }
}
export const pathJoints = guide;
