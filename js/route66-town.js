// ルート66(リアル版)の道ばたの建物。初期開発版(map/route66/sa02〜sa09.glb)の形をもとに、実物の寸法で組み直した物。
// 寸法はすべて m。敷地の中の座標: u = 道に沿って進む向き、y = 高さ、v = 道の中心から横へ(+ = 右、- = 左)
// 会社のロゴは使わない(GAS・FRIED CHICKEN などの一般の言葉だけ)
import * as THREE from '../lib/three.module.js';

const TAU = Math.PI * 2;
// 敷地 [道の位置, 半分の長さ, 手前の横, 奥の横, 種類]。地面はここだけ平らにし、古いコンクリートの色にする(route66-map.js)
export const LOTS = [
  { x: 1770, half: 27, from: -8, to: -46, kind: 'gas' },
  { x: 3630, half: 34, from: -8, to: -48, kind: 'gasAndChicken' },
  { x: 9390, half: 25, from: -8, to: -44, kind: 'cafe' },
  { x: 10590, half: 96, from: 62, to: 190, kind: 'base', bare: true },
  { x: 11310, half: 19, from: -8, to: -36, kind: 'diner' },
];
export const lotAt = (x, v, margin = 0) => LOTS.some((l) => Math.abs(x - l.x) < l.half + margin && Math.sign(v) === Math.sign(l.to) && Math.abs(v) > Math.abs(l.from) - margin && Math.abs(v) < Math.abs(l.to) + margin);

