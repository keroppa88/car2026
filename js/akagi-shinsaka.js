// 新坂平駐車場の入口(写真から): 青い「P 県立赤城公園 新坂平駐車場」の看板(下の小さい行き先の板は付けない)と、石碑(文字なし)。位置と向きは利用者の座標
import * as THREE from '../lib/three.module.js';

const FONT = '"Noto Sans JP","Noto Sans CJK JP","Hiragino Sans","Yu Gothic",sans-serif', BLUE = '#123f98', GREEN = '#0d6b4c', PALE = '#dfe6e2';

export function shinsakaEntrance({ sign, stone, height }) {
  const root = new THREE.Group(); root.name = 'akagi-shinsaka';
  const add = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  { // ---- 看板 ---- 茶色の柱、灰色の箱の両面に白い板
    const W = .84, H = 3.1, TOP = 6.2, g = new THREE.Group(); g.position.set(sign.x, height(sign.x, sign.z) - .1, sign.z); g.rotation.y = sign.face; root.add(g);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 944; const c = cv.getContext('2d'), w = 256, h = 944;
    c.fillStyle = '#e8ebf1'; c.fillRect(0, 0, w, h); c.strokeStyle = BLUE; c.lineWidth = 5; c.beginPath(); c.roundRect(9, 9, w - 18, h - 18, 14); c.stroke();
    c.fillStyle = BLUE; c.beginPath(); c.roundRect(30, 28, 196, 196, 20); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#f3f6fa'; c.font = 'bold 176px Arial,Helvetica,sans-serif'; c.fillText('P', 128, 134);
    c.fillStyle = BLUE; c.font = `bold 108px ${FONT}`; [...'新坂平駐車場'].forEach((s, i) => c.fillText(s, 92, 296 + i * 115)); c.font = `bold 54px ${FONT}`; [...'県立赤城公園'].forEach((s, i) => c.fillText(s, 200, 272 + i * 64));
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const face = new THREE.MeshLambertMaterial({ map }), grey = new THREE.MeshLambertMaterial({ color: 0x6b7072 }), brown = new THREE.MeshLambertMaterial({ color: 0x3a2c26 });
    add(g, new THREE.CylinderGeometry(.085, .095, TOP - .2, 12), brown, 0, (TOP - .2) / 2, 0); add(g, new THREE.BoxGeometry(.42, .24, .42), new THREE.MeshLambertMaterial({ color: 0x77766f }), 0, .1, 0);
    add(g, new THREE.BoxGeometry(W, H, .05), grey, 0, TOP - H / 2, .14); add(g, new THREE.BoxGeometry(W, H, .05), grey, 0, TOP - H / 2, -.14);
    for (let k = 0; k < 6; k++) add(g, new THREE.BoxGeometry(W * .94, .07, .24), grey, 0, TOP - .2 - k * (H - .4) / 5, 0);   // 板と板の間の横棒
    for (const s of [1, -1]) { const m = add(g, new THREE.PlaneGeometry(W, H), face, 0, TOP - H / 2, s * .168); if (s < 0) m.rotation.y = Math.PI; }
  }
  { // ---- 石碑 ---- 上の角が丸い、黒ずんだ自然の石の板。根元は草に埋まる
    const W = 1.12, H = 2.15, D = .46, g = new THREE.Group(); g.position.set(stone.x, height(stone.x, stone.z) - .15, stone.z); g.rotation.y = stone.face; root.add(g);
    const s = new THREE.Shape(); s.moveTo(-W / 2 * .97, 0); s.lineTo(-W / 2, H * .5); s.lineTo(-W / 2 * .96, H * .86); s.quadraticCurveTo(-W / 2 * .92, H * .97, -W * .30, H * .985); s.quadraticCurveTo(0, H * 1.012, W * .28, H * .975); s.quadraticCurveTo(W / 2 * .93, H * .95, W / 2 * .97, H * .84); s.lineTo(W / 2, H * .45); s.lineTo(W / 2 * .95, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: D - .1, bevelEnabled: true, bevelThickness: .05, bevelSize: .045, bevelSegments: 2, curveSegments: 5 }); geo.translate(0, 0, -(D - .1) / 2);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const c = cv.getContext('2d'); let q = 11; const rnd = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296);
    c.fillStyle = '#4c4c4a'; c.fillRect(0, 0, 128, 256);
    for (let k = 0; k < 110; k++) { const v = 45 + rnd() * 75, r = 5 + rnd() * 24, x = rnd() * 128, y = rnd() * 256, a = c.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(${v},${v},${v - 5},.35)`); a.addColorStop(1, `rgba(${v},${v},${v - 5},0)`); c.fillStyle = a; c.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let k = 0; k < 9; k++) { const x = rnd() * 128, r = 5 + rnd() * 9, a = c.createLinearGradient(x - r, 0, x + r, 0); a.addColorStop(0, 'rgba(25,25,24,0)'); a.addColorStop(.5, `rgba(25,25,24,${.12 + rnd() * .16})`); a.addColorStop(1, 'rgba(25,25,24,0)'); c.fillStyle = a; c.fillRect(x - r, 0, r * 2, 256); }   // 雨だれのしみ(ぼんやり)
    for (let k = 0; k < 2600; k++) { const v = rnd() < .5 ? 34 : 120; c.fillStyle = `rgba(${v},${v},${v - 4},.35)`; c.fillRect(rnd() * 128, rnd() * 256, 1.4, 1.4); }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1 / 1.2, 1 / 2.4); map.anisotropy = 4;
    add(g, geo, new THREE.MeshLambertMaterial({ map }), 0, 0, 0).name = 'akagi-stone';
  }
  return root;
}

// 道の上へ張り出す緑の看板「白樺牧場 / P 県営 無料駐車場」(写真から)。両面。x, z: 柱。along: 道の点が増える向き(長さ 1)、side: 道のある側(along を +z と見た時の x の向き、1 か -1)
export function ranchSign({ x, z, along, side, height }) {
  const W = 2.6, H = 1.67, Y = 5.75, POLE = 6.25, g = new THREE.Group(); g.name = 'akagi-shinsaka-ranch'; g.position.set(x, height(x, z) - .1, z); g.rotation.y = Math.atan2(along.x, along.z);
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m; };
  const steel = new THREE.MeshLambertMaterial({ color: 0xa3adb0 }), back = new THREE.MeshLambertMaterial({ color: 0x59605f });
  const cow = (c, x, y, s, dir) => { c.save(); c.translate(x, y); c.scale(s * dir, s); c.beginPath();   // 牛(頭は dir = 1 で左)
    [[-.50, -.17], [-.44, -.27], [-.45, -.36], [-.39, -.29], [-.33, -.29], [-.27, -.37], [-.28, -.26], [-.18, -.25], [.36, -.25], [.45, -.21], [.48, -.08], [.49, .20], [.455, .20], [.44, -.02], [.42, .08], [.44, .36], [.37, .36], [.34, .14], [.29, .09], [.31, .36], [.24, .36], [.21, .13], [.11, .16], [-.05, .13], [-.09, .36], [-.16, .36], [-.15, .13], [-.20, .10], [-.21, .36], [-.28, .36], [-.28, .05], [-.33, -.05], [-.35, -.12], [-.46, -.09]].forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b));
    c.closePath(); c.fill(); c.restore(); };
  const word = (c, t, x, y, size, step) => { c.font = `bold ${size}px ${FONT}`; [...t].forEach((ch, i) => c.fillText(ch, x + i * step, y)); };
  const shape = (c, pts) => { c.beginPath(); pts.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b)); c.closePath(); c.fill(); };
  const face = (front) => {   // front: 白樺牧場は左・駐車場は右。裏の面は逆
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 656; const c = cv.getContext('2d'), w = 1024, h = 656, X = (a) => front ? a : w - a;
    c.fillStyle = GREEN; c.fillRect(0, 0, w, h); if (front) { c.fillStyle = 'rgba(20,60,48,.35)'; c.fillRect(40, 20, 650, 116); }   // 消された文字のあと
    c.strokeStyle = PALE; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = PALE; c.fillRect(6, 372, w - 12, 8); c.textAlign = 'center'; c.textBaseline = 'middle';
    cow(c, X(858), 138, 236, front ? 1 : -1); word(c, '白樺牧場', front ? 96 : 400, front ? 204 : 160, 112, front ? 184 : 158);
    shape(c, [[170, 344], [262, 278], [246, 322], [590, 322], [640, 284], [910, 284], [868, 344]].map(([a, b]) => [X(a), b]));
    const px = X(130); c.beginPath(); c.roundRect(px - 96, 402, 192, 206, 14); c.fill(); c.fillStyle = GREEN; c.font = 'bold 206px Arial,Helvetica,sans-serif'; c.fillText('P', px + 4, 514);
    c.fillStyle = PALE; word(c, '県営', front ? 294 : 236, 440, 76, 124); word(c, '無料駐車場', front ? 306 : 246, 550, 112, 116);
    shape(c, [[846, 506], [908, 506], [908, 462], [1002, 536], [908, 610], [908, 566], [846, 566]].map(([a, b]) => [X(a), b]));
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return new THREE.MeshLambertMaterial({ map });
  };
  const cx = side * (1.1 + W / 2);
  add(new THREE.CylinderGeometry(.09, .115, POLE, 14), steel, 0, POLE / 2, 0); add(new THREE.CylinderGeometry(.10, .10, .05, 14), steel, 0, POLE, 0); add(new THREE.CylinderGeometry(.15, .15, .22, 14), steel, 0, Y + .12, 0);
  const arm = add(new THREE.CylinderGeometry(.055, .065, 1.1 + W * .8, 10), steel, side * (1.1 + W * .8) / 2, Y + .12, 0); arm.rotation.z = Math.PI / 2;
  add(new THREE.BoxGeometry(W - .06, H - .06, .20), back, cx, Y, 0);
  for (const s of [1, -1]) { add(new THREE.BoxGeometry(W, H, .03), steel, cx, Y, s * .11); const m = add(new THREE.PlaneGeometry(W - .03, H - .03), face(s > 0), cx, Y, s * .128); if (s < 0) m.rotation.y = Math.PI; }
  return g;
}

// 「前橋・赤城」の看板(写真から): 茶色の柱 2 本と枠に、灰青の横長の板。板の絵は photo/akagi_maebashi.png(横 1024 × 縦 400。さしかえればそのまま変わる)
export function maebashiSign({ x, z, face, height }) {
  const W = 2.05, H = .80, Y = 1.78, g = new THREE.Group(); g.name = 'akagi-shinsaka-maebashi'; g.position.set(x, height(x, z) - .1, z); g.rotation.y = face;
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m; };
  const brown = new THREE.MeshLambertMaterial({ color: 0x43322b }), map = new THREE.TextureLoader().load('photo/akagi_maebashi.png?v=1'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(.10, Y + H / 2, .08), brown, s * W * .34, (Y + H / 2) / 2, -.05);
  add(new THREE.BoxGeometry(W + .12, H + .10, .05), brown, 0, Y, .01); add(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map }), 0, Y, .038);
  return g;
}
