import { ROOF } from './wakkanai-palette.js';
import * as T from '../lib/three.module.js';

// OSM ways 255202719 and 314993283. X increases towards Route 106.
// Keep the footprint recesses open, including the courtyard on the north side.
const main = [
  [-4473.5, -1484.6],
  [-4424.4, -1484.6],
  [-4424.5, -1473.1],
  [-4386.1, -1473],
  [-4386.1, -1454.2],
  [-4403.8, -1454.2],
  [-4403.8, -1446.5],
  [-4455.2, -1446.6],
  [-4455.2, -1460.6],
  [-4446.1, -1460.6],
  [-4446.1, -1471.5],
  [-4473.6, -1471.6],
];
const annex = [
  [-4435.8, -1505.7],
  [-4435.8, -1493.1],
  [-4428.5, -1493.1],
  [-4428.5, -1488.1],
  [-4435.7, -1488.1],
  [-4435.7, -1489.5],
  [-4457.3, -1489.5],
  [-4457.3, -1484.8],
  [-4461.8, -1484.8],
  [-4461.8, -1496.5],
  [-4467, -1496.5],
  [-4467, -1488.5],
  [-4472.3, -1488.5],
  [-4472.3, -1509],
  [-4468.1, -1509],
  [-4468.1, -1503.3],
  [-4457.8, -1503.3],
  [-4457.8, -1499.5],
  [-4439, -1499.5],
  [-4439, -1507.7],
  [-4437.2, -1507.7],
  [-4437.2, -1518.5],
  [-4427.3, -1518.5],
  [-4427.3, -1505.7],
];
const cream = 0xd8d8d8,
  trim = 0xeeeeee,
  glass = 0x505050,
  grey = 0xa9a9a9;