// ---- 材質 ---- 1 枚 [m] の絵を寸法どおりにくり返す
function insideMap() {   // 夜の窓の中: 天井の明かり、奥の棚、手前のいすの影
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const c = canvas.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#d8d8d8'); g.addColorStop(1, '#6a6a6a'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  c.fillStyle = 'rgba(0,0,0,.30)'; for (let i = 0; i < 9; i++) c.fillRect(i * 29 + 3, 104 + (i * 37) % 22, 22, 40); c.fillRect(0, 144, 256, 5); c.fillStyle = 'rgba(0,0,0,.55)'; for (const x of [18, 86, 150, 214]) { c.fillRect(x, 176, 26, 30); c.fillRect(x + 4, 206, 4, 50); c.fillRect(x + 18, 206, 4, 50); } c.fillRect(0, 196, 12, 60);
  const map = new THREE.CanvasTexture(canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; return map;
}
function textures() {
  let s = 5; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const make = (tile, base, draw, extra = {}) => {
    const n = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const c = canvas.getContext('2d'); c.fillStyle = base; c.fillRect(0, 0, n, n); draw(c, n / tile, n);
    for (let i = 0; i < 2600; i++) { const v = rnd() < .6 ? 0 : 255; c.fillStyle = `rgba(${v},${v * .95},${v * .85},${rnd() * .06})`; const r = 1 + rnd() * rnd() * 26; c.fillRect(rnd() * n, rnd() * n, r, r * (.4 + rnd())); }
    const map = new THREE.CanvasTexture(canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...extra }); m.userData.tile = tile; return m;
  };
  const grey = (v) => `rgb(${v},${v},${v})`;
  return {
    stucco: make(4, '#e9e6de', (c, k, n) => { for (let i = 0; i < 26; i++) { const x = rnd() * n, l = 60 + rnd() * 240, g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(96,78,56,.16)'); g.addColorStop(1, 'rgba(96,78,56,0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + rnd() * 9, l); } c.strokeStyle = 'rgba(60,50,40,.35)'; for (let i = 0; i < 4; i++) { let x = rnd() * n, y = rnd() * n; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 9; j++) c.lineTo(x += (rnd() - .5) * 24, y += 8 + rnd() * 18); c.stroke(); } }),
    brick: make(2, '#8f8272', (c, k) => { for (let r = 0; r < 27; r++) for (let i = -1; i < 9; i++) { const v = .72 + rnd() * .42; c.fillStyle = `rgb(${152 * v},${82 * v},${58 * v})`; c.fillRect((i + (r % 2) / 2) * .23 * k * 1.087 + 2, r * k * 2 / 27 + 2, .23 * k * 1.087 - 4, k * 2 / 27 - 4); } }),
    stone: make(2.4, '#6d6455', (c, k) => { for (let r = 0; r < 12; r++) { let x = -rnd() * 60; while (x < 512) { const w = 40 + rnd() * 74, v = .75 + rnd() * .5; c.fillStyle = `rgb(${158 * v},${140 * v},${112 * v})`; c.fillRect(x + 2, r * 512 / 12 + 2, w - 4, 512 / 12 - 4); x += w; } } }),
    shingle: make(3, '#4c4844', (c) => { for (let r = 0; r < 20; r++) for (let i = -1; i < 14; i++) { const v = 62 + rnd() * 48; c.fillStyle = `rgb(${v * 1.06},${v},${v * .94})`; c.fillRect((i + (r % 2) / 2) * 38 + 1, r * 25.6, 36, 23); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect((i + (r % 2) / 2) * 38, r * 25.6 + 22, 38, 3.6); } }),
    metal: make(2.4, '#c9c8c2', (c) => { for (let i = 0; i < 20; i++) { const x = i * 25.6, g = c.createLinearGradient(x, 0, x + 25.6, 0); g.addColorStop(0, grey(150)); g.addColorStop(.35, grey(226)); g.addColorStop(.6, grey(200)); g.addColorStop(1, grey(142)); c.fillStyle = g; c.fillRect(x, 0, 25.6, 512); } for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(122,64,28,${rnd() * .22})`; c.fillRect(rnd() * 512, rnd() * 512, 4 + rnd() * 20, 20 + rnd() * 90); } }),
    wood: make(2, '#a8907a', (c) => { for (let i = 0; i < 14; i++) { const v = .78 + rnd() * .36; c.fillStyle = `rgb(${198 * v},${176 * v},${150 * v})`; c.fillRect(0, i * 36.6, 512, 34); c.strokeStyle = 'rgba(70,50,34,.22)'; for (let j = 0; j < 6; j++) { const y = i * 36.6 + rnd() * 34; c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke(); } } }),
    concrete: make(4, '#aaa59a', (c) => { c.strokeStyle = 'rgba(50,46,40,.5)'; c.lineWidth = 3; c.strokeRect(0, 0, 512, 512); }),
    paint: make(3, '#f2f0ea', (c) => { for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(120,86,56,${rnd() * .14})`; c.fillRect(rnd() * 512, rnd() * 512, 3 + rnd() * 6, 30 + rnd() * 130); } }),
    // ガラス: 上は空、下は砂漠の映り込みと、薄暗い店内。夜は中の明かりがつく
    glass: make(3.2, '#3b4a55', (c) => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#8fb0c8'); g.addColorStop(.42, '#5d7688'); g.addColorStop(.5, '#4a4b45'); g.addColorStop(1, '#2a2b2a'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); c.fillStyle = 'rgba(255,255,255,.10)'; for (const x of [60, 290]) { c.beginPath(); c.moveTo(x, 512); c.lineTo(x + 180, 0); c.lineTo(x + 250, 0); c.lineTo(x + 70, 512); c.fill(); } }, { emissive: 0xffc67a, emissiveMap: insideMap(), emissiveIntensity: 0 }),
  };
}
// 看板の文字。すべて 1 枚の絵(2048)に並べる
function signBoard() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 2048; const c = canvas.getContext('2d'), cells = {}; let s = 11; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const SANS = '"Arial Narrow", Arial, sans-serif', FAT = '"Arial Black", Arial, sans-serif', SLAB = 'Georgia, "Times New Roman", serif';
  const put = (name, x, y, w, h, back, draw, aged = 1) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); c.fillStyle = back; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; draw(w, h); for (let i = 0; i < 260 * aged; i++) { c.fillStyle = rnd() < .5 ? `rgba(118,80,48,${rnd() * .20})` : `rgba(222,206,176,${rnd() * .20})`; const r = 2 + rnd() * rnd() * 46; c.fillRect(rnd() * w, rnd() * h, r * .5, r * (1 + rnd() * 2)); } c.restore(); cells[name] = [x + 1, y + 1, w - 2, h - 2]; };
  const text = (t, x, y, size, colour, font = FAT, wide = 1, max) => { c.save(); c.translate(x, y); c.scale(wide, 1); c.fillStyle = colour; c.font = `900 ${size}px ${font}`; c.fillText(t, 0, 0, max && max / wide); c.restore(); };
  put('billboard', 0, 0, 1024, 512, '#e9dcc0', (w, h) => { c.fillStyle = '#b6452c'; c.fillRect(0, 0, w, 150); c.fillStyle = '#e3a13b'; c.beginPath(); c.arc(840, 330, 104, 0, TAU); c.fill(); c.fillStyle = '#c67a48'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, 440); c.lineTo(180, 380); c.lineTo(340, 430); c.lineTo(560, 392); c.lineTo(760, 446); c.lineTo(w, 402); c.lineTo(w, h); c.fill(); text('GAS · FOOD · LODGING', 512, 80, 84, '#f4e8cc', FAT, .86, 960); text('10 MILES', 372, 268, 150, '#3b3a44', FAT, .8, 640); }, 3);
  put('gasWord', 0, 512, 512, 256, '#efe9da', (w, h) => text('GAS', w / 2, h / 2 + 8, 210, '#b3261e', FAT, 1, 470));
  put('gasPole', 512, 512, 384, 512, '#efe9da', (w, h) => { c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, 270); text('GAS', w / 2, 142, 170, '#f3ead6', FAT, .9, 340); text('REGULAR', w / 2, 318, 46, '#2c2c2c', SANS); text('3.59', w / 2 - 14, 420, 150, '#2c2c2c', FAT, .82, 320); }, 1.6);
  put('gasBlue', 896, 512, 384, 512, '#eeeae0', (w, h) => { c.strokeStyle = '#2d5688'; c.lineWidth = 22; c.strokeRect(20, 20, w - 40, h - 40); text('GAS', w / 2, 190, 170, '#2d5688', FAT, .85, 310); text('OPEN', w / 2, 350, 80, '#b3261e', SANS); text('24 HOURS', w / 2, 430, 48, '#2d5688', SANS); }, 1.6);
  put('chicken', 1024, 0, 1024, 320, '#a8231c', (w, h) => { c.strokeStyle = '#f0e4cc'; c.lineWidth = 12; c.strokeRect(16, 16, w - 32, h - 32); text('FRIED CHICKEN', w / 2, h / 2 + 6, 150, '#f3e8d2', SLAB, .84, 940); }, 1.4);
  put('blueWord', 1024, 320, 512, 192, '#eeeae0', (w, h) => text('GAS', w / 2, h / 2 + 6, 150, '#2d5688', FAT, 1, 460));
  put('cafe', 1280, 512, 768, 512, '#efe8d6', (w, h) => { c.strokeStyle = '#8c5a1c'; c.lineWidth = 24; c.strokeRect(12, 12, w - 24, h - 24); text('BAGDAD', w / 2, 150, 170, '#ad2a20', SLAB, .92, 660); text('CAFE', w / 2, 312, 170, '#2f7a78', SLAB, 1.05, 620); text('HOME COOKING · COLD DRINKS', w / 2, 432, 44, '#3a3632', SANS, .92, 660); }, 1.6);
  put('diner', 0, 1024, 1024, 512, '#17464b', (w, h) => { c.strokeStyle = '#efe0b8'; c.lineWidth = 14; c.strokeRect(20, 20, w - 40, h - 40); text('DINER', w / 2, 220, 270, '#f3dfa6', SLAB, 1, 900); text('OPEN ALL NIGHT', w / 2, 424, 84, '#e07048', FAT, .9, 840); }, 1.2);
  put('burgers', 1024, 1024, 1024, 160, '#c9a92e', (w, h) => text('HAMBURGERS · COFFEE', w / 2, h / 2 + 4, 104, '#3b2512', SLAB, .9, 960), 1.2);
  put('speed', 1024, 1184, 384, 480, '#ecebe6', (w, h) => { c.strokeStyle = '#1a1a1a'; c.lineWidth = 12; c.strokeRect(16, 16, w - 32, h - 32); text('SPEED', w / 2, 86, 80, '#1a1a1a', SANS); text('LIMIT', w / 2, 164, 80, '#1a1a1a', SANS); text('50', w / 2, 336, 240, '#1a1a1a', FAT, .82, 300); }, 1);
  put('shield', 1408, 1184, 480, 480, '#161616', (w, h) => { c.fillStyle = '#ecebe6'; c.beginPath(); c.moveTo(92, 44); c.quadraticCurveTo(166, 82, 240, 40); c.quadraticCurveTo(314, 82, 388, 44); c.lineTo(446, 120); c.quadraticCurveTo(396, 186, 436, 262); c.bezierCurveTo(470, 360, 350, 420, 240, 452); c.bezierCurveTo(130, 420, 10, 360, 44, 262); c.quadraticCurveTo(84, 186, 34, 120); c.closePath(); c.fill(); text('66', 240, 268, 220, '#161616', FAT, .84, 330); text('U S', 240, 116, 58, '#161616', SANS); }, .8);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { cells, material: new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 }), road: new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }) };
}

