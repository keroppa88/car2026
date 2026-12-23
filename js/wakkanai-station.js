import { ROOF } from './wakkanai-palette.js';
import * as T from '../lib/three.module.js';

// Survey sketch coordinates in Wakkanai map metres. The station faces north-west.
const west = [
  [-4189.5, -1896.5],
  [-4137.25, -1919.5],
  [-4138.25, -1849.25],
  [-4155.75, -1849.25],
  [-4156.5, -1873.5],
  [-4190, -1873.25],
];
const east = [
  [-4134.25, -1920.25],
  [-4134, -1905.5],
  [-4128.5, -1905.5],
  [-4131.25, -1784.5],
  [-4124.75, -1784.5],
  [-4122.25, -1905.75],
  [-4113.75, -1905.75],
  [-4114.5, -1931.25],
];
const upper = [
  [-4155.5, -1911.25],
  [-4154.25, -1850.75],
  [-4138, -1850.5],
  [-4137.75, -1919.25],
];
const hall = [east[0], east[1], east[6], east[7]];
const platform = east.slice(2, 6);
const white = 0xe7e7e7,
  stone = 0xcbcbcb,
  steel = 0x818181,
  dark = 0x353535;

// Only level the station site. Blend back to the local DEM in the forecourt.
export function prepareStation(roads, h) {
  for (let j = 278; j <= 289; j++)
    for (let i = 337; i <= 345; i++) {
      const x = (i - 600) * 16,
        z = (j - 400) * 16;
      const d = Math.hypot(Math.max(-4190 - x, x + 4105, 0), Math.max(-1950 - z, z + 1784, 0));
      const k = j * 1201 + i;
      h[k] += (2.8 - h[k]) * Math.max(0, 1 - d / 24);
    }
  // Join the three consecutive rotary ways so both edges share the same mitres.
  const pieces = [
    [-41974, -19143],
    [-41543, -19577],
    [-41756, -19181],
  ].map(([x, z]) => roads.find((r) => r[0] === 45 && r[3] === x && r[4] === z));
  if (pieces.every(Boolean)) {
    const [head, ...tail] = pieces;
    for (const part of tail) {
      head.push(...part.slice(5));
      roads.splice(roads.indexOf(part), 1);
    }
  }
}

