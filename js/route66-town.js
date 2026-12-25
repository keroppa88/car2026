// ルート66(リアル版)の道ばたの建物。初期開発版(map/route66/sa02〜sa09.glb)の形をもとに、実物の寸法で組み直した物。
// 寸法はすべて m。敷地の中の座標: u = 道に沿って進む向き、y = 高さ、v = 道の中心から横へ(+ = 右、- = 左)
// 看板の絵は photo/66_*.png を貼る(差し替えるときは、同じ名前で上書きする)
import * as THREE from '../lib/three.module.js';

const TAU = Math.PI * 2;
// 敷地 [道の位置, 半分の長さ, 手前の横, 奥の横, 種類]。地面はここだけ平らにし、古いコンクリートの色にする(route66-map.js)
// ★ 建物の確認用の並び。true: 600 m ごとに全部の建物と看板がくり返し出てくる。false: 本番の並び
export const CHECK = true;
export const TOWN = CHECK ? 600 : 12000;   // 建物の並びがくり返す長さ(1 周 12000 を割り切る数)
export const LOTS = CHECK ? [
  { x: 150, half: 27, from: -8, to: -46, kind: 'gas' },
  { x: 270, half: 34, from: -8, to: -48, kind: 'gasAndChicken' },
  { x: 390, half: 25, from: -8, to: -44, kind: 'cafe', gravel: true },
  { x: 450, half: 96, from: 62, to: 190, kind: 'base', bare: true },
  { x: 510, half: 19, from: -8, to: -36, kind: 'diner' },
] : [
  { x: 1770, half: 27, from: -8, to: -46, kind: 'gas' },
  { x: 3630, half: 34, from: -8, to: -48, kind: 'gasAndChicken' },
  { x: 9390, half: 25, from: -8, to: -44, kind: 'cafe', gravel: true },
  { x: 10590, half: 96, from: 62, to: 190, kind: 'base', bare: true },
  { x: 11310, half: 19, from: -8, to: -36, kind: 'diner' },
];
// 標識 [位置, 横(+ = 進む車から見て右、- = 対向車向き)]
const NUMBER_SIGNS = CHECK ? [[70, 6.6]] : [[340, 6.6], [2560, 6.6], [6240, 6.6], [9080, 6.6], [11620, 6.6], [820, -6.6], [4130, -6.6], [8420, -6.6]];
const SPEED_SIGNS = CHECK ? [[325, 6.6]] : [[980, 6.6], [4380, 6.6], [7420, 6.6], [10190, 6.6], [1330, -6.6], [6100, -6.6], [9720, -6.6]];
const BILLBOARDS = CHECK ? [210] : [2880];
export const lotAt = (x, v, margin = 0) => LOTS.some((l) => Math.abs((((x - l.x + TOWN / 2) % TOWN) + TOWN) % TOWN - TOWN / 2) < l.half + margin && Math.sign(v) === Math.sign(l.to) && Math.abs(v) > Math.abs(l.from) - margin && Math.abs(v) < Math.abs(l.to) + margin);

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
    // 手割りのこけら板: 幅も長さもふぞろい、日に焼けた黄土〜こげ茶。段ごとに影
    shake: make(3, '#4a3420', (c) => { for (let row = 11; row >= -1; row--) { let x = -rnd() * 30; while (x < 512) { const w = 13 + rnd() * 26, v = .55 + rnd() * .62, l = 46 + rnd() * 13, y = row * 42.67; c.fillStyle = 'rgba(20,12,6,.75)'; c.fillRect(x, y + l - 2, w, 8); c.fillStyle = `rgb(${150 * v},${112 * v},${76 * v})`; c.fillRect(x + 1, y, w - 2, l); c.strokeStyle = 'rgba(50,30,14,.35)'; c.lineWidth = 1; for (let i = 0; i < 3; i++) { const q = x + 2 + rnd() * (w - 4); c.beginPath(); c.moveTo(q, y + 4); c.lineTo(q + (rnd() - .5) * 3, y + l - 2); c.stroke(); } x += w; } } }),
    boards: make(2.4, '#d8d4cc', (c) => { for (let i = 0; i < 12; i++) { const v = 196 + rnd() * 52; c.fillStyle = `rgb(${v},${v * .98},${v * .95})`; c.fillRect(i * 42.67 + 2, 0, 40, 512); c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(i * 42.67, 0, 2.6, 512); } for (let i = 0; i < 34; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '255,236,214' : '40,20,14'},${.10 + rnd() * .20})`; c.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 10, 14 + rnd() * 90); } }),
    // 入口や窓をうめつくす、旅行者のステッカーと写真(絵柄はなし。色の四角だけ)
    stickers: make(1.6, '#3a2420', (c) => { const tint = ['#e8e4da', '#d9c24a', '#b8342c', '#2f5f9a', '#3a7a4a', '#e6e0c8', '#c9773a', '#f0eee6', '#1f2430']; for (let i = 0; i < 330; i++) { const w = 14 + rnd() * 42, h = 12 + rnd() * 34, x = rnd() * 512, y = rnd() * 512; c.save(); c.translate(x, y); c.rotate((rnd() - .5) * .5); c.fillStyle = tint[Math.floor(rnd() * tint.length)]; if (rnd() < .25) { c.beginPath(); c.arc(0, 0, h * .6, 0, TAU); c.fill(); } else c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = tint[Math.floor(rnd() * tint.length)]; c.fillRect(-w * .32, -h * .12, w * .64, h * .2); c.restore(); } }),
    metal: make(2.4, '#c9c8c2', (c) => { for (let i = 0; i < 20; i++) { const x = i * 25.6, g = c.createLinearGradient(x, 0, x + 25.6, 0); g.addColorStop(0, grey(150)); g.addColorStop(.35, grey(226)); g.addColorStop(.6, grey(200)); g.addColorStop(1, grey(142)); c.fillStyle = g; c.fillRect(x, 0, 25.6, 512); } for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(122,64,28,${rnd() * .22})`; c.fillRect(rnd() * 512, rnd() * 512, 4 + rnd() * 20, 20 + rnd() * 90); } }),
    wood: make(2, '#a8907a', (c) => { for (let i = 0; i < 14; i++) { const v = .78 + rnd() * .36; c.fillStyle = `rgb(${198 * v},${176 * v},${150 * v})`; c.fillRect(0, i * 36.6, 512, 34); c.strokeStyle = 'rgba(70,50,34,.22)'; for (let j = 0; j < 6; j++) { const y = i * 36.6 + rnd() * 34; c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke(); } } }),
    concrete: make(4, '#aaa59a', (c) => { c.strokeStyle = 'rgba(50,46,40,.5)'; c.lineWidth = 3; c.strokeRect(0, 0, 512, 512); }),
    paint: make(3, '#f2f0ea', (c) => { for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(120,86,56,${rnd() * .14})`; c.fillRect(rnd() * 512, rnd() * 512, 3 + rnd() * 6, 30 + rnd() * 130); } }),
    // ガラス: 上は空、下は砂漠の映り込みと、薄暗い店内。夜は中の明かりがつく
    glass: make(3.2, '#3b4a55', (c) => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#8fb0c8'); g.addColorStop(.42, '#5d7688'); g.addColorStop(.5, '#4a4b45'); g.addColorStop(1, '#2a2b2a'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); c.fillStyle = 'rgba(255,255,255,.10)'; for (const x of [60, 290]) { c.beginPath(); c.moveTo(x, 512); c.lineTo(x + 180, 0); c.lineTo(x + 250, 0); c.lineTo(x + 70, 512); c.fill(); } }, { emissive: 0xffc67a, emissiveMap: insideMap(), emissiveIntensity: 0 }),
  };
}
// 看板の絵。photo/66_名前.png を 1 枚ずつ貼る。透明な所は抜けて、うしろの板が見える
const photos = {}, NO_CACHE = Math.floor(Date.now() / 600000);   // 差し替えたら 10 分以内に新しい絵になる
export function photo(name, lit = false, drawn = false) {   // drawn: 板ではなく、壁やタンクに直接かいた絵(細い線が遠くでも切れないように、なめらかに重ねる)
  if (photos[name]) return photos[name];
  const map = new THREE.TextureLoader().load(`photo/66_${name}.png?d=${NO_CACHE}`, undefined, undefined, () => console.warn('[Route66] 看板の絵がありません: photo/66_' + name + '.png')); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = photos[name] = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, ...(drawn ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : { alphaTest: .5 }), ...(lit ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 } : {}) }); m.userData.lit = lit; return m;
}

let made = null;
export function buildTown(scenery, spot, groundHeightAt, span, P, billboard) {
  const M = made ||= textures(), rgb = new THREE.Color(), standing = [];
  // 部品を材質ごとにまとめる箱
  const kit = (x, v0) => {   // v0: 地面の高さを合わせる横の位置
    const parts = {}, world = (q) => q, places = [];
    for (let c = x; c < P; c += TOWN) for (const k of span) { const X = c + k * P; if (X < -3000 || X > P + 3000) continue; const p = spot(c, 0), g = spot(c, v0); places.push([p.x + k * P, g.y + .01, p.z, Math.atan2(-Math.cos(p.turn), Math.sin(p.turn))]); }
    const bin = (m) => parts[m] ||= { pos: [], uv: [], col: [], nor: [] };
    const face = (m, colour, pts, uvs) => {   // 平らな多角形(凸)
      const b = bin(m), W = pts.map(world), n = new THREE.Vector3().crossVectors(new THREE.Vector3(...W[1]).sub(new THREE.Vector3(...W[0])), new THREE.Vector3(...W[2]).sub(new THREE.Vector3(...W[0]))).normalize();
      const l = new THREE.Vector3().crossVectors(new THREE.Vector3(...pts[1]).sub(new THREE.Vector3(...pts[0])), new THREE.Vector3(...pts[2]).sub(new THREE.Vector3(...pts[0]))).normalize(), tile = M[m]?.userData.tile || 1;
      const along = Math.hypot(l.x, l.z) > .25 ? [-l.z / Math.hypot(l.x, l.z), l.x / Math.hypot(l.x, l.z)] : null; rgb.set(colour);
      const st = uvs || pts.map(([u, y, v]) => along ? [(u * along[0] + v * along[1]) / tile, (m === 'glass' ? (y - .1) / 3.1 : Math.abs(l.y) > .3 ? y / Math.sqrt(1 - l.y * l.y) / tile : y / tile)] : [u / tile, v / tile]);
      for (let i = 1; i + 1 < pts.length; i++) for (const k of [0, i, i + 1]) { b.pos.push(...W[k]); b.uv.push(...st[k]); b.col.push(rgb.r, rgb.g, rgb.b); b.nor.push(n.x, n.y, n.z); }
    };
    const K = {
      world, face, put(geometry, material, name) { for (const [X, y, z, turn] of places) { const o = new THREE.Mesh(geometry, material); o.position.set(X, y, z); o.rotation.y = turn; o.name = 'Route66' + name; o.raycast = () => {}; scenery.add(o); standing.push(o); } },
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
      sign(name, at, right, w, h, both = false, lit = true) { const m = 'photo:' + name, [ru, rv] = right, [u, b, v] = at, n = [-rv, ru]; photo(name, lit); for (const s of both ? [1, -1] : [1]) face(m, '#ffffff', [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([a, e]) => [u + ru * a * s + n[0] * s * .10 * (both ? 1 : 0), b + e, v + rv * a * s + n[1] * s * .10 * (both ? 1 : 0)]), [[0, 0], [1, 0], [1, 1], [0, 1]]); },
      done(name) {
        for (const [m, b] of Object.entries(parts)) {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); if (M[m]) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
          K.put(g, M[m] || photo(m.slice(6)), name);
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
  const station = (K, u, v, colour, logo) => {   // 店(奥)+ 給油の屋根(手前)
    const W = 16.5, D = 7.6, H = 3.7, front = v + D / 2; K.box('stucco', '#f1ede2', u, 0, v, W, H, D, 0, ['concrete', '#b8b2a6']); K.box('paint', colour, u, H - .62, v, W + .06, .30, D + .06); K.box('stucco', '#e6e1d4', u, H, v, W + .24, .26, D + .24, 0, ['concrete', '#aaa498']);
    K.window(u - 3.6, .55, front, 6.4, 2.25, 1, 2); K.window(u + 1.0, .08, front, 1.05, 2.45, 1, 0, '#a8a49a'); K.window(u + 3.2, .55, front, 2.6, 2.25, 1, 0); K.box('metal', '#9e9a90', u + 6.4, .05, front + .02, 2.9, 2.75, .10);   // 大きな窓・入口・整備場のシャッター
    for (const a of [-1.6, .2]) K.window(u + W / 2, 1.5, v + a, .45, .85, 1, 0, '#d8d4c8', true); K.box('wood', '#7a6a58', u + W / 2, 0, v - 2.9, .12, 2.1, .95); cooler(K, u + 5.2, H + .26, v - 1.2);
    canopy(K, u - 1.2, front + 7.0, 13.6, 8.6, 4.35, colour); for (const a of [-2.7, 2.7]) { K.box('concrete', '#cfc7b6', u - 1.2 + a, 0, front + 7.0, 1.1, .16, 4.6); for (const b of [-1.2, 1.2]) pump(K, u - 1.2 + a, front + 7.0 + b, colour); K.tube('paint', '#d9b23a', [u - 1.2 + a, 0, front + 9.9], [u - 1.2 + a, .95, front + 9.9], .08, .08, 8); K.tube('paint', '#d9b23a', [u - 1.2 + a, 0, front + 4.1], [u - 1.2 + a, .95, front + 4.1], .08, .08, 8); }
    K.box('paint', '#e6e2d6', u - 1.2, 4.30, front + 11.36, 2.5, .68, .08); K.sign(logo, [u - 1.2, 4.34, front + 11.42], LEFT_LOT, 2.4, .60); for (let i = 0; i < 4; i++) K.tube('paint', '#242322', [u - 7.4, i * .23, front + .55], [u - 7.4, i * .23 + .21, front + .55], .33, .33, 12); K.tube('metal', '#8a4a34', [u + 4.75, 0, front + .5], [u + 4.75, .88, front + .5], .29, .29, 12);
  };
  const polePair = (K, u, v, y) => { for (const a of [-.9, .9]) K.tube('metal', '#a8a49a', [u, 0, v + a], [u, y, v + a], .10, .09, 8); };

  for (const lot of LOTS) {
    const K = kit(lot.x, (lot.from + lot.to) / 2);
    if (lot.kind === 'gas') {   // ガソリンスタンド(もとの sa06)
      station(K, 2, -39.5, '#a8342a', 'gas1_canopy'); K.tube('metal', '#a9a59a', [-20, 0, -19.5], [-20, 7.6, -19.5], .14, .11, 10); K.box('concrete', '#c0b8a8', -20, 0, -19.5, 1.6, .35, 1.6); K.box('paint', '#e6e2d6', -20, 5.2, -19.5, .18, 2.7, 2.05); K.sign('gas1_pole', [-20, 5.25, -19.5], AHEAD, 1.95, 2.6, true);
    } else if (lot.kind === 'gasAndChicken') {   // ガソリンスタンドとフライドチキンの店(もとの sa04)
      station(K, -15, -40, '#2d5688', 'gas2_canopy');
      const u = 17, v = -38, W = 15, D = 10, H = 3.9, f = v + D / 2; K.box('brick', '#ffffff', u, 0, v, W, H, D, 0, ['concrete', '#b4ada0']); K.box('stucco', '#efe9da', u, H - .02, v, W + .2, .42, D + .2, 0, ['concrete', '#aaa498']);
      K.window(u - 3.9, .75, f, 5.6, 1.9, 1, 2); K.window(u + .55, .08, f, 1.7, 2.5, 1, 1, '#b9b4a8'); K.window(u + 4.5, .75, f, 4.4, 1.9, 1, 1); K.window(u - W / 2, .75, v + 1.6, 4.6, 1.9, -1, 1, '#d8d4c8', true);
      K.poly('paint', '#a8231c', [[u - W / 2 - .15, f], [u + W / 2 + .15, f], [u + W / 2 + .15, f + .06], [u - W / 2 - .15, f + .06]], 2.75, .72); for (let i = 0; i < 15; i++) { const a = u - W / 2 + i, c = i % 2 ? '#e9e0cc' : '#a8231c'; K.poly('paint', c, [[a, f], [a + 1, f], [a + 1, f + 1.15], [a, f + 1.15]], 2.72 - .001 * i, .05); }   // 赤と白のひさし
      K.sign('chicken_roof', [u, H - .18, f + .16], LEFT_LOT, 6.2, .95); cooler(K, u + 4.2, H + .4, v - 2); for (const a of [-2.4, 2.6]) { K.box('wood', '#8a5a3a', u + a, .72, f + 3.4, 1.7, .07, .8); for (const b of [-.75, .75]) K.box('wood', '#8a5a3a', u + a, .42, f + 3.4 + b, 1.7, .06, .28); K.box('wood', '#6e4a32', u + a, 0, f + 3.4, .1, .72, 1.5); }
      K.box('stone', '#ffffff', 1.5, 0, -19.4, 1.5, .7, 3.4); polePair(K, 1.5, -19.4, 7.4); K.box('paint', '#e6e2d6', 1.5, 6.05, -19.4, .18, 1.35, 4.2); K.sign('chicken_pole', [1.5, 6.1, -19.4], AHEAD, 4.1, 1.25, true); K.box('paint', '#e6e2d6', 1.5, 3.3, -19.4, .18, 2.4, 1.85); K.sign('gas2_pole', [1.5, 3.35, -19.4], AHEAD, 1.75, 2.3, true);
    } else if (lot.kind === 'cafe') {   // バグダッド・カフェ(写真をもとに): 赤い板壁、こけら板の急な屋根、道へ突き出た三角の玄関と看板、斜めの柱、丸太のくい
      let q = 7; const rnd = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296);
      const RED = '#74302a', POST = '#8a5a34', DARK = '#3a281c', f = -24, back = -32.6, L = -9, R2 = 11.6, bulb = (u, y, v) => K.box('glass', '#fff6dc', u, y, v, .05, .07, .05);
      K.box('boards', RED, (L + R2) / 2, 0, (f + back) / 2, R2 - L, 3.1, f - back, 0, ['concrete', '#a39a8a']); K.box('concrete', '#c6bca8', 1.3, -.06, f + 2.7, 22.4, .16, 5.5);
      // 左右の屋根: 手前だけの急なこけら屋根。うしろは平らな屋上
      for (const [a0, a1] of [[L - .45, 0], [0, R2 + .45]]) {
        K.face('shake', '#ffffff', [[a0, 2.0, f + 1.3], [a1, 2.0, f + 1.3], [a1, 4.0, f - .35], [a0, 4.0, f - .35]]); K.face('wood', DARK, [[a0, 1.93, f + 1.26], [a1, 1.93, f + 1.26], [a1, 2.7, f], [a0, 2.7, f]]); K.face('wood', DARK, [[a0, 4.0, f - .37], [a1, 4.0, f - .37], [a1, 3.05, f - .37], [a0, 3.05, f - .37]]);
        const e = a0 < 0 ? a0 : a1; K.face('wood', '#5c4028', [[e, 1.93, f + 1.3], [e, 2.7, f], [e, 3.1, f - .37], [e, 4.0, f - .35]]);
        for (let u = a0; u < a1 - .2;) { const w = .10 + rnd() * .16, h = rnd() * .15; K.face('shake', '#e8dcc8', [[u, 3.93, f - .30], [u + w, 3.93, f - .30], [u + w, 4.01 + h, f - .36 - h * .7], [u, 4.01 + h, f - .36 - h * .7]]); u += w + (rnd() < .2 ? .12 : .01); }   // 上のふちは、ぎざぎざ
        for (let u = a0 + .2; u < a1; u += .42) if (Math.abs(u) > 3) bulb(u, 1.84, f + 1.32);
      }
      // 三角の玄関(横からの写真で測った寸法): 棟の高さ 4.9 m でほぼ水平、軒 1.95 m、上ほど 0.7 m 前へ出る
      for (const s1 of [-1, 1]) {
        const panel = (d) => [[s1 * (2.5 - d), 1.95 - d * .3, f + 3.7], [0, 4.92 - d * 1.5, f + 4.4 - d * .5], [0, 4.82 - d * 1.5, f - 1.4], [s1 * (2.5 - d), 1.95 - d * .3, f - .1]]; K.face('shake', '#ffffff', panel(0)); K.face('wood', DARK, panel(.12));
        K.tube('wood', '#6a4a2c', [s1 * 2.52, 1.88, f + 3.72], [0, 4.88, f + 4.42], .09, .09, 6); K.tube('wood', POST, [s1 * 2.95, 0, f + 4.6], [s1 * 1.05, 3.5, f + 3.95], .12, .11, 7); K.tube('wood', POST, [s1 * 1.95, 0, f + 3.4], [s1 * 1.85, 2.6, f + 3.5], .10, .10, 7); for (const v of [.6, 1.6, 2.6]) K.tube('wood', POST, [s1 * 2.95, 0, f + v + .2], [s1 * 2.4, 2.0, f + v], .09, .08, 7);
        for (let i = 1; i < 9; i++) bulb(s1 * 2.55 * (1 - i / 9), 1.84 + 2.95 * i / 9, f + 3.75 + .7 * i / 9);
      }
      K.tube('wood', '#6a4a2c', [-1.6, 2.92, f + 3.62], [1.6, 2.92, f + 3.62], .09, .09, 7);
      K.face('boards', '#4c211d', [[-2.4, .1, f + .04], [2.4, .1, f + .04], [2.4, 1.98, f + .04], [0, 4.7, f + .04], [-2.4, 1.98, f + .04]]); K.box('wood', '#d6cfbe', .5, .1, f + .10, 1.12, 2.2, .10); K.face('stickers', '#ffffff', [[.04, .3, f + .17], [.96, .3, f + .17], [.96, 2.2, f + .17], [.04, 2.2, f + .17]]);
      K.face('stickers', '#ffffff', [[-2.0, .7, f + .08], [-.25, .7, f + .08], [-.25, 2.3, f + .08], [-2.0, 2.3, f + .08]]); K.face('stickers', '#ffffff', [[1.2, .8, f + .08], [2.1, .8, f + .08], [2.1, 2.2, f + .08], [1.2, 2.2, f + .08]]); K.box('paint', '#d9d6cc', .5, 2.42, f + .22, 1.0, .32, .36);
      // 斜めの柱: 上は軒先、下は外へ開く
      for (const u of [-9.1, -7.2, -5.3]) K.tube('wood', POST, [u - .55, 0, f + 1.75], [u, 2.0, f + 1.2], .10, .09, 7); for (const u of [5.0, 7.1, 9.2, 11.3]) K.tube('wood', POST, [u + .55, 0, f + 1.75], [u, 2.0, f + 1.2], .10, .09, 7);
      // 左: 窓、丸い看板、車輪。右: ステッカーの窓、赤い長いす
      K.window(-7.9, .75, f, 1.3, 1.15, 1, 1, '#6a2a22'); K.sign('cafe_round', [-5.8, .62, f + .12], LEFT_LOT, 1.2, 1.2); K.window(5.9, .75, f, 3.6, 1.3, 1, 2, '#6a2a22'); K.face('stickers', '#ffffff', [[4.15, .78, f + .07], [7.65, .78, f + .07], [7.65, 1.42, f + .07], [4.15, 1.42, f + .07]]); K.window(10.0, .75, f, 1.7, 1.3, 1, 1, '#6a2a22');
      for (const u of [-6.95, -4.65]) { const w = f + .72; for (let i = 0; i < 14; i++) { const t = i / 14 * TAU, n = (i + 1) / 14 * TAU, at2 = (t2, g) => [u + Math.cos(t2) * g, .72 + Math.sin(t2) * g, w - Math.sin(t2) * g * .18]; K.tube('wood', '#d8d2c4', at2(t, .6), at2(n, .6), .035, .035, 4); if (i % 2) K.tube('wood', '#d8d2c4', at2(t, .05), at2(t, .6), .022, .022, 4); } }
      K.box('paint', '#b3352c', 7.2, .38, f + .72, 5.2, .16, .62); K.box('paint', '#b3352c', 7.2, .5, f + .42, 5.2, .55, .12); for (const u of [4.8, 7.2, 9.6]) K.box('metal', '#c8c4ba', u, .1, f + .72, .08, .3, .5);
      K.tube('paint', '#e6e2d8', [4.3, .1, f + 2.8], [4.3, .78, f + 2.8], .04, .04, 6); K.tube('paint', '#e6e2d8', [4.3, .78, f + 2.8], [4.3, .82, f + 2.8], .48, .48, 14); for (const [u, w] of [[3.4, 2.5], [5.2, 3.1]]) { K.box('paint', '#e6e2d8', u, .5, f + w, .42, .05, .42); K.box('paint', '#e6e2d8', u + (u < 4 ? -.2 : .2), .5, f + w, .04, .48, .42); for (const a of [-.18, .18]) for (const c of [-.18, .18]) K.box('paint', '#e6e2d8', u + a, .1, f + w + c, .04, .4, .04); }
      K.box('metal', '#8d9298', -3.45, .1, f + 1.9, .95, 1.9, .75); K.window(-3.45, .75, f + 2.28, .75, 1.1, 1, 0, '#6d7278');
      // 看板(枠の外側で 2.1 × 1.35 m): 玄関の屋根の前のふちから、道の側へ突き出す。両方の車から読める
      { const c = f + 5.2; K.box('wood', '#7a5230', 0, 2.9, c, .13, 1.35, 2.1); for (const y of [2.88, 4.17]) K.box('wood', '#6a4526', 0, y, c, .24, .09, 2.14); for (const a of [-1.03, 1.03]) K.box('wood', '#6a4526', 0, 2.9, c + a, .24, 1.35, .08); K.sign('cafe_sign', [0, 3.0, c], AHEAD, 1.96, 1.137, true); for (const y of [2.94, 4.2]) K.tube('wood', '#6a4a2c', [0, y, f + 2.6], [0, y, c - 1], .06, .06, 6); }
      for (const a of [-.55, .55]) K.tube('metal', '#5c7a68', [13.9, 0, f + 6 + a], [13.9, 2.5, f + 6 + a], .04, .04, 6); K.box('metal', '#9a9c96', 13.9, 1.85, f + 6, .04, .7, 1.4); K.sign('cafe_blue', [13.9, 1.85, f + 6], AHEAD, 1.4, .7, true, false);
      // 給水塔: カフェに向かって右どなり 10 m、舗装のふちから 2 m 奥。寸法は写真から: 遠景の写真で脚 54 : 台から上 58、直径 30。
      // 脚立の人の座高とはしごの段を物差しにして、台 4.5 m・全高 9.3 m・直径 2.5 m。大きさだけ変えたい時は k(1 = この寸法)
      { const k = 1, H = 4.5 * k, TIP = 5.15 * k, CONE = 5.9 * k, RING = 6.35 * k, TOP = 9.12 * k, R = 1.25 * k, FOOT = 1.15 * k, NECK = .60 * k, CAGE = 1.14 * k, U = R2 + 10 + FOOT, V = -4.5 - 2 - FOOT, SKIN = '#e3d193', IRON = '#5d544c', PALE = '#d9d5ca', N = 28;
        const at = (a, b, y) => [U + a, y, V + b], ring = (g, y) => Array.from({ length: N }, (_, i) => at(Math.cos(i / N * TAU) * g, Math.sin(i / N * TAU) * g, y)), skin = (g0, y0, g1, y1, colour) => { const A = ring(g0, y0), B = ring(g1, y1); for (let i = 0; i < N; i++) { const j = (i + 1) % N; K.face('paint', colour, [A[i], A[j], B[j], B[i]], [[i * .1, y0 / 3], [(i + 1) * .1, y0 / 3], [(i + 1) * .1, y1 / 3], [i * .1, y1 / 3]]); } };
        skin(.14, TIP, R * .86, CONE - .14, '#d2bf80'); skin(R * .86, CONE - .14, R, CONE, '#d9c78a'); skin(R, CONE, R, TOP, SKIN); skin(R, TOP, R * .82, TOP + .13, '#dccb8e'); skin(R * .82, TOP + .13, .12, TOP + .26, '#d8c688'); skin(R + .05, RING - .07, R + .05, RING + .07, PALE);   // タンク: 下は円すい、上は丸い肩。白い輪
        const W = [[1, 1], [1, -1], [-1, -1], [-1, 1]], leg = (i, y) => { const h = FOOT + (NECK - FOOT) * y / H; return at(W[i][0] * h, W[i][1] * h, y); }, post = (i, y) => at(W[i][0] * CAGE, W[i][1] * CAGE, y), MID = 2.0 * k;
        for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; K.tube('paint', IRON, leg(i, 0), leg(i, H), .07, .06, 6); K.box('concrete', '#c0b7a5', leg(i, 0)[0], 0, leg(i, 0)[2], .42, .18, .42);
          for (const [a, b] of [[.05, MID], [MID, H - .05]]) { K.tube('paint', IRON, leg(i, a), leg(n, b), .028, .028, 4); K.tube('paint', IRON, leg(n, a), leg(i, b), .028, .028, 4); } K.tube('paint', IRON, leg(i, MID), leg(n, MID), .042, .042, 4); K.tube('paint', IRON, post(i, H), post(n, H), .07, .07, 5);   // 鉄骨: 2 段の筋かい
          K.tube('paint', PALE, post(i, H), post(i, RING), .055, .055, 6); K.tube('paint', PALE, post(i, H + 1.05 * k), post(n, H + 1.05 * k), .05, .05, 6); const m = at((W[i][0] + W[n][0]) / 2 * CAGE, (W[i][1] + W[n][1]) / 2 * CAGE, H + 1.0 * k); K.tube('paint', PALE, post(i, H + .08), m, .035, .035, 4); K.tube('paint', PALE, post(n, H + .08), m, .035, .035, 4); K.tube('paint', PALE, post(i, RING), at(W[i][0] * R * .71, W[i][1] * R * .71, RING), .05, .05, 5); }   // 白い枠: 山形の筋かい
        for (const y of [H - .06, H + .01]) K.face('metal', '#8f8a80', [at(-CAGE, -CAGE, y), at(CAGE, -CAGE, y), at(CAGE, CAGE, y), at(-CAGE, CAGE, y)]);
        for (const e of [-.17, .17]) { K.tube('metal', '#8d8980', at(e, -(R + .15), H), at(e, -(R + .15), TOP + .2), .02, .02, 4); K.tube('metal', '#8d8980', at(e, .18, .1), at(e, .18, H), .02, .02, 4); } for (let y = .35; y < TOP; y += .31) { const d = y < H ? .18 : -(R + .15); K.tube('metal', '#8d8980', at(-.17, d, y), at(.17, d, y), .013, .013, 4); } K.tube('metal', '#77736a', at(0, 0, 0), at(0, 0, TIP), .05, .05, 7);   // はしごと水の管
        const g = R + .02, y0 = 7.45 * k, y1 = y0 + .77 * k; photo('tower_name', false, true); for (let i = 0; i < 16; i++) { const a = (t) => (135 + 69 - 138 * t) * Math.PI / 180, p0 = a(i / 16), p1 = a((i + 1) / 16), c0 = [Math.cos(p0) * g, Math.sin(p0) * g], c1 = [Math.cos(p1) * g, Math.sin(p1) * g]; K.face('photo:tower_name', '#ffffff', [at(...c0, y0), at(...c1, y0), at(...c1, y1), at(...c0, y1)], [[i / 16, 0], [(i + 1) / 16, 0], [(i + 1) / 16, 1], [i / 16, 1]]); } }   // 店名: 走ってくる車と道の側から読める向き
      // 丸太のくいの列
      for (let i = 0; i < 9; i++) { const u = -11 + i * 3 + (rnd() - .5) * .5, h = .75 + rnd() * .35, t = (rnd() - .5) * .14; K.tube('wood', i % 3 ? '#b09a7c' : '#8a7458', [u, -.1, f + 8.6], [u + t, h, f + 8.6 + t], .17, .15, 9); }
      K.tube('metal', '#a8a8a4', [3.6, 3.0, f - 1.5], [3.6, 6.4, f - 1.5], .025, .02, 5); K.tube('metal', '#a8a8a4', [3.1, 6.0, f - 1.5], [4.1, 6.2, f - 1.5], .015, .015, 4);
      trees(scenery, K, [[15.5, -35.5, 7.6], [19.5, -32.5, 6.4], [-14, -36, 6.8], [9, -38, 7.8], [22, -37, 7]], span, P, billboard);
    } else if (lot.kind === 'diner') {   // 五角形の角のダイナー(もとの sa08): 石の腰壁、大きな窓、屋上の看板
      const foot = [[-7, -31.5], [-7, -23.8], [-3.6, -21], [6.4, -21], [6.4, -31.5]], inner = foot.map(([a, b]) => [a * .985, -26.2 + (b + 26.2) * .985]); K.poly('stone', '#ffffff', foot, 0, .85, false); K.poly('stucco', '#cfc6b4', inner, .85, 2.6, false); K.poly('wood', '#8a6a44', foot.map(([a, b]) => [a * 1.05, -26.2 + (b + 26.2) * 1.06]), 3.35, .5, true, 'concrete', '#aca598');
      K.window(-.9, .9, -21.08, 4.6, 2.3, 1, 1, '#8c8a80'); K.box('wood', '#8a4a26', 3.5, .02, -21.0, 1.1, 2.25, .12); K.window(5.3, 1.1, -21.08, 1.3, 1.7, 1, 0, '#8c8a80');
      { const a = foot[1], b = foot[2], q = (t, y, o) => [a[0] + (b[0] - a[0]) * t - o * .636, y, a[1] + (b[1] - a[1]) * t + o * .772]; K.face('glass', '#ffffff', [q(.08, .9, .03), q(.92, .9, .03), q(.92, 3.2, .03), q(.08, 3.2, .03)]); for (const t of [.08, .5, .92]) K.tube('paint', '#8c8a80', q(t, .9, .06), q(t, 3.2, .06), .05, .05, 5); }
      K.window(-7, .9, -27.6, 5.2, 2.3, -1, 1, '#8c8a80', true); K.sign('diner_fascia', [1.4, 3.42, -20.62], LEFT_LOT, 6.4, .40); for (const a of [-3.6, .9]) K.tube('metal', '#8a867c', [a, 3.8, -22.7], [a, 4.4, -22.7], .07, .07, 6); K.box('paint', '#17464b', -1.35, 4.35, -22.7, 5.2, 2.6, .14); K.sign('diner_roof', [-1.35, 4.4, -22.6], LEFT_LOT, 5.0, 2.5); K.sign('diner_roof', [-1.35, 4.4, -22.8], [-1, 0], 5.0, 2.5); cooler(K, 3.6, 3.85, -28.2); K.box('stucco', '#c8bfae', 3.6, 0, -33.2, 5.2, 2.7, 3.4, 0, ['concrete', '#aaa498']);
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
  const small = (name, x, v, w, h) => { const K = kit(x, v), dir = v > 0 ? 1 : -1; K.box('metal', '#a8aaa4', 0, -.2, v, .05, 2.3 + h, .07); K.sign(name, [-dir * .05, 1.95, v], [0, dir], w, h, false, false); K.face('metal', '#9a9c96', [[0, 1.95, v - w / 2], [0, 1.95, v + w / 2], [0, 1.95 + h, v + w / 2], [0, 1.95 + h, v - w / 2]]); K.done('RoadSign'); };
  for (const [x, v] of NUMBER_SIGNS) small('road_number', x, v, .76, .76);
  for (const [x, v] of SPEED_SIGNS) small('road_speed', x, v, .61, .76);
  for (const x of BILLBOARDS) { const K = kit(x, 19); for (const a of [-3, 0, 3]) K.box('wood', '#6e5a46', .15, -.6, 19 + a, .22, 5.9, .22); K.box('wood', '#8a7560', 0, 1.9, 19, .10, 3.7, 7.4); K.sign('billboard', [-.08, 1.98, 19], AHEAD, 7.2, 3.55, false, false); K.box('wood', '#7a6652', -.35, 1.75, 19, .6, .08, 7.4); for (const a of [-3, 0, 3]) K.tube('wood', '#6e5a46', [2.6, -.5, 19 + a], [.2, 4.2, 19 + a], .08, .08, 6); K.done('Billboard'); }

  return {
    lights(night) { M.glass.emissiveIntensity = night ? .80 : 0; for (const m of Object.values(photos)) if (m.userData.lit) m.emissiveIntensity = night ? .75 : 0; },   // 夜は窓と看板に明かり
    near(x) { for (const o of standing) o.visible = Math.abs(o.position.x - x) < (CHECK ? 1000 : 3000); },   // 遠くの建物は描かない
  };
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
  K.put(g, material, 'Tree');
}