let made = null;
export function buildTown(scenery, spot, groundHeightAt, span, P, billboard) {
  const M = made ||= textures(), S = signBoard(), rgb = new THREE.Color();
  // 部品を材質ごとにまとめる箱
  const kit = (x) => {
    const p = spot(x, 0), fx = Math.sin(p.turn), fz = Math.cos(p.turn), parts = {}; let baseY = 0;
    const world = ([u, y, v]) => [p.x + fx * u - fz * v, baseY + y, p.z + fz * u + fx * v];   // 進む向き・上・右
    const bin = (m) => parts[m] ||= { pos: [], uv: [], col: [], nor: [] };
    const face = (m, colour, pts, uvs) => {   // 平らな多角形(凸)
      const b = bin(m), W = pts.map(world), n = new THREE.Vector3().crossVectors(new THREE.Vector3(...W[1]).sub(new THREE.Vector3(...W[0])), new THREE.Vector3(...W[2]).sub(new THREE.Vector3(...W[0]))).normalize();
      const l = new THREE.Vector3().crossVectors(new THREE.Vector3(...pts[1]).sub(new THREE.Vector3(...pts[0])), new THREE.Vector3(...pts[2]).sub(new THREE.Vector3(...pts[0]))).normalize(), tile = M[m]?.userData.tile || 1;
      const along = Math.hypot(l.x, l.z) > .25 ? [-l.z / Math.hypot(l.x, l.z), l.x / Math.hypot(l.x, l.z)] : null; rgb.set(colour);
      const st = uvs || pts.map(([u, y, v]) => along ? [(u * along[0] + v * along[1]) / tile, (m === 'glass' ? (y - .1) / 3.1 : Math.abs(l.y) > .3 ? y / Math.sqrt(1 - l.y * l.y) / tile : y / tile)] : [u / tile, v / tile]);
      for (let i = 1; i + 1 < pts.length; i++) for (const k of [0, i, i + 1]) { b.pos.push(...W[k]); b.uv.push(...st[k]); b.col.push(rgb.r, rgb.g, rgb.b); b.nor.push(n.x, n.y, n.z); }
    };
    const K = {
      level(y) { baseY = y; }, world, face,
      poly(m, colour, foot, y0, h, lid = true, lidMat = m, lidColour = colour) { for (let i = 0; i < foot.length; i++) { const a = foot[i], b = foot[(i + 1) % foot.length]; face(m, colour, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + h, b[1]], [a[0], y0 + h, a[1]]]); } if (lid) { face(lidMat, lidColour, foot.map(([u, v]) => [u, y0 + h, v])); if (y0 > .5) face(m, colour, foot.map(([u, v]) => [u, y0, v])); } },
      box(m, colour, u, y, v, w, h, d, yaw = 0, lid) { const c = Math.cos(yaw), s = Math.sin(yaw); K.poly(m, colour, [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [u + a * c - b * s, v + a * s + b * c]), y, h, true, ...(lid || [])); },
      tube(m, colour, a, b, r, r2 = r, seg = 10) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), e = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), f = d.clone().cross(e), at = (C, q, i) => { const t = i / seg * TAU; return C.clone().addScaledVector(e, Math.cos(t) * q).addScaledVector(f, Math.sin(t) * q).toArray(); }; for (let i = 0; i < seg; i++) face(m, colour, [at(A, r, i), at(A, r, i + 1), at(B, r2, i + 1), at(B, r2, i)]); face(m, colour, Array.from({ length: seg }, (_, i) => at(B, r2, i))); },
      // 切妻屋根。棟は u の向き(turn = true なら v の向き)
      gable(roof, wall, wallColour, u, v, w, d, eave, ridge, over = .45, turn = false, thick = '#6b5a45') {
        const t = (a, y, b) => turn ? [u + b, y, v + a] : [u + a, y, v + b], drop = over * (ridge - eave) / (d / 2);
        for (const s of [-1, 1]) { face(roof, '#ffffff', [t(-w / 2 - over, eave - drop, s * (d / 2 + over)), t(w / 2 + over, eave - drop, s * (d / 2 + over)), t(w / 2 + over, ridge, 0), t(-w / 2 - over, ridge, 0)]); face('wood', thick, [t(-w / 2 - over, eave - drop - .16, s * (d / 2 + over)), t(w / 2 + over, eave - drop - .16, s * (d / 2 + over)), t(w / 2 + over, eave - drop, s * (d / 2 + over)), t(-w / 2 - over, eave - drop, s * (d / 2 + over))]);
          for (const e of [-1, 1]) face('wood', thick, [t(e * (w / 2 + over), eave - drop - .16, s * (d / 2 + over)), t(e * (w / 2 + over), eave - drop, s * (d / 2 + over)), t(e * (w / 2 + over), ridge, 0), t(e * (w / 2 + over), ridge - .18, 0)]); }
        for (const e of [-1, 1]) face(wall, wallColour, [t(e * w / 2, eave, -d / 2), t(e * w / 2, eave, d / 2), t(e * w / 2, ridge - .06, 0)]);
      },
      // 窓: 壁の前にガラスと枠。dir = 壁の向き(道を向く壁は +v 側なら 1)
      window(u, y, v, w, h, dir, bars = 1, frame = '#d8d4c8', side = false) {
        const at = (a, b, out) => side ? [u + dir * out, b, v + a] : [u + a, b, v + dir * out]; face('glass', '#ffffff', [at(-w / 2, y, .03), at(w / 2, y, .03), at(w / 2, y + h, .03), at(-w / 2, y + h, .03)]);
        const bar = (a, b, ww, hh) => { const A = at(a, b, .05), z = side ? [.10, ww] : [ww, .10]; K.box('paint', frame, A[0], b - hh / 2, A[2], z[0], hh, z[1]); };
        for (const b of [y, y + h]) bar(0, b, w + .1, .08); for (let i = 0; i <= bars + 1; i++) bar(-w / 2 + w * i / (bars + 1), y + h / 2, .07, h);
      },
      sign(name, at, right, w, h, both = false, material = 'sign') { const [x, y, cw, ch] = S.cells[name], q = [[x, y + ch], [x + cw, y + ch], [x + cw, y], [x, y]].map(([a, b]) => [a / 2048, 1 - b / 2048]), [ru, rv] = right, [u, b, v] = at, n = [-rv, ru]; for (const s of both ? [1, -1] : [1]) face(material, '#ffffff', [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([a, e]) => [u + ru * a * s + n[0] * s * .10 * (both ? 1 : 0), b + e, v + rv * a * s + n[1] * s * .10 * (both ? 1 : 0)]), q); },
      done(name) {
        for (const [m, b] of Object.entries(parts)) {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); if (M[m]) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
          for (const k of span) { const o = new THREE.Mesh(g, M[m] || (m === 'sign' ? S.material : S.road)); o.position.x = k * P; o.name = 'Route66' + name; o.raycast = () => {}; scenery.add(o); }
        }
      },
    };
    return K;
  };
  // 右側の車から読める向き: 進む車に向く看板の「右」は +v、対向車に向くなら -v。道に向く看板(左の敷地)の「右」は +u ではなく -u
  const AHEAD = [0, 1], LEFT_LOT = [1, 0];

  const pump = (K, u, v, colour) => { K.box('paint', colour, u, .16, v, .72, 1.05, .46); K.box('paint', '#e8e4d8', u, 1.21, v, .72, .42, .46); K.box('glass', '#c8c8c0', u, 1.27, v, .56, .28, .49); K.box('paint', colour, u, 1.63, v, .80, .10, .54); K.tube('paint', '#1b1b1b', [u + .40, 1.25, v], [u + .47, .35, v + .1], .025, .025, 5); };
  const canopy = (K, u, v, w, d, y, band) => { K.box('paint', '#e6e2d6', u, y, v, w, .56, d, 0, ['metal', '#b9b4a8']); K.box('paint', band, u, y + .17, v, w + .05, .22, d + .05); for (const a of [-1, 1]) for (const b of [-1, 1]) { K.tube('paint', '#d6d2c6', [u + a * (w / 2 - 1.5), 0, v + b * (d / 2 - 1.3)], [u + a * (w / 2 - 1.5), y, v + b * (d / 2 - 1.3)], .13, .13, 10); K.box('concrete', '#c8c0b0', u + a * (w / 2 - 1.5), 0, v + b * (d / 2 - 1.3), .62, .22, .62); } };
  const cooler = (K, u, y, v) => { K.tube('metal', '#cfcac0', [u, y + .18, v], [u, y + 1.45, v], .85, .85, 16); for (const a of [-.6, .6]) K.box('paint', '#6d6a64', u + a, y, v, .1, .2, 1.3); };
  const station = (K, u, v, colour, word) => {   // 店(奥)+ 給油の屋根(手前)
    const W = 16.5, D = 7.6, H = 3.7, front = v + D / 2; K.box('stucco', '#f1ede2', u, 0, v, W, H, D, 0, ['concrete', '#b8b2a6']); K.box('paint', colour, u, H - .62, v, W + .06, .30, D + .06); K.box('stucco', '#e6e1d4', u, H, v, W + .24, .26, D + .24, 0, ['concrete', '#aaa498']);
    K.window(u - 3.6, .55, front, 6.4, 2.25, 1, 2); K.window(u + 1.0, .08, front, 1.05, 2.45, 1, 0, '#a8a49a'); K.window(u + 3.2, .55, front, 2.6, 2.25, 1, 0); K.box('metal', '#9e9a90', u + 6.4, .05, front + .02, 2.9, 2.75, .10);   // 大きな窓・入口・整備場のシャッター
    for (const a of [-1.6, .2]) K.window(u + W / 2, 1.5, v + a, .45, .85, 1, 0, '#d8d4c8', true); K.box('wood', '#7a6a58', u + W / 2, 0, v - 2.9, .12, 2.1, .95); cooler(K, u + 5.2, H + .26, v - 1.2);
    canopy(K, u - 1.2, front + 7.0, 13.6, 8.6, 4.35, colour); for (const a of [-2.7, 2.7]) { K.box('concrete', '#cfc7b6', u - 1.2 + a, 0, front + 7.0, 1.1, .16, 4.6); for (const b of [-1.2, 1.2]) pump(K, u - 1.2 + a, front + 7.0 + b, colour); K.tube('paint', '#d9b23a', [u - 1.2 + a, 0, front + 9.9], [u - 1.2 + a, .95, front + 9.9], .08, .08, 8); K.tube('paint', '#d9b23a', [u - 1.2 + a, 0, front + 4.1], [u - 1.2 + a, .95, front + 4.1], .08, .08, 8); }
    K.sign(word, [u - 1.2, 4.42, front + 11.34], LEFT_LOT, 1.5, .44); for (let i = 0; i < 4; i++) K.tube('paint', '#242322', [u - 7.4, i * .23, front + .55], [u - 7.4, i * .23 + .21, front + .55], .33, .33, 12); K.tube('metal', '#8a4a34', [u + 4.75, 0, front + .5], [u + 4.75, .88, front + .5], .29, .29, 12);
  };
  const polePair = (K, u, v, y) => { for (const a of [-.9, .9]) K.tube('metal', '#a8a49a', [u, 0, v + a], [u, y, v + a], .10, .09, 8); };

  for (const lot of LOTS) {
    const K = kit(lot.x), at = spot(lot.x, (lot.from + lot.to) / 2); K.level(groundHeightAt(at.x, at.z) + .01);
    if (lot.kind === 'gas') {   // ガソリンスタンド(もとの sa06)
      station(K, 2, -39.5, '#a8342a', 'gasWord'); K.tube('metal', '#a9a59a', [-20, 0, -19.5], [-20, 7.6, -19.5], .14, .11, 10); K.box('concrete', '#c0b8a8', -20, 0, -19.5, 1.6, .35, 1.6); K.box('paint', '#e6e2d6', -20, 5.2, -19.5, .18, 2.7, 2.05); K.sign('gasPole', [-20, 5.25, -19.5], AHEAD, 1.95, 2.6, true);
    } else if (lot.kind === 'gasAndChicken') {   // ガソリンスタンドとフライドチキンの店(もとの sa04)
      station(K, -15, -40, '#2d5688', 'blueWord');
      const u = 17, v = -38, W = 15, D = 10, H = 3.9, f = v + D / 2; K.box('brick', '#ffffff', u, 0, v, W, H, D, 0, ['concrete', '#b4ada0']); K.box('stucco', '#efe9da', u, H - .02, v, W + .2, .42, D + .2, 0, ['concrete', '#aaa498']);
      K.window(u - 3.9, .75, f, 5.6, 1.9, 1, 2); K.window(u + .55, .08, f, 1.7, 2.5, 1, 1, '#b9b4a8'); K.window(u + 4.5, .75, f, 4.4, 1.9, 1, 1); K.window(u - W / 2, .75, v + 1.6, 4.6, 1.9, -1, 1, '#d8d4c8', true);
      K.poly('paint', '#a8231c', [[u - W / 2 - .15, f], [u + W / 2 + .15, f], [u + W / 2 + .15, f + .06], [u - W / 2 - .15, f + .06]], 2.75, .72); for (let i = 0; i < 15; i++) { const a = u - W / 2 + i, c = i % 2 ? '#e9e0cc' : '#a8231c'; K.poly('paint', c, [[a, f], [a + 1, f], [a + 1, f + 1.15], [a, f + 1.15]], 2.72 - .001 * i, .05); }   // 赤と白のひさし
      K.sign('chicken', [u, H - .18, f + .16], LEFT_LOT, 6.2, .95); cooler(K, u + 4.2, H + .4, v - 2); for (const a of [-2.4, 2.6]) { K.box('wood', '#8a5a3a', u + a, .72, f + 3.4, 1.7, .07, .8); for (const b of [-.75, .75]) K.box('wood', '#8a5a3a', u + a, .42, f + 3.4 + b, 1.7, .06, .28); K.box('wood', '#6e4a32', u + a, 0, f + 3.4, .1, .72, 1.5); }
      K.box('stone', '#ffffff', 1.5, 0, -19.4, 1.5, .7, 3.4); polePair(K, 1.5, -19.4, 7.4); K.box('paint', '#e6e2d6', 1.5, 6.05, -19.4, .18, 1.35, 4.2); K.sign('chicken', [1.5, 6.1, -19.4], AHEAD, 4.1, 1.25, true); K.box('paint', '#e6e2d6', 1.5, 3.3, -19.4, .18, 2.4, 1.85); K.sign('gasBlue', [1.5, 3.35, -19.4], AHEAD, 1.75, 2.3, true);
    } else if (lot.kind === 'cafe') {   // バグダッド・カフェ(もとの sa07): 黄土色の壁、こけら屋根、斜めの柱
      const wall = '#d9a23c', v = -34; K.box('stucco', wall, -4.5, 0, v, 13, 2.75, 7.4); K.gable('shingle', 'stucco', wall, -4.5, v, 13, 7.4, 2.75, 4.7, .9); K.box('stucco', wall, 7.6, 0, v - .4, 8.2, 2.6, 6.6); K.gable('shingle', 'stucco', wall, 7.6, v - .4, 8.2, 6.6, 2.6, 4.2, .9); K.box('stucco', wall, 9.6, 0, v - 5, 5, 2.6, 3.4, 0, ['concrete', '#a9a294']);
      K.box('stucco', wall, 1.8, 0, v + 1.3, 5, 2.9, 8.6); K.gable('shingle', 'stucco', wall, 1.8, v + 1.3, 8.6, 5, 2.9, 5.3, .8, true);
      const f = v + 3.7; K.window(-8.6, .85, f, 2.2, 1.35, 1, 1, '#efe6d0'); K.window(-4.9, .85, f, 2.2, 1.35, 1, 1, '#efe6d0'); K.window(7.0, .85, v + 2.9, 2.2, 1.35, 1, 1, '#efe6d0'); K.window(9.9, .85, v + 2.9, 1.5, 1.35, 1, 0, '#efe6d0'); K.box('wood', '#7c4a28', 1.8, .02, v + 5.62, 1.15, 2.15, .08); K.window(.35, .85, v + 5.6, .9, 1.3, 1, 0, '#efe6d0'); K.window(3.3, .85, v + 5.6, .9, 1.3, 1, 0, '#efe6d0');
      for (const u of [-10.4, -6.8, -3.2]) K.tube('wood', '#a8763a', [u, 0, f + 2.1], [u, 2.55, f + .7], .10, .09, 7); for (const u of [5.4, 8.4, 11.2]) K.tube('wood', '#a8763a', [u, 0, v + 4.9], [u, 2.4, v + 3.6], .10, .09, 7); for (const u of [-1.0, 4.6]) K.tube('wood', '#8a5a30', [u, 0, v + 8.4], [u, 2.7, v + 6.5], .12, .11, 7);
      for (const [u, z, h] of [[-3.4, -22.6, .7], [-.6, -21.4, .85], [2.2, -21.2, .6], [5, -21.8, .8], [7.6, -23, .7]]) K.tube('wood', '#b98a42', [u, 0, z], [u, h, z], .17, .16, 9);
      polePair(K, 6.6, -20.8, 4.4); K.box('wood', '#8c5a1c', 6.6, 2.6, -20.8, .16, 1.95, 2.95); K.sign('cafe', [6.6, 2.65, -20.8], AHEAD, 2.8, 1.85, true); K.box('metal', '#c8c4ba', -9.4, 0, v - 4.8, 1.4, 1.5, 1.0); K.tube('metal', '#cfcac0', [-10.6, 0, v - 6], [-10.6, 1.9, v - 6], .75, .75, 14);
      trees(scenery, K, [[15.5, -36, 4.8], [18, -31.5, 5.4], [20.5, -36.5, 4.4], [16.5, -41, 5], [21.5, -30, 4.2], [-15, -39, 5.2], [-17.5, -35, 4.3]], span, P, billboard);
    } else if (lot.kind === 'diner') {   // 五角形の角のダイナー(もとの sa08): 石の腰壁、大きな窓、屋上の看板
      const foot = [[-7, -31.5], [-7, -23.8], [-3.6, -21], [6.4, -21], [6.4, -31.5]], inner = foot.map(([a, b]) => [a * .985, -26.2 + (b + 26.2) * .985]); K.poly('stone', '#ffffff', foot, 0, .85, false); K.poly('stucco', '#cfc6b4', inner, .85, 2.6, false); K.poly('wood', '#8a6a44', foot.map(([a, b]) => [a * 1.05, -26.2 + (b + 26.2) * 1.06]), 3.35, .5, true, 'concrete', '#aca598');
      K.window(-.9, .9, -21.08, 4.6, 2.3, 1, 1, '#8c8a80'); K.box('wood', '#8a4a26', 3.5, .02, -21.0, 1.1, 2.25, .12); K.window(5.3, 1.1, -21.08, 1.3, 1.7, 1, 0, '#8c8a80');
      { const a = foot[1], b = foot[2], q = (t, y, o) => [a[0] + (b[0] - a[0]) * t - o * .636, y, a[1] + (b[1] - a[1]) * t + o * .772]; K.face('glass', '#ffffff', [q(.08, .9, .03), q(.92, .9, .03), q(.92, 3.2, .03), q(.08, 3.2, .03)]); for (const t of [.08, .5, .92]) K.tube('paint', '#8c8a80', q(t, .9, .06), q(t, 3.2, .06), .05, .05, 5); }
      K.window(-7, .9, -27.6, 5.2, 2.3, -1, 1, '#8c8a80', true); K.sign('burgers', [1.4, 3.42, -20.62], LEFT_LOT, 6.4, .40); for (const a of [-3.6, .9]) K.tube('metal', '#8a867c', [a, 3.8, -22.6], [a, 6.6, -22.6], .07, .07, 6); K.box('paint', '#17464b', -1.35, 4.35, -22.7, 5.2, 2.6, .14); K.sign('diner', [-1.35, 4.4, -22.6], LEFT_LOT, 5.0, 2.5); K.sign('diner', [-1.35, 4.4, -22.8], [-1, 0], 5.0, 2.5); cooler(K, 3.6, 3.85, -28.2); K.box('stucco', '#c8bfae', 3.6, 0, -33.2, 5.2, 2.7, 3.4, 0, ['concrete', '#aaa498']);
    } else if (lot.kind === 'base') {   // 軍の基地(もとの sa09): 兵舎 8 棟、格納庫、見張り塔、塀と門
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const u = -62 + i * 27, v = 88 + r * 24; K.box('metal', '#d8d2c2', u, 0, v, 21, 3, 8.5); K.gable('metal', 'metal', '#d8d2c2', u, v, 21, 8.5, 3, 4.7, .35, false, '#a29c8e'); K.box('wood', '#5b6048', u - 6, 0, v - 4.28, 1, 2.1, .1); for (const a of [-2.5, 1, 4.5, 8]) K.window(u + a, 1.1, v - 4.25, 1.2, 1, -1, 0); }
      K.box('metal', '#c3c6bc', 60, 0, 138, 38, 7.4, 30); K.gable('metal', 'metal', '#c3c6bc', 60, 138, 38, 30, 7.4, 11, .5, false, '#8e9288'); for (const a of [-9, 0, 9]) K.box('metal', '#8f958a', 60 + a, 0, 122.9, 8.6, 6.6, .2);
      K.box('concrete', '#d6cfbf', 78, 0, 80, 5, 12.5, 5); for (const y of [3, 6, 9]) K.window(78, y, 77.5, .8, 1.2, -1, 0); K.box('concrete', '#bcb5a5', 78, 12.5, 80, 7, .3, 7); K.box('glass', '#ffffff', 78, 12.8, 80, 5.6, 1.9, 5.6); K.box('concrete', '#c9c2b2', 78, 14.7, 80, 6.8, .4, 6.8); K.tube('metal', '#a33a2c', [78, 15.1, 80], [78, 20.5, 80], .07, .03, 6);
      const wall = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 4); for (let i = 0; i < n; i++) { const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], c = p((i + .5) / n), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]); K.box('concrete', '#d2cab9', c[0], -.5, c[1], l / n - .1, 2.7, .14, yaw); const q = p(i / n); K.box('concrete', '#b9b2a2', q[0], -.5, q[1], .26, 2.95, .26, yaw); } };
      wall([-90, 70], [-6, 70]); wall([6, 70], [90, 70]); wall([90, 70], [90, 180]); wall([-90, 180], [90, 180]); wall([-90, 70], [-90, 180]); K.box('stucco', '#d9d2c2', 10.2, 0, 73.5, 3, 2.7, 3, 0, ['concrete', '#a9a294']); K.window(10.2, 1.1, 72, 1.8, 1.1, -1, 0); K.tube('paint', '#c94a34', [6.6, 1.05, 69.4], [-5.6, 1.12, 69.4], .06, .05, 6); K.box('paint', '#d9d4c6', 6.9, 0, 69.4, .35, 1.15, .35);
    }
    K.done(lot.kind);
  }
  // 道ばたの標識と広告板。進む向きは右側、対向は左側
  const small = (name, x, v, w, h) => { const K = kit(x), q = spot(x, v), dir = v > 0 ? 1 : -1; K.level(q.y); K.box('metal', '#a8aaa4', 0, -.2, v, .05, 2.3 + h, .07); K.sign(name, [-dir * .05, 1.95, v], [0, dir], w, h, false, 'road'); K.face('metal', '#9a9c96', [[0, 1.95, v - w / 2], [0, 1.95, v + w / 2], [0, 1.95 + h, v + w / 2], [0, 1.95 + h, v - w / 2]]); K.done('RoadSign'); };
  for (const [x, v] of [[340, 6.6], [2560, 6.6], [6240, 6.6], [9080, 6.6], [11620, 6.6], [820, -6.6], [4130, -6.6], [8420, -6.6]]) small('shield', x, v, .76, .76);
  for (const [x, v] of [[980, 6.6], [4380, 6.6], [7420, 6.6], [10190, 6.6], [1330, -6.6], [6100, -6.6], [9720, -6.6]]) small('speed', x, v, .61, .76);
  { const K = kit(2880), q = spot(2880, 19); K.level(q.y); for (const a of [-3, 0, 3]) K.box('wood', '#6e5a46', .15, -.6, 19 + a, .22, 5.9, .22); K.box('wood', '#8a7560', 0, 1.9, 19, .10, 3.7, 7.4); K.sign('billboard', [-.08, 1.98, 19], AHEAD, 7.2, 3.55, false, 'road'); K.box('wood', '#7a6652', -.35, 1.75, 19, .6, .08, 7.4); for (const a of [-3, 0, 3]) K.tube('wood', '#6e5a46', [2.6, -.5, 19 + a], [.2, 4.2, 19 + a], .08, .08, 6); K.done('Billboard'); }

  return (night) => { M.glass.emissiveIntensity = night ? .80 : 0; S.material.emissiveIntensity = night ? .75 : 0; };   // 夜は窓と看板に明かり
}