export function addStation(root, inside) {
  const site = new T.Group();
  site.name = 'Wakkanai Station';
  site.position.set(-4130, 2.8, -1900);
  root.add(site);
  const boxes = [],
    temp = new T.Object3D();
  const posts = [];
  function box(x, y, z, w, h, d, color, yaw = 0) {
    temp.position.set(x + 4130, y, z + 1900);
    temp.scale.set(w, h, d);
    temp.rotation.set(0, yaw, 0);
    temp.updateMatrix();
    boxes.push([temp.matrix.clone(), color]);
  }
  function slab(points, bottom, top, color) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x + 4130, -z - 1900)));
    const geo = new T.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const obj = new T.Mesh(geo, new T.MeshLambertMaterial({ color }));
    obj.position.y = bottom;
    site.add(obj);
  }
  function edge([x, z], [u, v]) {
    const yaw = -Math.atan2(v - z, u - x),
      len = Math.hypot(u - x, v - z);
    const dx = (u - x) / len,
      dz = (v - z) / len;
    const point = (s, t) => [x + dx * s + dz * t, z + dz * s - dx * t];
    function part(s, t, y, w, h, d, c) {
      const [a, b] = point(s, t);
      box(a, y, b, w, h, d, c, yaw);
    }
    return { yaw, len, point, part };
  }
  // Two storeys of glazing with a continuous white eave and recessed doors.
  function facade(a, b, entry = false, awning = false) {
    const { len, part, point, yaw } = edge(a, b);
    const n = Math.ceil(len / 2.35),
      bay = len / n;
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * bay;
      part(s, 0.066, 2.05, bay, 3.65, 0.12, i % 4 === 1 ? 0x454545 : 0x3b3b3b);
      part(s, 0.08, 6.16, bay, 3.55, 0.14, i % 3 === 1 ? 0x7e7e7e : 0x707070);
      part(s, 0.16, 7.47, bay, 0.78, 0.045, 0x979797);
    }
    for (let i = 0; i <= n; i++) part(i * bay, 0.17, 4.14, 0.1, 7.95, 0.16, stone);
    part(len / 2, 0.12, 8.15, len + 0.12, 0.49, 0.41, white);
    part(len / 2, 0.16, 4.16, len + 0.12, 0.46, 0.48, white);
    if (awning) {
      part(len / 2, 1.93, 4.02, len + 0.22, 0.24, 4.12, ROOF);
      part(len / 2, 3.95, 4.12, len + 0.22, 0.38, 0.18, white);
      for (let s = 1.6; s < len; s += 7.2) {
        part(s, 3.55, 1.89, 0.19, 4.1, 0.19, white);
        posts.push(point(s, 3.55));
      }
    }
    if (!entry) return;
    const mid = len / 2;
    for (const offset of [-2.2, -1.1, 0, 1.1, 2.2]) part(mid + offset, 0.29, 1.7, 0.09, 3.4, 0.21, white);
    part(mid, 0.29, 3.32, 5, 0.13, 0.21, white);
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 144;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, 1024, 144);
    ctx.fillStyle = '#5d5d5d';
    ctx.font = 'bold 96px sans-serif';
    ctx.fillText('JR', 46, 107);
    ctx.fillStyle = '#1f1f1f';
    ctx.font = 'bold 87px sans-serif';
    ctx.fillText('稚 内 駅', 220, 105);
    ctx.font = 'bold 37px sans-serif';
    ctx.fillText('WAKKANAI STATION', 585, 90);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    const sign = new T.Mesh(new T.PlaneGeometry(8.6, 1.21), new T.MeshLambertMaterial({ map: tex }));
    const [sx, sz] = point(mid, 4.075);
    sign.rotation.y = yaw + Math.PI;
    sign.position.set(sx + 4130, 4.25, sz + 1900);
    site.add(sign);
  }
  slab(west, -0.6, 8.35, stone);
  slab(hall, -0.6, 8.35, white);
  slab(west, 8.35, 8.56, ROOF);
  slab(hall, 8.35, 8.56, ROOF);
  // The two station wings share a sheltered entrance.
  box(-4135.75, 4.02, -1912.6, 3.6, 0.25, 14, ROOF);
  facade(west[0], west[1], false, true);
  facade(west[5], west[0]);
  facade(hall[0], hall[3], true, true);
  facade(hall[3], hall[2]);
  slab(upper, 8.54, 18.4, white);
  slab(upper, 18.4, 18.62, ROOF);
  for (const [a, b] of [
    [upper[0], upper[1]],
    [upper[2], upper[3]],
  ]) {
    const { part, len } = edge(a, b);
    for (const y of [10.1, 13.4, 16.7]) part(len / 2, -0.06, y, len - 1.8, 1.28, 0.15, dark);
  }
  const front = edge(upper[0], upper[3]);
  front.part(front.len * 0.5, 0.075, 13.48, 0.85, 9.86, 0.18, dark);
  box(-4173, 9.28, -1886, 17, 1.5, 9, stone);
  box(-4173, 10.11, -1886, 17.2, 0.16, 9.2, ROOF);
  // Platform, canopy and the single dead-end track.
  slab(platform, -0.55, 1.05, 0x999999);
  slab(platform, 4.92, 5.21, ROOF);
  const rail = edge(platform[0], platform[1]);
  rail.part(rail.len / 2, 0.65, 1.07, rail.len, 0.04, 0.34, 0xb6b6b6);
  for (let s = 3; s < rail.len; s += 8) {
    rail.part(s, 3.1, 3, 0.28, 4, 0.28, white);
    rail.part(s, 3.1, 4.76, 0.26, 0.3, 5.9, stone);
  }
  function track(a, b, monument) {
    const { part, len } = edge(a, b);
    part(len / 2, 0, 0.045, len, 0.12, 2.9, 0x626465);
    for (let s = 0.25; s < len; s += 0.75) part(s, 0, 0.125, 0.21, 0.12, 2.15, 0x604f40);
    for (const side of [-1, 1])
      part(len / 2, side * 0.534, 0.22, len, 0.13, 0.095, monument ? 0xafafaf : steel);
    if (monument) {
      for (const side of [-1, 1]) part(1.2, side * 0.534, 0.7, 0.24, 1.15, 0.18, 0xb0b0b0);
      part(1.2, 0, 1.18, 0.24, 0.22, 1.82, 0xb5b5b5);
    }
  }
  track([-4130.25, -1905.4], [-4133, -1784.5], false);
  track([-4124.4, -1944.5], [-4124.9, -1929.7], true);
  // Covered walk towards the rotary, leaving the display rails clear.
  const walk = edge([-4132, -1924], [-4146, -1949]);
  walk.part(walk.len / 2, 0, 4, walk.len, 0.28, 3.3, ROOF);
  for (let s = 4; s < walk.len; s += 7.5) {
    walk.part(s, 0, 1.9, 0.22, 4, 0.22, white);
    posts.push(walk.point(s, 0));
  }
  for (const [x, z] of [
    [-4145, -1954],
    [-4154, -1922],
    [-4179, -1912],
  ]) {
    box(x, 4.4, z, 0.12, 8.8, 0.12, steel);
    box(x, 8.74, z, 2.25, 0.12, 0.21, white);
    posts.push([x, z]);
  }
  const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), boxes.length);
  boxes.forEach(([m, c], i) => {
    batch.setMatrixAt(i, m);
    batch.setColorAt(i, new T.Color(c));
  });
  site.add(batch);
  const solids = [west, east];
  return (x, z, r) => {
    if (x < -4196 || x > -4109 || z < -1956 || z > -1782) return false;
    if (posts.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < (r + 0.1) ** 2)) return true;
    if (Math.abs(x + 4124.45) < r + 0.92 && Math.abs(z + 1943.3) < r + 0.16) return true;
    for (const poly of solids) {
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

// Pedestrian railings along the pale edge of the forecourt, 30 cm outside the
// asphalt. Every opening between two runs is 4.5 m wide.
const railings = [
  [[-4140.5,-1959.42],[-4142.61,-1962.41]],
  [[-4145.2,-1966.09],[-4148.29,-1970.47],[-4149.02,-1970.98]],
  [[-4152.72,-1973.54],[-4154.91,-1975.05],[-4159.75,-1975.05]],
  [[-4164.25,-1975.04],[-4174.87,-1974.87]],
  [[-4179.37,-1974.8],[-4195.19,-1974.54],[-4193.03,-1969.27]],
  [[-4191.32,-1965.11],[-4183.04,-1944.93],[-4182.28,-1937.82],[-4182.18,-1936.58],[-4182.07,-1934.19],[-4182.06,-1933],[-4182.1,-1931.74]],
];
export function addStationRailings(root, height) {
  const parts = [], runs = [], m = new T.Object3D();
  m.rotation.order = 'YXZ';
  const put = (x, y, z, w, h, d, yaw = 0, pitch = 0) => {
    m.position.set(x + 4168, y, z + 1952);
    m.rotation.set(pitch, yaw, 0);
    m.scale.set(w, h, d);
    m.updateMatrix();
    parts.push(m.matrix.clone());
  };
  for (const run of railings) for (let i = 1; i < run.length; i++) {
    const [a, b] = run[i - 1], [c, d] = run[i], len = Math.hypot(c - a, d - b);
    runs.push([a, b, c - a, d - b, len * len]);
    const n = Math.max(1, Math.round(len / 2)), yaw = Math.atan2(c - a, d - b), size = len / n;
    let y = height(a, b);
    for (let j = 0; j < n; j++) {
      const t = (j + 1) / n, end = height(a + (c - a) * t, b + (d - b) * t);
      if (j || i === 1) put(a + (c - a) * j / n, y + 0.36, b + (d - b) * j / n, 0.07, 0.88, 0.07, yaw);
      const x = a + (c - a) * (t - 0.5 / n), z = b + (d - b) * (t - 0.5 / n);
      for (const h of [0.4, 0.76])
        put(x, (y + end) / 2 + h, z, 0.05, 0.06, Math.hypot(size, end - y) + 0.03, yaw, -Math.atan2(end - y, size));
      y = end;
    }
    put(c, y + 0.36, d, 0.07, 0.88, 0.07, yaw);
  }
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial({ color: 0xdfe2e2 }), parts.length);
  parts.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.name = 'Wakkanai Station railings';
  mesh.position.set(-4168, 0, -1952);   // the distance cull reads this
  root.add(mesh);
  return (x, z, r) => {
    if (x < -4198 || x > -4136 || z < -1980 || z > -1926) return false;
    return runs.some(([a, b, dx, dz, l]) => {
      const t = T.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / l, 0, 1);
      return (a + t * dx - x) ** 2 + (b + t * dz - z) ** 2 < (r + 0.05) ** 2;
    });
  };
}
