// 姫百合駐車場の入口(写真から): 鳥居形の木の看板、青い「P 姫百合駐車場」と行き先 3 段の案内板、丸太のくい。
import * as THREE from '../lib/three.module.js';

const FONT = '"Noto Sans JP","Noto Sans CJK JP","Hiragino Sans","Yu Gothic",sans-serif', BLUE = '#1c4fae', GREEN = '#1d6f60';
const picture = (w, h, draw) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshLambertMaterial({ map: t });
};
// 縦書き
const column = (c, text, x, y, step, size) => { c.font = `bold ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; [...text].forEach((ch, i) => { c.save(); c.translate(x, y + i * step); if ('()'.includes(ch)) c.rotate(Math.PI / 2); c.fillText(ch, 0, 0); c.restore(); }); };
const arrow = (c, x, y, s, dir) => { c.save(); c.translate(x, y); c.scale(dir * s, s); c.lineWidth = .17; c.lineCap = 'butt'; c.strokeStyle = BLUE; c.beginPath(); c.moveTo(-.5, 0); c.lineTo(.42, 0); c.moveTo(.08, -.36); c.lineTo(.46, 0); c.lineTo(.08, .36); c.stroke(); c.restore(); };
const hikers = (c, x, y, s) => {   // 歩く人 2 人のしるし
  c.fillStyle = BLUE; c.fillRect(x - s / 2, y - s / 2, s, s); c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = c.fillStyle = '#f3f6fa'; c.lineCap = c.lineJoin = 'round';
  for (const [dx, lean] of [[-.17, .03], [.17, .03]]) {
    c.beginPath(); c.arc(dx + lean, -.29, .065, 0, 7); c.fill(); c.lineWidth = .13; c.beginPath(); c.moveTo(dx + lean, -.14); c.lineTo(dx, .06); c.stroke();
    c.lineWidth = .065; c.beginPath(); c.moveTo(dx, .08); c.lineTo(dx + .08, .23); c.lineTo(dx + .06, .40); c.moveTo(dx, .08); c.lineTo(dx - .07, .24); c.lineTo(dx - .11, .40); c.moveTo(dx + lean, -.13); c.lineTo(dx + .13, .0); c.stroke();
  }
  c.restore();
};

// at: 木の看板の位置。face: 板の向き(ふもと側を向く)。height(x, z): 地面。toRoad(x, z): 道の方を向く長さ 1 の向きと、道のふちまでの距離
export function himeyuriEntrance({ x, z, face, height, toRoad, stakes = [] }) {
  const root = new THREE.Group(); root.name = 'akagi-himeyuri';
  const wood = new THREE.MeshLambertMaterial({ map: grainMap(), color: 0xffffff }), steel = new THREE.MeshLambertMaterial({ color: 0x8b9294 }), back = new THREE.MeshLambertMaterial({ color: 0x5d6366 });
  const mesh = (g, geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m; };
  // ---- 木の看板 ----
  const g = new THREE.Group(); g.name = 'akagi-sign-board'; g.position.set(x, height(x, z) - .1, z); g.rotation.y = face; root.add(g);
  const PW = 1.46, PH = 4.55;
  for (const s of [-1, 1]) mesh(g, new THREE.CylinderGeometry(.125, .135, PH, 10), wood, s * PW / 2, PH / 2, 0);
  { // 上の横木: 両はしが反り上がった丸太
    const curve = new THREE.CatmullRomCurve3([[-1.33, .20], [-.8, .06], [0, 0], [.8, .06], [1.33, .20]].map(([a, b]) => new THREE.Vector3(a, PH + b, 0)));
    const beam = mesh(g, new THREE.TubeGeometry(curve, 14, .15, 8), wood, 0, 0, 0); beam.name = 'akagi-sign-beam';
    for (const s of [-1, 1]) { const p = curve.getPoint(s < 0 ? 0 : 1), cap = mesh(g, new THREE.CircleGeometry(.15, 8), wood, p.x, p.y, 0); cap.rotation.y = s * Math.PI / 2; }
    const word = picture(256, 64, (c, w, h) => { c.fillStyle = '#4a4138'; c.fillRect(0, 0, w, h); c.fillStyle = '#e9e6dc'; c.font = `bold 46px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('入', 62, 34); c.fillText('口', 194, 34); });
    for (const s of [1, -1]) { const m = mesh(g, new THREE.PlaneGeometry(.92, .20), word, 0, PH + .02, s * .156); if (s < 0) m.rotation.y = Math.PI; }
  }
  mesh(g, new THREE.BoxGeometry(PW, .15, .13), wood, 0, 4.05, 0); mesh(g, new THREE.BoxGeometry(PW, .15, .13), wood, 0, .84, 0);
  const text = picture(256, 640, (c, w, h) => {
    c.fillStyle = '#e4e8ec'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,130,140,.35)'; c.lineWidth = 1.5; c.strokeRect(6, 310, w - 12, 0); c.fillStyle = GREEN;
    column(c, 'あかぎ木の家', 142, 46, 54, 42); column(c, '荒山高原登山口', 58, 46, 46, 42);
    column(c, '(赤城ふれあいの森)', 176, 372, 24.5, 24); column(c, '(赤城森林公園)', 58, 372, 25, 24);
    c.font = `bold 27px ${FONT}`; c.textAlign = 'right'; c.fillText('群馬県', w - 14, h - 26);
  });
  mesh(g, new THREE.BoxGeometry(1.20, 3.06, .06), back, 0, 2.45, 0);
  for (const s of [1, -1]) { const m = mesh(g, new THREE.PlaneGeometry(1.20, 3.06), text, 0, 2.45, s * .034); if (s < 0) m.rotation.y = Math.PI; }

  // ---- 青い案内板 ---- 木の看板から 5m 坂の上、ガードレールのすぐ内側。行き先の板は道の上へ張り出す
  const up = [-Math.sin(face) * 5, -Math.cos(face) * 5]; let px = x + up[0], pz = z + up[1];
  { const r = toRoad(px, pz), move = r.d - 1.15; px += r.x * move; pz += r.z * move; }
  const q = new THREE.Group(); q.name = 'akagi-sign'; q.position.set(px, height(px, pz) - .1, pz); q.rotation.y = face; root.add(q);
  const r = toRoad(px, pz), side = Math.sign(r.x * Math.cos(face) - r.z * Math.sin(face)) || 1;   // 道がある側(板の横の向き)
  mesh(q, new THREE.CylinderGeometry(.115, .125, 6.7, 12), steel, 0, 3.35, 0); mesh(q, new THREE.BoxGeometry(.5, .3, .5), new THREE.MeshLambertMaterial({ color: 0x77766f }), 0, .12, 0);
  const TW = .64, TH = 3.0, LW = 2.95, LH = 1.66, LX = side * (TW / 2 + .42 + LW / 2), LY = 5.55, TY = 5.2;
  for (const y of [LY + .36, LY - .36]) { const m = mesh(q, new THREE.CylinderGeometry(.05, .05, LW * .7, 8), steel, side * LW * .36, y, 0); m.rotation.z = Math.PI / 2; }
  // dir: 矢印の向き(見る人から見て 1 = 右)
  const tall = (dir) => picture(192, 896, (c, w, h) => {
    c.fillStyle = '#e6eaf2'; c.fillRect(0, 0, w, h); c.fillStyle = BLUE; c.fillRect(0, 0, w, w); c.strokeStyle = BLUE; c.lineWidth = 4; c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#f3f6fa'; c.font = 'bold 168px Arial,Helvetica,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', w / 2, w / 2 + 8);
    c.fillStyle = BLUE; column(c, '姫百合駐車場', 120, 258, 84, 74);
    c.save(); c.translate(40, 468); c.rotate(Math.PI / 2); c.font = 'bold 46px Arial,Helvetica,sans-serif'; c.fillText('Himeyuri Parking', 0, 0, 430); c.restore(); arrow(c, w / 2, 816, 96, dir);
  });
  const list = (dir) => picture(1024, 576, (c, w, h) => {
    const R = h / 3; c.textBaseline = 'middle';
    [['赤城森林公園 ふれあいの森', 'Akagi Forest Park   Fureai no Mori'], ['荒山高原 入口', 'Arayama Plateau Ent.'], ['栗の古木(栗太郎)', 'Chestnut Trees (Kuritaro)']].forEach(([ja, en], i) => {
      const y = i * R; c.fillStyle = '#e6eaf2'; c.fillRect(0, y, w, R); c.strokeStyle = BLUE; c.lineWidth = 4; c.strokeRect(7, y + 7, w - 14, R - 14); c.strokeStyle = '#6d7378'; c.lineWidth = 3; c.strokeRect(1, y + 1, w - 2, R - 2);
      const ax = dir > 0 ? w - 72 : 72, mid = i ? (dir > 0 ? 530 : 470) : dir > 0 ? 456 : 568; arrow(c, ax, y + R * .52, 86, dir);
      c.fillStyle = BLUE; c.textAlign = 'center'; c.font = `bold ${i ? 82 : 66}px ${FONT}`; c.fillText(ja, mid, y + R * .40, i ? 660 : 800); c.font = 'bold 39px Arial,Helvetica,sans-serif'; c.fillText(en, mid, y + R * .78, 720);
      if (i === 1) hikers(c, dir > 0 ? 100 : w - 100, y + R / 2, 136);
    });
  });
  for (const s of [1, -1]) {   // s = 1: ふもと側(のぼり)から見える面、-1: 山の上側(くだり)から見える面
    const dir = -side * s, a = mesh(q, new THREE.PlaneGeometry(TW, TH), tall(dir), 0, TY, s * .185), b = mesh(q, new THREE.PlaneGeometry(LW, LH), list(dir), LX, LY, s * .12);
    if (s < 0) a.rotation.y = b.rotation.y = Math.PI;
  }
  mesh(q, new THREE.BoxGeometry(TW, TH, .34), back, 0, TY, 0); mesh(q, new THREE.BoxGeometry(LW, LH, .21), back, LX, LY, 0);

  // ---- 丸太のくい ----
  for (const [sx, sz] of stakes) mesh(root, new THREE.CylinderGeometry(.075, .085, 1.25, 8), wood, sx, height(sx, sz) + .5, sz).rotation.z = .04;
  // 夜もヘッドライトがなくても、かすかに見える
  root.traverse((o) => { if (o.isMesh && o.material.map && o.material !== wood) { o.material.emissive.setHex(0x3a3d42); o.material.emissiveMap = o.material.map; } });
  return root;
}
// 風雨で黒ずんだ木
function grainMap() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const c = cv.getContext('2d'); let s = 5; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  c.fillStyle = '#4b423a'; c.fillRect(0, 0, 64, 256);
  for (let k = 0; k < 220; k++) { const v = 40 + rnd() * 75; c.fillStyle = `rgba(${v + 8},${v},${v - 6},.5)`; c.fillRect(rnd() * 64, rnd() * 256 - 40, .6 + rnd() * 1.8, 30 + rnd() * 120); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