// カフェのまわりの木(風よけのハコヤナギ)。いつもこちらを向く板(billboard は route66-map.js のブッシュと同じ)。絵は 4 種
function trees(scenery, K, list, span, P, billboard) {
  const n = 256, canvas = document.createElement('canvas'); canvas.width = n * 4; canvas.height = n; const c = canvas.getContext('2d'); let s = 3; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); c.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    c.save(); c.beginPath(); c.rect(k * n, 0, n, n); c.clip(); c.translate(k * n, 0);
    const limb = (x, y, a, l, w) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; c.strokeStyle = '#8a775e'; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); if (w > 1.2) for (let i = 0; i < 3; i++) limb(X, Y, a * .8 + (rnd() - .5) * 1.25, l * .72, w * .62); else for (let i = 0; i < 9; i++) { const y0 = Y + (rnd() - .5) * 40, q = .62 + (1 - y0 / 230) * .5 + rnd() * .35; c.fillStyle = `rgb(${98 * q},${110 * q},${54 * q})`; c.beginPath(); c.ellipse(X + (rnd() - .5) * 40, y0, 2.4 + rnd() * 2.6, 1.7 + rnd() * 1.8, rnd() * 3, 0, TAU); c.fill(); } };
    limb(128, 256, (rnd() - .5) * .16, 58, 8); c.restore();
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; const material = new THREE.MeshLambertMaterial({ map, alphaTest: .36, side: THREE.DoubleSide }); billboard(null, material);
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, .5, 0); const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; for (const a of ['position', 'uv', 'normal']) g.attributes[a] = quad.attributes[a]; g.instanceCount = list.length;
  const spots = list.map(([u, v, h]) => [...K.world([u, 0, v]), h]); g.setAttribute('spotAt', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((_, i) => [i % 4, .95, i % 3 ? .3 : -.3])), 3));
  const box = new THREE.Box3(); for (const q of spots) box.expandByPoint(new THREE.Vector3(q[0], q[1], q[2])); box.expandByScalar(4); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  for (const k of span) { const m = new THREE.Mesh(g, material); m.position.x = k * P; m.name = 'Route66Tree'; m.raycast = () => {}; scenery.add(m); }
}