export function hospital(root, height, inside) {
  const group = new T.Group();
  group.name = '市立稚内病院';
  group.position.set(-4430, 0, -1465);
  root.add(group);
  const boxes = [],
    obj = new T.Object3D();
  function box(x, y, z, w, h, d, c, angle = 0) {
    obj.position.set(x + 4430, y, z + 1465);
    obj.rotation.y = angle;
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    boxes.push([obj.matrix.clone(), c]);
  }
  function base(poly, roof, colour) {
    const shape = new T.Shape(poly.map(([x, z]) => new T.Vector2(x + 4430, -z - 1465)));
    const geo = new T.ExtrudeGeometry(shape, { depth: roof - 6, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(geo, [new T.MeshLambertMaterial({ color: ROOF }), new T.MeshLambertMaterial({ color: colour })]);
    mesh.position.y = 6;
    group.add(mesh);
    for (let i = 0; i < poly.length; i++) {
      const [x, z] = poly[i],
        [u, v] = poly[(i + 1) % poly.length];
      const len = Math.hypot(u - x, v - z),
        a = -Math.atan2(v - z, u - x);
      box((x + u) / 2, roof + 0.13, (z + v) / 2, len + 0.15, 0.32, 0.22, trim, a);
      const n = Math.floor(len / 3.55);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n,
          px = x + (u - x) * t,
          pz = z + (v - z) * t;
        for (let y = roof - 2.25; y > height(px, pz) + 1.25; y -= 3.8) {
          box(px, y, pz, 2.15, 1.65, 0.16, glass, a);
          box(px, y - 0.88, pz, 2.36, 0.14, 0.28, trim, a);
        }
      }
    }
  }
  base(main, 16.1, cream);
  base(annex, 17.4, 0xc1c1c1);
  // The two-storey podium carries five ward floors. Heights are approximations.
  function ward(x, z, w, d, bottom, floors, colour) {
    const h = 3.8 * floors,
      top = bottom + h;
    box(x, bottom + h / 2, z, w, h, d, colour);
    box(x, top + 0.16, z, w + 0.45, 0.38, d + 0.45, ROOF);
    box(x, top + 0.38, z, w - 1, 0.12, d - 1, ROOF);
    for (const axis of [0, 1])
      for (const side of [-1, 1]) {
        const length = axis ? d : w,
          n = Math.floor(length / 3.35);
        for (let j = 0; j < floors; j++) {
          const level = bottom + 2 + j * 3.8;
          for (let k = 0; k < n; k++) {
            const offset = ((k + 0.5) / n - 0.5) * (length - 1.1);
            const a = axis ? x + (side * w) / 2 : x + offset,
              b = axis ? z + offset : z + (side * d) / 2;
            box(a, level, b, axis ? 0.15 : 2.32, 1.78, axis ? 2.32 : 0.15, glass);
            box(a, level + 0.49, b, axis ? 0.18 : 2.32, 0.52, axis ? 2.32 : 0.18, 0x868686);
          }
          box(
            axis ? x + (side * w) / 2 : x,
            level - 1.05,
            axis ? z : z + (side * d) / 2,
            axis ? 0.42 : w,
            0.2,
            axis ? d : 0.42,
            trim,
          );
        }
      }
  }
  ward(-4425.45, -1459.9, 42.2, 24.8, 16.1, 5, 0xd1d1d1);
  ward(-4449, -1477.9, 48, 12.2, 16.1, 3, 0xc7c7c7);
  ward(-4450.6, -1453.7, 8.7, 12.6, 16.1, 2, cream);
  ward(-4432.45, -1512.1, 9.1, 12, 17.4, 2, 0xbababa);
  // Stairs, service penthouse and roof plant.
  box(-4437, 26, -1473, 6.6, 20, 2.1, 0x7f7f7f);
  box(-4437, 26, -1474.1, 3.8, 18, 0.2, glass);
  box(-4437, 36.85, -1469, 8, 3.45, 8, cream);
  box(-4437, 38.65, -1469, 8.45, 0.23, 8.45, ROOF);
  for (let k = 0; k < 4; k++) box(-4427 + k * 4, 36.1, -1469, 2.7, 1.3, 3.4, 0x8a8a8a);
  box(-4454, 28.8, -1478, 10, 2.5, 6, grey);
  // Road frontage and covered entrance.
  box(-4386, 9.58, -1464, 0.45, 3.85, 9, glass);
  for (let i = -3; i <= 3; i++) box(-4385.76, 9.58, -1464 + i * 1.48, 0.09, 3.85, 0.09, trim);
  box(-4385.76, 10.65, -1464, 0.1, 0.1, 9, trim);
  box(-4383.4, 11.67, -1464, 5.7, 0.5, 12, ROOF);
  const posts = [];
  for (const z of [-1469.6, -1458.4]) {
    const foot = height(-4381, z) - 0.12;
    box(-4381, (foot + 11.5) / 2, z, 0.36, 11.5 - foot, 0.36, 0x979797);
    posts.push([-4381, z]);
  }
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 144;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, 1024, 144);
  ctx.fillStyle = '#3f3f3f';
  ctx.font = 'bold 98px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('市 立 稚 内 病 院', 512, 108);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(new T.PlaneGeometry(11.5, 1.62), new T.MeshLambertMaterial({ map: tex }));
  sign.position.set(44.1, 12.97, 1);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);
  const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), boxes.length);
  boxes.forEach(([m, c], i) => {
    batch.setMatrixAt(i, m);
    batch.setColorAt(i, new T.Color(c));
  });
  group.add(batch);
  return (x, z, r) => {
    if (x < -4476 || x > -4379 || z < -1520 || z > -1445) return false;
    if (posts.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < (0.2 + r) ** 2)) return true;
    for (const poly of [main, annex]) {
      if (inside(x, z, poly)) return true;
      for (let i = 0; i < poly.length; i++) {
        const [a, b] = poly[i],
          [u, v] = poly[(i + 1) % poly.length],
          dx = u - a,
          dz = v - b;
        const t = T.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1);
        if ((a + t * dx - x) ** 2 + (b + t * dz - z) ** 2 <= r * r) return true;
      }
    }
    return false;
  };
}

export const hospitalOutlines=[main,annex];
