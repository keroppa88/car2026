import * as T from '../lib/three.module.js';

// Two shops facing the station across the forecourt, after the supplied photo.
// Surveyed footprints: [centre x, centre z, width along the front, depth].
export const stationShops = [
  { key: '-41827,-19844', x: -4182.7, z: -1984.4, w: 11.8, d: 10.6, left: 6.45, right: 6.75 },
  { key: '-41682,-19839', x: -4168.2, z: -1983.9, w: 9, d: 12.6, left: 6.5, right: 6.85 },
];
const CREAM = 0xf3e6c6, FRAME = 0xf1f1ec, GLASS = 0x3f4c54, ROOF = 0x777c81, EDGE = 0x54595e;

export function addStationShops(root, height) {
  const group = new T.Group();
  group.name = 'Wakkanai station shops';
  group.position.set(-4175, 0, -1984);
  root.add(group);
  const boxes = [], dummy = new T.Object3D();
  function box(x, y, z, w, h, d, color) {
    dummy.position.set(x + 4175, y, z + 1984);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    boxes.push([dummy.matrix.clone(), color]);
  }
  // Front elevation with a slightly sloping top, extruded over the depth.
  function prism(points, x, y, z, depth, color) {
    const shape = new T.Shape(points.map(([a, b]) => new T.Vector2(a, b)));
    const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    const obj = new T.Mesh(geo, new T.MeshLambertMaterial({ color }));
    obj.position.set(x + 4175, y, z + 1984);
    group.add(obj);
  }
  function label(x, y, z, w, h, paint, clear = false) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * 160);
    canvas.height = Math.round(h * 160);
    const c = canvas.getContext('2d');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    paint(c, canvas.width, canvas.height);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const obj = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map, transparent: clear, depthWrite: !clear }));
    obj.position.set(x + 4175, y, z + 1984);
    group.add(obj);
  }
  const fronts = stationShops.map((s) => {
    const { x, z, w, d, left, right } = s, front = z + d / 2, half = w / 2;
    // Stand on the raised pavement, 15 cm above the survey ground.
    const y = Math.max(...[-half, 0, half].map((u) => height(x + u, front))) + 0.17;
    prism([[-half, -1], [half, -1], [half, right], [-half, left]], x, y, z - d / 2, d, CREAM);
    const e = 0.28, k = (right - left) / w, lo = left - e * k, hi = right + e * k;
    prism([[-half - e, lo], [half + e, hi], [half + e, hi + 0.12], [-half - e, lo + 0.12]], x, y, z - d / 2 - e, d + 2 * e, ROOF);
    prism([[-half - e, lo - 0.16], [half + e, hi - 0.16], [half + e, hi + 0.14], [-half - e, lo + 0.14]], x, y, front + e, 0.05, EDGE);
    const at = (u, h, out, W, H, D, color) => box(x + u, y + h, front + out, W, H, D, color);
    const side = (sign, v, h, W, H) => {   // window on an end wall, v from the front
      box(x + sign * (half + 0.03), y + h, front - v, 0.07, H + 0.14, W + 0.14, FRAME);
      box(x + sign * (half + 0.05), y + h, front - v, 0.07, H, W, GLASS);
      box(x + sign * (half + 0.07), y + h, front - v, 0.07, H, 0.06, FRAME);
    };
    const back = (u, h, W, H) => {
      box(x + u, y + h, z - d / 2 - 0.03, W + 0.14, H + 0.14, 0.07, FRAME);
      box(x + u, y + h, z - d / 2 - 0.05, W, H, 0.07, GLASS);
    };
    const window = (u, h, W, H) => {
      at(u, h, 0.03, W + 0.16, H + 0.16, 0.07, FRAME);
      at(u, h, 0.05, W, H, 0.07, GLASS);
      at(u, h, 0.075, 0.07, H, 0.06, FRAME);
    };
    // Full-height glass doors: white frame, dark panes, stiles and pull bars.
    const doors = (u, W, n, H = 2.3) => {
      at(u, H / 2 + 0.03, 0.04, W + 0.2, H + 0.2, 0.09, FRAME);
      at(u, 0.04, 0.32, W + 0.4, 0.08, 0.6, 0xa3a49f);
      const p = W / n;
      for (let i = 0; i < n; i++) {
        const c = u + (i + 0.5 - n / 2) * p;
        at(c, H / 2 + 0.06, 0.07, p - 0.09, H - 0.12, 0.07, GLASS);
        at(c + (i % 2 ? -1 : 1) * (p / 2 - 0.15), 1.08, 0.125, 0.035, 0.5, 0.05, 0xc9ccce);
      }
    };
    at(0, 0.03, 0.02, w + 0.02, 0.34, 0.05, 0x83857f);
    return { s, x, y, front, half, at, side, back, window, doors };
  });

  // West: ひとしの店.
  {
    const { x, y, front, at, side, back, window, doors } = fronts[0];
    at(-5.05, 1.35, 0.05, 1.55, 2.7, 0.1, 0xcdb998);
    doors(-2.65, 2.9, 4);
    doors(3.1, 2.9, 4);
    at(-3.35, 2.82, 0.5, 5.1, 0.2, 1.05, ROOF);
    at(-3.35, 2.68, 0.98, 5.1, 0.12, 0.1, EDGE);
    window(-4.9, 4.9, 0.85, 1.25);
    window(-1.9, 4.9, 1.7, 1.25);
    window(3.1, 4.9, 1.9, 1.25);
    for (const v of [2.6, 5.4]) { side(1, v, 4.9, 1.3, 1.1); side(1, v, 1.55, 1.3, 1.25); }
    side(-1, 3.4, 4.9, 1.5, 1.1);
    back(-2.8, 4.9, 1.6, 1.1); back(2.8, 4.9, 1.6, 1.1); back(2.8, 1.6, 1.4, 1);
    label(x - 2.65, y + 2.12, front + 0.17, 2.9, 0.48, (c, w, h) => {
      c.fillStyle = '#2b4a86'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff'; c.font = `bold ${h * 0.68}px sans-serif`; c.fillText('お 食 事', w / 2, h * 0.53);
    });
    label(x + 0.3, y + 2.35, front + 0.04, 0.62, 3, (c, w, h) => {
      c.fillStyle = '#23262b'; c.font = `bold ${w * 0.86}px serif`;
      [...'ひとしの店'].forEach((t, i) => c.fillText(t, w / 2, h * (i + 0.5) / 5));
    }, true);
  }
  // East: たからや.
  {
    const { x, y, front, at, side, back, window, doors } = fronts[1];
    doors(-3.05, 2.3, 2);
    doors(-0.4, 2.3, 2);
    doors(2.95, 1.8, 2);
    window(-2.5, 5, 1.7, 1.2);
    window(2.5, 5, 1.8, 1.2);
    for (const v of [2.8, 6.4, 10]) side(1, v, 4.95, 1.4, 1.1);
    side(1, 6.4, 1.6, 1.4, 1.1); side(-1, 3, 4.95, 1.4, 1.1); side(-1, 8, 4.95, 1.4, 1.1);
    back(-2.2, 4.95, 1.5, 1.1); back(2.2, 4.95, 1.5, 1.1); back(1.8, 1.6, 1.3, 1);
    // Rounded shingle hood over the entrance.
    const hood = new T.Mesh(new T.CylinderGeometry(1.28, 1.28, 0.95, 14, 1, false, -Math.PI / 2, Math.PI),
      [0x4b4441, 0x9a7350, 0x9a7350].map((color) => new T.MeshLambertMaterial({ color, side: T.DoubleSide })));
    hood.rotation.x = Math.PI / 2;
    hood.rotation.y = Math.PI;
    hood.scale.z = 0.8;
    hood.position.set(x + 2.95 + 4175, y + 2.5, front + 0.47 + 1984);
    group.add(hood);
    at(2.95, 2.47, 0.47, 2.7, 0.1, 0.98, EDGE);
    for (const u of [-1, 1]) at(-0.35 + u * 1.92, 3.72, 0.09, 0.42, 0.78, 0.16, 0x4b4441);
    label(x - 0.35, y + 3.72, front + 0.1, 3.4, 0.9, (c, w, h) => {
      c.fillStyle = '#f6eed6'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#b8506d'; c.font = `bold ${h * 0.24}px sans-serif`; c.fillText('ラーメン', w / 2, h * 0.19);
      c.font = `bold ${h * 0.52}px sans-serif`; c.fillText('た か ら や', w / 2, h * 0.63);
    });
  }
  const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), boxes.length);
  boxes.forEach(([m, c], i) => { batch.setMatrixAt(i, m); batch.setColorAt(i, new T.Color(c)); });
  group.add(batch);
}
