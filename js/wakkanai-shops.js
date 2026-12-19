import * as T from '../lib/three.module.js';

// Local +Z faces the highway. Keys are centres in the decimetre town data.
const stores = new Map([
  ['-26115,4413', ['au', 8.8, 16, -1, -0.29]],
  ['-25918,3987', ['Seicomart', 12, 10, 1, -0.19]],
  ['-27297,4212', ['COROLLA', 24, 34, -1, -0.28]],
  ['-23953,4210', ['shoes', 16.3, 25.9, 1]],
  ['-23569,4898', ['daiso', 11.9, 29.1, -1]],
  ['-23078,4889', ['aoyama', 29.9, 32, -1]],
  ['-21341,5117', ['burger', 17.4, 19.6, -1]],
]);
const red = 0xb42134,
  blue = 0x203987,
  pink = 0xd32461,
  white = 0xf3f4ee,
  zinc = 0xa8a9a9,
  black = 0x2b2e34,
  orange = 0xea4927;
const cache = new Map();
function signFace(style) {
  if (cache.has(style)) return cache.get(style);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  function fill(color, x = 0, y = 0, w = 1024, h = 512) {
    c.fillStyle = '#' + color.toString(16).padStart(6, '0');
    c.fillRect(x, y, w, h);
  }
  function label(str, x, y, size, max, col = '#fff') {
    c.fillStyle = col;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 ' + size + 'px sans-serif';
    c.fillText(str, x, y, max);
  }
  switch (style) {
    case '靴':
      fill(red);
      label('靴', 512, 264, 435, 820);
      break;
    case '東京靴流通センター':
      fill(red);
      label(style, 512, 266, 344, 967);
      break;
    case 'SHOES':
      fill(white);
      label('TOKYO', 512, 148, 164, 780, '#ae2332');
      label('SHOES', 512, 352, 184, 855, '#ae2332');
      break;
    case '青山':
      fill(blue);
      label('洋服の', 512, 107, 145, 850);
      label('青山', 512, 306, 262, 900);
      fill(white, 0, 445);
      fill(0xc4344a, 0, 467);
      break;
    case '洋服の青山':
      fill(blue);
      label(style, 512, 265, 318, 930);
      break;
    case 'DAISO':
      fill(pink);
      label(style, 350, 150, 171, 638);
      label('ダイソー', 214, 285, 66, 320);
      c.lineWidth = 35;
      c.strokeStyle = '#fff';
      for (let y = 48; y <= 340; y += 146) {
        c.beginPath();
        c.moveTo(725, y + 117);
        c.lineTo(851, y);
        c.lineTo(977, y + 117);
        c.stroke();
      }
      break;
    case 'McDonald’s':
      fill(black);
      label(style, 512, 262, 308, 981);
      break;
    case 'drive':
      fill(black);
      fill(0xc52127, 0, 0, 1024, 203);
      label('ドライブスルー', 512, 358, 151, 940);
      break;
    case 'au':
      fill(0xf36321);
      c.fillStyle = '#fff';
      c.font = 'italic bold 363px sans-serif';
      c.textAlign = 'center';
      c.fillText('au', 512, 365, 865);
      break;
    case 'Seicomart':
      fill(0xe55125);
      label(style, 512, 260, 327, 984);
      break;
    case 'Seico pole':
      fill(0xdd4123);
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(130, 61);
      c.quadraticCurveTo(270, 159, 493, 140);
      c.bezierCurveTo(423, 33, 820, 26, 915, 37);
      c.quadraticCurveTo(770, 53, 773, 117);
      c.bezierCurveTo(734, 258, 141, 221, 130, 61);
      c.fill();
      label('Seicomart', 512, 250, 69, 941);
      fill(white, 0, 297, 1024, 6);
      label('酒・たばこ', 512, 400, 109, 932);
      break;
    case 'COROLLA':
      fill(0xe97129);
      label(style, 377, 268, 241, 699);
      fill(white, 752, 0, 272, 512);
      c.strokeStyle = '#4a5360';
      c.lineWidth = 10;
      for (const [cy, rx, ry] of [
        [256, 112, 134],
        [256, 35, 125],
        [202, 91, 60],
      ]) {
        c.beginPath();
        c.ellipse(888, cy, rx, ry, 0, 0, Math.PI * 2);
        c.stroke();
      }
      break;
    case 'ENEOS':
      fill(orange);
      label(style, 512, 264, 304, 922);
      break;
    case 'P':
      fill(blue);
      label('P', 512, 280, 470, 860);
      break;
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshBasicMaterial({ map: tex });
  cache.set(style, mat);
  return mat;
}

export function retailStrip(root, height) {
  const group = new T.Group();
  group.name = 'Route 40 shops';
  group.position.set(-2300, 0, 450);
  root.add(group);
  const boxes = [],
    blocks = [],
    dummy = new T.Object3D();
  const glass = 0x527084;
  function box(x, y, z, w, h, d, color, solid = false, yaw = 0) {
    dummy.rotation.y = yaw;
    dummy.position.set(x + 2300, y, z - 450);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    boxes.push([dummy.matrix.clone(), color]);
    if (solid) blocks.push([x, z, w / 2, d / 2, Math.cos(yaw), Math.sin(yaw)]);
  }
  function face(x, y, z, angle, w, h, title) {
    const obj = new T.Mesh(new T.PlaneGeometry(w, h), signFace(title));
    obj.rotation.y = angle;
    obj.position.set(x + 2300 + 0.035 * Math.sin(angle), y, z - 450 + 0.035 * Math.cos(angle));
    group.add(obj);
  }
  function boards(x, y, z, w, h, d, title, color) {
    box(x, y, z, w, h, d, color);
    for (const f of [-1, 1]) {
      face(x, y, z + (f * d) / 2, f === 1 ? 0 : Math.PI, w, h, title);
      if (d > 1) face(x + (f * w) / 2, y, z, (f * Math.PI) / 2, d, h, title);
    }
  }
  function post(x, z, top, width = 0.27, tint = zinc) {
    const low = height(x, z) - 0.2;
    box(x, (low + top) / 2, z, width, top - low, width, tint, true);
  }
  function pylon(x, z, w, h, top, title, tint) {
    const y = height(x, z) + top;
    for (const side of [-1, 1]) post(x, z + side * w * 0.31, y - h / 2);
    box(x, y, z, 0.48, h, w, tint);
    for (const f of [-1, 1]) face(x + 0.24 * f, y, z, (f * Math.PI) / 2, w, h, title);
  }
  function arches(x, y, z, size, angle) {
    const path = new T.CurvePath();
    for (const u of [-0.5, 0]) {
      const p = (dx, dy) => new T.Vector3((u + dx) * size, dy * size, 0);
      path.add(new T.CubicBezierCurve3(p(0, 0), p(0.035, 1.06), p(0.465, 1.06), p(0.5, 0)));
    }
    const m = new T.Mesh(
      new T.TubeGeometry(path, 40, size * 0.046, 6, false),
      new T.MeshBasicMaterial({ color: 0xffc525 }),
    );
    m.rotation.y = angle;
    m.position.set(x + 2300, y, z - 450);
    group.add(m);
  }
  for (const [key, [type, w, d, f, yaw = 0]] of stores) {
    const [x, z] = key.split(',').map((v) => Number(v) / 10),
      y = height(x, z);
    const front = z + (f * d) / 2,
      ang = f === 1 ? 0 : Math.PI;
    const h = { shoes: 6.9, aoyama: 8.1, daiso: 9, burger: 5.4, au: 6.5, Seicomart: 4.25, COROLLA: 6.2 }[
      type
    ];
    const tint = {
      shoes: 0xd6d7d7,
      aoyama: 0xe8e7e2,
      daiso: 0xd6cabb,
      burger: 0xb89e89,
      au: white,
      Seicomart: black,
      COROLLA: 0xd8d9d8,
    }[type];
    box(x, y + h / 2 - 0.5, z, w, h + 1, d, tint, true, yaw);
    box(x, y + h, z, w + 0.3, 0.27, d + 0.3, zinc, false, yaw);
    const cs = f * Math.cos(yaw),
      sn = f * Math.sin(yaw);
    const point = (u, v) => [x + u * cs + (v + d / 2) * sn, z - u * sn + (v + d / 2) * cs];
    function local(dx, dy, dz, bw, bh, bd, c) {
      const [u, v] = point(dx, dz);
      box(u, y + dy, v, bw, bh, bd, c, false, yaw);
    }
    function frontSign(dx, dy, dz, bw, bh, text) {
      const [u, v] = point(dx, dz);
      face(u, y + dy, v, ang + yaw, bw, bh, text);
    }
    function glazing(cx, len, bottom, gh, side = 0) {
      const n = Math.max(2, Math.round(len / 1.8));
      function bar(u, a, width, b, c, depth) {
        if (!side) local(cx + u, a, 0.09, width, b, depth, c);
        else local(side * (w / 2 + 0.09), a, cx + u, depth, b, width, c);
      }
      bar(0, bottom + gh / 2, len, gh, glass, 0.16);
      bar(0, bottom + gh * 0.78, len, gh * 0.4, 0x91acb8, 0.19);
      for (let i = 0; i <= n; i++) bar((i / n - 0.5) * len, bottom + gh / 2, 0.085, gh, white, 0.26);
      bar(0, bottom + gh * 0.72, len, 0.095, white, 0.27);
    }
    if (type === 'au') {
      glazing(0, 7.7, 0.15, 2.55);
      local(0, 3.14, 0.13, w, 0.87, 0.35, 0xf36321);
      frontSign(0, 3.14, 0.32, 1.85, 0.87, 'au');
      local(-w / 2, 4.65, -4.5, 0.12, 1, 2.2, glass);
      pylon(-2604, 429, 2.9, 2.85, 8.5, 'au', orange);
    } else if (type === 'Seicomart') {
      glazing(0, 10.8, 0.24, 2.6);
      local(0, 3.19, 0.48, 12.2, 0.78, 1.25, white);
      local(0, 3.19, 1.12, 12.2, 0.48, 0.08, orange);
      frontSign(0, 3.19, 1.19, 3.65, 0.76, 'Seicomart');
      for (const u of [-4, 0, 4]) local(u, 1.53, 0.27, 0.19, 2.98, 0.35, black);
      const sy = height(-2577, 410) + 9;
      post(-2577, 410, sy, 0.23, black);
      box(-2577, sy, 410, 0.31, 3.45, 1.72, orange);
      for (const side of [-1, 1])
        face(-2577 + side * 0.16, sy, 410, (side * Math.PI) / 2, 1.72, 3.45, 'Seico pole');
    } else if (type === 'COROLLA') {
      glazing(0, 22.9, 0.22, 4.32);
      glazing(-7, 12.6, 0.22, 4.32, -1);
      for (const [dy, tone] of [
        [5.12, 0xf57a29],
        [5.53, 0xe05223],
      ]) {
        local(0, dy, 0.18, w, 0.27, 0.46, tone);
        local(-12, dy, -6, 0.35, 0.27, 12, tone);
      }
      frontSign(0, 5.36, 0.44, 5.5, 1.05, 'COROLLA');
      for (const v of [-18, -24, -30]) {
        local(-12, 2.1, v, 0.22, 4.4, 5.2, zinc);
        local(-12.15, 2.6, v, 0.15, 1.2, 5, glass);
      }
      // Display cars on the east side of the showroom, parallel to the frontage.
      [white, zinc, 0x344966, white, 0x862727, zinc, white].forEach((color, i) => {
        const [cx, cz] = point(-15 - i * 3.2, -11);
        const ground = height(cx, cz);
        function part(u, h, v, width, depth, length, tint, solid = false) {
          box(cx + u * cs + v * sn, ground + h, cz - u * sn + v * cs, width, depth, length, tint, solid, yaw);
        }
        part(0, 0.66, 0, 1.84, 0.74, 4.42, color, true);
        part(0, 1.23, -0.28, 1.65, 0.52, 2.7, 0x28384a);
        part(0, 1.52, -0.35, 1.58, 0.09, 2.48, color);
        part(0, 0.56, 2.22, 1.12, 0.39, 0.05, black);
        part(0, 0.55, 2.26, 0.4, 0.19, 0.05, white);
        for (const side of [-1, 1]) {
          part(0.67 * side, 0.84, 2.23, 0.43, 0.18, 0.06, white);
          for (const v of [-1.41, 1.41]) part(0.83 * side, 0.29, v, 0.24, 0.6, 0.62, black);
        }
      });
      pylon(-2685, 411.5, 7, 2.35, 13.1, 'COROLLA', orange);
    } else if (type === 'shoes') {
      glazing(0, 14, 0.22, 3);
      glazing(-11, 20, 0.22, 3, 1);
      local(0, 5.23, 0.1, w, 3.37, 0.4, red);
      frontSign(0, 5.23, 0.32, w, 3.36, '東京靴流通センター');
      local(w / 2 + 0.1, 5.23, -d / 2, 0.4, 3.37, d, red);
      face(x + w / 2 + 0.32, y + 5.23, z, Math.PI / 2, d, 3.36, '東京靴流通センター');
      local(0, 3.47, 0.44, w + 0.85, 0.52, 1.55, 0x555967);
      local(w / 2 + 0.4, 3.47, -d / 2, 1.5, 0.52, d + 0.9, 0x555967);
      frontSign(w / 2 - 1.6, 5.24, 0.36, 3.1, 3.3, 'SHOES');
      boards(x + w / 2 - 3.33, y + 10.68, front - 3.34, 6.9, 7.48, 6.9, '靴', red);
    } else if (type === 'aoyama') {
      glazing(0, 22, 0.18, 3.75);
      glazing(-8, 13, 0.22, 3.6, -1);
      local(0, 7.8, 0, w, 0.22, 0.35, blue);
      local(5, 4.54, 0.87, 13, 1.13, 2.14, blue);
      frontSign(5, 4.54, 1.96, 11, 1.1, '洋服の青山');
      for (const a of [-0.9, 10.9]) post(x + a * f, front + 1.54 * f, y + 4.1, 0.15, white);
      local(5, 9.42, -6, 11.45, 2.9, 11.45, white);
      boards(x - 5, y + 15.1, front + 6, 11.5, 9.1, 11.5, '青山', blue);
    } else if (type === 'daiso') {
      glazing(0, 10, 0.15, 3.43);
      glazing(0, 10, 4.56, 3.2);
      for (const dy of [0.2, 4.56]) glazing(-11, 19, dy, 3.2, -1);
      local(0, 8.27, 0.24, 9.4, 1.72, 0.7, pink);
      frontSign(0, 8.27, 0.61, 9.4, 1.72, 'DAISO');
      frontSign(0, 2.35, 0.27, 4.8, 1.05, 'DAISO');
      face(x + w / 2 + 0.24, y + 8.16, front + 5, Math.PI / 2, 9.8, 1.65, 'DAISO');
      pylon(-2340, 469.5, 6.5, 4.05, 11.8, 'DAISO', pink);
      pylon(-2335.5, 470, 1.7, 1.65, 6.6, 'P', blue);
    } else {
      local(1, 2.71, 0.1, w - 2, 5.62, 0.5, black);
      local(0, 3.14, 0.72, w - 2, 0.41, 1.65, white);
      local(7.6, 2.8, 0.45, 1.7, 5.94, 0.6, red);
      local(0, 5.52, -d / 2, 3.3, 1.3, 4, zinc);
      local(-5, 5.56, -1.4, 1.47, 1.48, 3.4, black);
      local(0.3, 1.7, 0.44, 9.5, 2.13, 0.17, glass);
      for (let i = -4; i <= 4; i += 2) local(i + 0.3, 1.69, 0.56, 0.09, 2.14, 0.14, black);
      glazing(-10, 13, 0.39, 2.53, -1);
      frontSign(-1.4, 4.67, 0.39, 9.5, 1.55, 'McDonald’s');
      arches(x + 7.6 * f, y + 4.1, front + 0.83 * f, 1.22, ang);
      const px = -2141.7,
        pz = 486.8,
        py = height(px, pz) + 12.4;
      post(px, pz, py, 0.49, black);
      box(px, py, pz, 0.58, 1.88, 4.5, black);
      for (const side of [-1, 1]) face(px + side * 0.29, py, pz, (side * Math.PI) / 2, 4.5, 1.88, 'drive');
      arches(px, py + 0.92, pz, 4.1, Math.PI / 2);
    }
  }
  {
    // ENEOS west of the shoe shop. The OSM roof polygon must not block the pumps.
    const x = -2448.4,
      z = 411.3,
      y = height(x, z);
    box(x, y + 5.51, z, 17.9, 0.48, 14.3, white);
    box(x, y + 6.08, z, 18.08, 0.9, 14.5, orange);
    for (const side of [-1, 1]) face(x + side * 9.05, y + 6.08, z, (side * Math.PI) / 2, 4, 0.88, 'ENEOS');
    face(x, y + 6.08, z + 7.29, 0, 4.5, 0.88, 'ENEOS');
    for (const a of [-4.8, 4.8]) {
      const px = x + a;
      for (const b of [-4.5, 4.5]) post(px, z + b, y + 5.45, 0.46, white);
      box(px, y + 0.05, z, 1.38, 0.39, 6.65, zinc, true);
      for (const b of [-1.73, 1.73]) {
        box(px, y + 1.2, z + b, 0.8, 2.02, 1.35, white);
        box(px, y + 1.51, z + b, 0.87, 0.66, 1.36, black);
        box(px, y + 2.11, z + b, 0.95, 0.35, 1.47, orange);
      }
    }
    pylon(-2434.7, 428.2, 4.9, 1.56, 9.24, 'ENEOS', orange);
  }
  // ENEOS at the junction. Separate service bays and open forecourt.
  const x = -2254,
    z = 439,
    y = height(x, z),
    base = height(-2257, 418);
  box(-2257, base + 2.24, 418, 24, 5.48, 12, white, true);
  box(-2257, base + 4.58, 424, 24, 0.84, 0.28, blue);
  box(-2257, base + 4.08, 424, 24, 0.16, 0.28, orange);
  for (const bay of [-2266, -2260, -2254]) {
    box(bay, base + 1.92, 424.05, 5.1, 3.9, 0.18, black);
    box(bay, base + 3.25, 424.16, 5, 1.16, 0.14, zinc);
  }
  box(-2248, base + 1.86, 424.08, 5, 3.24, 0.2, glass);
  box(x, y + 5.51, z, 25.8, 0.48, 16.8, white);
  box(x, y + 6.08, z, 26, 0.9, 17, orange);
  for (const side of [-1, 1]) face(x + side * 13, y + 6.08, z, (side * Math.PI) / 2, 4, 0.88, 'ENEOS');
  face(x, y + 6.08, z + 8.5, 0, 4.5, 0.88, 'ENEOS');
  for (const a of [-8, 0, 8]) {
    const px = x + a;
    const ground = height(px, z);
    for (const b of [-4.5, 4.5]) post(px, z + b, y + 5.45, 0.46, white);
    box(px, ground - 0.08, z, 1.38, 0.54, 6.65, zinc, true);
    for (const b of [-1.73, 1.73]) {
      box(px, ground + 1.2, z + b, 0.8, 2.02, 1.35, white);
      box(px, ground + 1.51, z + b, 0.87, 0.66, 1.36, black);
      box(px, ground + 2.11, z + b, 0.95, 0.35, 1.47, orange);
    }
  }
  pylon(-2240, 455, 4.9, 2.1, 11.5, 'ENEOS', orange);
  boards(-2268, height(-2268, 451) + 5.4, 451, 6, 1.25, 0.4, 'ENEOS', orange);
  for (const u of [-2270.6, -2265.4]) post(u, 451, height(-2268, 451) + 5, 0.29);
  const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), boxes.length);
  boxes.forEach(([m, c], i) => {
    batch.setMatrixAt(i, m);
    batch.setColorAt(i, new T.Color(c));
  });
  group.add(batch);
  return (x, z, r) =>
    x > -2760 &&
    x < -2119 &&
    z > 380 &&
    z < 525 &&
    blocks.some(
      ([u, v, a, b, c, s]) =>
        Math.abs((x - u) * c - (z - v) * s) < a + r && Math.abs((x - u) * s + (z - v) * c) < b + r,
    );
}

export function isShop(x, z) {
  // White mark is an empty lot. The fuel canopy replaces a solid building.
  if ((x === -25928 && z === 4472) || (x === -24484 && z === 4113)) return true;
  return stores.has(x + ',' + z) || (x === -22553 && z === 4173) || (x === -22482 && z === 4387);
}

export function shopPaving(drape, asphalt, paint) {
  for (const quad of [
    [
      [-2457, 401],
      [-2430, 401],
      [-2430, 436],
      [-2457, 432],
    ],
    [
      [-2616, 424],
      [-2600, 427],
      [-2600, 449],
      [-2616, 449],
    ],
    [
      [-2597, 390],
      [-2573, 394],
      [-2573, 423],
      [-2599, 419],
    ],
    [
      [-2739, 391],
      [-2676, 409],
      [-2682, 446],
      [-2747, 429],
    ],
    [
      [-2271, 411],
      [-2238, 411],
      [-2238, 463],
      [-2271, 458],
    ],
    [
      [-2405, 408],
      [-2374, 408],
      [-2374, 443],
      [-2405, 439],
    ],
    [
      [-2364, 461],
      [-2332, 466.5],
      [-2332, 505],
      [-2364, 505],
    ],
    [
      [-2326, 466],
      [-2290, 471.5],
      [-2290, 505],
      [-2326, 505],
    ],
    [
      [-2144, 482],
      [-2116, 483],
      [-2116, 535],
      [-2142, 535],
    ],
  ])
    drape(quad, asphalt);
  for (const [x, z, n] of [
    [-2597, 406, 7],
    [-2614, 427, 4],
    [-2379.8, 412, 7],
    [-2340, 478, 9],
    [-2321, 467.8, 4],
    [-2140, 490, 6],
    [-2140, 526, 6],
  ]) {
    for (let i = 0; i <= n; i++) {
      const v = x === -2379.8 || x === -2340,
        a = x + (v ? 0 : i * 2.6),
        b = z + (v ? i * 2.6 : 0);
      const w = v ? 5 : 0.105,
        d = v ? 0.105 : 5;
      drape(
        [
          [a, b],
          [a + w, b],
          [a + w, b + d],
          [a, b + d],
        ],
        paint,
      );
    }
  }
}
