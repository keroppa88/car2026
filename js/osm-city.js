import * as THREE from '../lib/three.module.js';
import { facadeMaterial, buildTokyoBuildings, landmarkWalls, Walls } from './tokyo-facade.js?v=16';
import { honganjiPart, addHonganji, inCourt, COPPER, STONE as TEMPLE_STONE } from './tokyo-honganji.js?v=2';
import { planYaesu, buildYaesu } from './tokyo-yaesu.js?v=4';
import { buildPalace } from './tokyo-palace.js?v=5';
import { planBoj, buildBoj } from './tokyo-boj.js?v=2';
import { drawTokyoMap } from './tokyo-map.js?v=2';
import { planGinza, buildGinza, clearGinza } from './tokyo-ginza.js?v=6';
import { planNihonbashi, buildNihonbashi } from './tokyo-nihonbashi.js?v=3';
import { buildChuo } from './tokyo-chuo.js?v=1';
import { applyTidy, carriageFaces, carriageMask, buildPillars, paving, bareGround, cityWater, bankWall } from './tokyo-tidy.js?v=15';
import { loadNativeSurfaces, loadFoam, loadWalls, loadLamps, buildEnoden, updateWaterTime, setSeaNight } from './native-surfaces.js?v=katase1';

// 日本橋ステージ: OpenStreetMap のデータ(map/nihonbashi-city.json、tools/osm_to_city.py で作る)から街を組み立てる。
//  - 道路: OSM の道の中心線に、車線数 × 3.25m の幅で路面を敷く。上下線が別の道(一方通行の片側)はそのまま並ぶ。
//  - 白線: 車線の境(白の破線)、外側線。対面通行の道は中央線(片側2車線以上は黄、それ以外は白の破線)。
//    一方通行の片側の道は、進む向きの右の端(中央分離側)を黄色にする。交差点の中は線を引かない。
//  - 建物: OSM の建物の形を立ち上げる。高さは階数(×3.5m)、無ければ広さから決める。窓の模様は棟ごと。
//  - 水: 川の面。橋の道の上は走れ、それ以外の水には入れない。
//  - 首都高: 高さ9.5mの高架(見た目だけ)。
// 地図データ © OpenStreetMap contributors (ODbL)

const LANE = 3.25;
const PWALK_TOP = 0xaab0b5, PWALK_LOT = 0x8f8b84;   // TOKYO: 段差のある歩道の上面 / 歩道でない道ぞいの敷地
const ASPHALT = 0x3d3f42, SIDEWALK_COLOR = 0x45474a, WALK = 0x8d8c88, GRASS = 0x6f9a4f, WATER = 0x3d6b66, CONCRETE = 0x8e9196;
const WALL_COLORS = [
  0xe8e4da, 0xd9d3c4, 0xcfc8b8, 0xbfc5c9, 0xb4b8bb, 0xa9a49a, 0xd6cfbe,
  0xc9bfae, 0x9fa6ab, 0xe2dccd, 0xb9ab95, 0x8f9498, 0xcfd3d6, 0xa3988a,
];
// ニューヨーク: れんが・砂岩・石灰岩。香港: 白・クリーム・淡い色のマンション。
const GLASS_COLORS = [0x9fb4c4, 0x8ea6b8, 0xa9bccb, 0x7f97aa, 0xb3c3cf];

// 窓の模様の種類。1枚の絵 = 横 bays 区画 × 縦 floors 階。tileW・tileH はその実寸(m)。
const STYLES = [
  { name: 'band', bays: 4, floors: 4, tileW: 12, tileH: 14.4 },     // 横長の帯窓(オフィス)
  { name: 'punch', bays: 4, floors: 4, tileW: 12, tileH: 14.0 },    // 四角い窓が並ぶ
  { name: 'curtain', bays: 4, floors: 4, tileW: 8, tileH: 16.0 },   // ガラス張り(高層)
  { name: 'house', bays: 4, floors: 4, tileW: 12, tileH: 11.6 },    // 小さな窓とベランダ(低層)
  { name: 'slit', bays: 4, floors: 4, tileW: 8, tileH: 14.4 },      // 縦長の細い窓
  { name: 'grid', bays: 6, floors: 4, tileW: 10.8, tileH: 15.6 },   // 石の格子に四角い窓(丸の内のビル)
  { name: 'classic', bays: 4, floors: 4, tileW: 12, tileH: 19.2 },  // 縦長の大きな窓と軒の帯(戦前の石造り)
  { name: 'fin', bays: 8, floors: 4, tileW: 9.6, tileH: 16.0 },     // ガラスに縦のルーバー(新しい高層)
];

function seeded(n) {
  let s = (Math.abs(n | 0) * 9301 + 49297) % 233280 || 7;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

// 窓の絵(色)と、夜に光る窓の絵(発光)。壁は白で描き、棟の色は頂点の色で掛ける。
function makeStyleTextures(style, index) {
  const W = 256, H = 256, bw = W / style.bays, fh = H / style.floors;
  const color = document.createElement('canvas'); color.width = W; color.height = H;
  const glow = document.createElement('canvas'); glow.width = W; glow.height = H;
  const g = color.getContext('2d'), e = glow.getContext('2d');
  const R = seeded(1000 + index * 77);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  e.fillStyle = '#000000'; e.fillRect(0, 0, W, H);
  const glass = '#2f3946', frame = '#8b9096';
  const lit = () => true;   // 発光の絵には全部の窓を描く。点いているかは窓ごとにシェーダーで決める(建物ごとに2〜5割)
  const litColor = () => (R() < 0.7 ? '#ffe2b0' : '#fff4dc');
  for (let f = 0; f < style.floors; f++) {
    const y0 = f * fh;
    if (style.name === 'band') {
      g.fillStyle = glass; g.fillRect(0, y0 + fh * 0.28, W, fh * 0.46);
      g.fillStyle = frame; for (let b = 0; b <= style.bays * 2; b++) g.fillRect(b * bw / 2 - 1, y0 + fh * 0.28, 2, fh * 0.46);
      for (let b = 0; b < style.bays; b++) if (lit()) { e.fillStyle = litColor(); e.fillRect(b * bw, y0 + fh * 0.28, bw, fh * 0.46); }
    } else if (style.name === 'curtain') {
      g.fillStyle = '#5d7386'; g.fillRect(0, y0, W, fh);
      g.fillStyle = '#c9d3db'; g.fillRect(0, y0 + fh - 3, W, 3);
      for (let b = 0; b <= style.bays; b++) g.fillRect(b * bw - 1, y0, 2, fh);
      for (let b = 0; b < style.bays; b++) if (lit()) { e.fillStyle = litColor(); e.fillRect(b * bw + 2, y0 + 2, bw - 4, fh - 6); }
    } else if (style.name === 'house') {
      for (let b = 0; b < style.bays; b++) {
        const x0 = b * bw;
        g.fillStyle = glass; g.fillRect(x0 + bw * 0.2, y0 + fh * 0.22, bw * 0.6, fh * 0.48);
        g.fillStyle = '#9a9690'; g.fillRect(x0 + bw * 0.08, y0 + fh * 0.7, bw * 0.84, fh * 0.12);   // ベランダの手すり
        if (lit()) { e.fillStyle = litColor(); e.fillRect(x0 + bw * 0.2, y0 + fh * 0.22, bw * 0.6, fh * 0.48); }
      }
    } else if (style.name === 'slit') {
      for (let b = 0; b < style.bays * 2; b++) {
        const x0 = b * bw / 2;
        g.fillStyle = glass; g.fillRect(x0 + bw * 0.12, y0 + fh * 0.12, bw * 0.24, fh * 0.72);
        if (lit()) { e.fillStyle = litColor(); e.fillRect(x0 + bw * 0.12, y0 + fh * 0.12, bw * 0.24, fh * 0.72); }
      }
    } else if (style.name === 'grid') {
      for (let b = 0; b < style.bays; b++) {
        const x0 = b * bw;
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0 + bw * 0.14, y0 + fh * 0.18, bw * 0.72, fh * 0.6);   // 彫りの影
        g.fillStyle = glass; g.fillRect(x0 + bw * 0.2, y0 + fh * 0.24, bw * 0.6, fh * 0.52);
        g.fillStyle = frame; g.fillRect(x0 + bw * 0.49, y0 + fh * 0.24, bw * 0.03, fh * 0.52);
        if (lit()) { e.fillStyle = litColor(); e.fillRect(x0 + bw * 0.2, y0 + fh * 0.24, bw * 0.6, fh * 0.52); }
      }
    } else if (style.name === 'classic') {
      g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y0 + fh * 0.9, W, fh * 0.1);   // 軒の帯
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y0 + fh * 0.88, W, fh * 0.03);
      for (let b = 0; b < style.bays; b++) {
        const x0 = b * bw;
        g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x0 + bw * 0.24, y0 + fh * 0.08, bw * 0.52, fh * 0.74);   // 窓の縁取り
        g.fillStyle = glass; g.fillRect(x0 + bw * 0.29, y0 + fh * 0.12, bw * 0.42, fh * 0.66);
        g.fillStyle = frame; g.fillRect(x0 + bw * 0.49, y0 + fh * 0.12, bw * 0.02, fh * 0.66); g.fillRect(x0 + bw * 0.29, y0 + fh * 0.5, bw * 0.42, fh * 0.02);
        if (lit()) { e.fillStyle = litColor(); e.fillRect(x0 + bw * 0.29, y0 + fh * 0.12, bw * 0.42, fh * 0.66); }
      }
    } else if (style.name === 'fin') {
      g.fillStyle = '#4f6274'; g.fillRect(0, y0, W, fh);
      g.fillStyle = '#c4ccd2'; g.fillRect(0, y0 + fh - 4, W, 4);
      for (let b = 0; b < style.bays; b++) {
        if (lit()) { e.fillStyle = litColor(); e.fillRect(b * bw + 6, y0 + 2, bw - 12, fh - 8); }
        g.fillStyle = '#e4e7e9'; g.fillRect(b * bw - 3, y0, 6, fh);   // 縦のルーバー
      }
    } else {
      for (let b = 0; b < style.bays; b++) {
        const x0 = b * bw;
        g.fillStyle = frame; g.fillRect(x0 + bw * 0.16, y0 + fh * 0.24, bw * 0.68, fh * 0.5);
        g.fillStyle = glass; g.fillRect(x0 + bw * 0.19, y0 + fh * 0.27, bw * 0.62, fh * 0.44);
        if (lit()) { e.fillStyle = litColor(); e.fillRect(x0 + bw * 0.19, y0 + fh * 0.27, bw * 0.62, fh * 0.44); }
      }
    }
    // 階の境の目地
    if (style.name !== 'curtain' && style.name !== 'fin') { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, y0, W, 2); }
  }
  const mk = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: mk(color, true), emissiveMap: mk(glow, true) };
}


function ribbon(pts, width, y, out, dash) {
  // 折れ線に沿った帯。dash=[塗る長さ, 空ける長さ] なら破線。
  const seg = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-3) continue;
    seg.push([x0, z0, x1, z1, L]);
  }
  let s = 0;
  for (const [x0, z0, x1, z1, L] of seg) {
    const tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = tz * width / 2, nz = -tx * width / 2;
    const pieces = [];
    if (!dash) pieces.push([0, L]);
    else {
      const per = dash[0] + dash[1];
      let t = 0;
      while (t < L) {
        const ph = (s + t) % per;
        if (ph < dash[0]) { const e = Math.min(L, t + dash[0] - ph); pieces.push([t, e]); t = e; }
        else t += per - ph;
      }
    }
    for (const [a, b] of pieces) {
      const ax = x0 + tx * a, az = z0 + tz * a, bx = x0 + tx * b, bz = z0 + tz * b;
      out.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz,
        bx + nx, y, bz + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz);
    }
    s += L;
  }
}
function rect(x, z, ang, len, wid, y, out) {
  const tx = Math.sin(ang), tz = Math.cos(ang), hx = tx * len / 2, hz = tz * len / 2, nx = tz * wid / 2, nz = -tx * wid / 2;
  const p = (a, b) => [x + hx * a + nx * b, y, z + hz * a + nz * b];
  out.push(...p(-1, 1), ...p(-1, -1), ...p(1, 1), ...p(1, 1), ...p(-1, -1), ...p(1, -1));
}
// TOKYO: 段差のある歩道(東京都の道路データの歩道部、tools/tokyo_dsm/plateau_walks.py)。上面 0.15m・縁石の立ち上がり。
//  車が乗り上げられるように、見えない支えの面(上面 + 縁から外へ 0.5m の坂)を返す
function buildPWalk(data, g) {
  const H = 0.15, BEV = 0.5;
  let top = [], curb = { p: [], n: [] }, sup = [];
  const signed = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x0, z0] = r[i], [x1, z1] = r[(i + 1) % r.length]; a += x0 * z1 - x1 * z0; } return a / 2; };
  for (const w of data.pwalk) {
    const contour = w.o.map(([x, z]) => new THREE.Vector2(x, z)), holes = w.h.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
    let tris; try { tris = data.walkTop && w.h.length ? [] : THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { continue; }   // walkTop: 穴のある歩道は、穴のない形に切り分けてある
    const V = [...w.o, ...w.h.flat()];
    for (const [a, b, c] of tris) for (const k of [a, b, c]) { top.push(V[k][0], H, V[k][1]); if (!data._tokyo) sup.push(V[k][0], H, V[k][1]); }
    // 縁: 立ち上がり(見える)と、外へ下がる坂(見えない支え)
    const outerSign = signed(w.o) > 0 ? 1 : -1;
    for (const [ri, r] of [w.o, ...w.h].entries()) {
      const sgn = ri === 0 ? outerSign : -outerSign, n = r.length;   // 外へ向く側
      const off = r.map((q, i) => {
        const p0 = r[(i - 1 + n) % n], p1 = r[(i + 1) % n];
        let dx = p1[0] - p0[0], dz = p1[1] - p0[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        return [q[0] + dz * sgn * BEV, q[1] - dx * sgn * BEV];   // 左右どちらが外かは輪の向きで決まる
      });
      for (let i = 0; i < n; i++) {
        const a = r[i], b = r[(i + 1) % n], a2 = off[i], b2 = off[(i + 1) % n];
        const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1, nx = ez / l * sgn, nz = -ex / l * sgn;
        curb.p.push(a[0], 0, a[1], b[0], 0, b[1], b[0], H, b[1], a[0], 0, a[1], b[0], H, b[1], a[0], H, a[1]);
        for (let k = 0; k < 6; k++) curb.n.push(nx, 0, nz);
        sup.push(a[0], H, a[1], b[0], H, b[1], b2[0], 0.001, b2[1], a[0], H, a[1], b2[0], 0.001, b2[1], a2[0], 0.001, a2[1]);
      }
    }
  }
  for (const w of data.walkTop || []) for (const f of THREE.ShapeUtils.triangulateShape(w.o.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const k of f) top.push(w.o[k][0], H, w.o[k][1]);
  // 歩道: ビルの敷地(LOT_COLORS・PWALK_LOT)より明るい灰色で分ける
  if (data._tokyo) {
    top = data._tokyo.ramp(top).p;
    curb = data._tokyo.ramp(curb.p, curb.n);
    sup = data._tokyo.ramp(sup).p.concat(top);
  }
  const mt = flatMesh(top, data.pillars ? 0x8d8b86 : PWALK_TOP); mt.name = 'pwalk-top'; if (data.pillars) paving(mt.material); g.add(mt);
  const gc = new THREE.BufferGeometry(); gc.setAttribute('position', new THREE.Float32BufferAttribute(curb.p, 3)); gc.setAttribute('normal', new THREE.Float32BufferAttribute(curb.n, 3));
  const mc = new THREE.Mesh(gc, new THREE.MeshLambertMaterial({ color: data.curbColor ? new THREE.Color(data.curbColor).getHex() : 0x9d9e9b, side: THREE.DoubleSide })); mc.name = 'pwalk-curb'; g.add(mc);
  // Keep downward wheel rays local even after subdividing ramps. Each triangle
  // belongs to one mesh, whose bounds include the full triangle across tile seams.
  const tiles = new Map();
  for (let i = 0; i < sup.length; i += 9) {
    const k = Math.floor(sup[i] / 180) * 100003 + Math.floor(sup[i+2] / 180);
    if (!tiles.has(k)) tiles.set(k, []);
    const p = tiles.get(k);
    for (let j = 0; j < 9; j++) p.push(sup[i+j]);
  }
  const mat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide, name: 'M06_Steel_Smoke' });
  return [...tiles.values()].map(p => {
    const gs = new THREE.BufferGeometry();
    gs.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    gs.computeBoundingBox(); gs.computeBoundingSphere();
    const ms = new THREE.Mesh(gs, mat);
    ms.name = 'pwalk-support'; ms.userData.noLift = true; g.add(ms);
    return ms;
  });
}

function flatMesh(positions, color) {
  // 三角形の向きを上向きにそろえる(裏向きだと両面表示で暗く塗られる)
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ux = positions[i + 3] - positions[i], uz = positions[i + 5] - positions[i + 2];
    const vx = positions[i + 6] - positions[i], vz = positions[i + 8] - positions[i + 2];
    if (uz * vx - ux * vz < 0) {
      for (let k = 0; k < 3; k++) { const a = positions[i + 3 + k]; positions[i + 3 + k] = positions[i + 6 + k]; positions[i + 6 + k] = a; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const n = new Float32Array(positions.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.name = 'tokyoeki-markings';
  return mesh;
}

const _BOX = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  return { p: g.getAttribute('position').array, n: g.getAttribute('normal').array };
})();
function boxInto(out, cx, cy, cz, sx, sy, sz, ang = 0, skip = '') {   // skip: 作らない面(y 上下 / b 下 / z 両端)
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let i = 0; i < _BOX.p.length; i += 3) {
    if (skip && (skip.includes('y') && _BOX.n[i + 1] || skip.includes('b') && _BOX.n[i + 1] < 0 || skip.includes('z') && _BOX.n[i + 2])) continue;
    const x = _BOX.p[i] * sx, y = _BOX.p[i + 1] * sy, z = _BOX.p[i + 2] * sz;
    out.p.push(cx + x * c + z * s, cy + y, cz - x * s + z * c);
    const nx = _BOX.n[i], ny = _BOX.n[i + 1], nz = _BOX.n[i + 2];
    out.n.push(nx * c + nz * s, ny, -nx * s + nz * c);
  }
}
// 上向きの面: 上から見て三角形の向きを揃える(裏向きだと DoubleSide で法線が反転して暗くなる)。末尾から1回だけ見ればよいよう、済んだ位置を覚える
function upward(p) {
  for (let k = p._up || 0; k + 8 < p.length; k += 9) {
    const ax = p[k], az = p[k + 2], bx = p[k + 3], bz = p[k + 5], cx = p[k + 6], cz = p[k + 8];
    if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) for (let q = 0; q < 3; q++) { const t = p[k + 3 + q]; p[k + 3 + q] = p[k + 6 + q]; p[k + 6 + q] = t; }
  }
  p._up = p.length - (p.length % 9);
}
function solidMesh(o, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
}



function polyFill(rings, y, color) {
  // rings: [{o, h}] → 上向きの面
  const shapes = rings.map(({ o, h }) => {
    const sh = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z)));
    (h || []).forEach((hh) => sh.holes.push(new THREE.Path(hh.map(([x, z]) => new THREE.Vector2(x, -z)))));
    return sh;
  });
  const g = new THREE.ShapeGeometry(shapes);
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);       // (x, y) → (x, 0, -y) なので z = z
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.matrixAutoUpdate = false; return m;
}
function disc(x, z, r, y, out) {
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2;
    out.push(x, y, z, x + Math.sin(b) * r, y, z + Math.cos(b) * r, x + Math.sin(a) * r, y, z + Math.cos(a) * r);
  }
}
// 折れ線の i 番目の折れ目の外側のすき間を埋める。ゆるい折れ(25度まで)は両側の帯の縁をのばした交点まで(角が増えない)、急な折れは丸く
function joint(p, i, r, y, out) {
  const [x, z] = p[i], ax = x - p[i - 1][0], az = z - p[i - 1][1], bx = p[i + 1][0] - x, bz = p[i + 1][1] - z;
  const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1, cr = (ax * bz - az * bx) / la / lb, dt = (ax * bx + az * bz) / la / lb;
  if (dt < 0.906) { disc(x, z, r, y, out); return; }
  if (Math.abs(cr) < 1e-5) return;
  const s = cr > 0 ? 1 : -1, nx = az / la * s, nz = -ax / la * s, mx = bz / lb * s, mz = -bx / lb * s;   // 外側の向き
  const k = r / (1 + dt), tx = x + (nx + mx) * k, tz = z + (nz + mz) * k;
  const A = [x + nx * r, z + nz * r], B = [x + mx * r, z + mz * r];
  for (const [u, v] of [[A, [tx, tz]], [[tx, tz], B]]) {
    const up = (u[1] - z) * (v[0] - x) - (u[0] - x) * (v[1] - z) > 0, [c, d] = up ? [u, v] : [v, u];
    out.push(x, y, z, c[0], y, c[1], d[0], y, d[1]);
  }
}
const roadWidth = (r) => r.w || (r.lanes === 1 && !r.oneway ? 4.5 : r.lanes * LANE);   // TOKYO: r.w = 東京都の道路データで測った車道の幅
const laneWidth = (r) => (r.w ? r.w / Math.max(1, r.lanes) : LANE);
function cumLen(p) { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return s; }
function cut(p, s, a, b) {
  const out = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const A = Math.max(a, s[i]), B = Math.min(b, s[i + 1]); if (B <= A) continue;
    const L = s[i + 1] - s[i] || 1, at = (t) => [p[i][0] + (p[i + 1][0] - p[i][0]) * (t - s[i]) / L, p[i][1] + (p[i + 1][1] - p[i][1]) * (t - s[i]) / L];
    if (!out.length) out.push(at(A)); out.push(at(B));
  }
  return out;
}
function offset(p, d) {
  return p.map((q, i) => {
    const a = p[Math.max(i - 1, 0)], b = p[Math.min(i + 1, p.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] + (b[1] - a[1]) / L * d, q[1] - (b[0] - a[0]) / L * d];     // 進む向きの左へ d
  });
}

// 2つ以上の道路が重なる所(合流・並走・短い取り付け道路)を調べる升目(2m)。そこには線を引かない
function makeCoverage(data, extra = 0, only = null) {   // extra: 半幅に足す幅、only: 対象の道を選ぶ(なければ全部)
  const [X0, Z0, X1, Z1] = data.bounds, C = 2, W = Math.ceil((X1 - X0) / C), H = Math.ceil((Z1 - Z0) / C);
  const m = new Uint16Array(W * H);   // 0=なし / 1..=道路番号+1 / 65535=重なり
  data.roads.forEach((r, id) => {
    if (only && !only(r)) return;
    const half = roadWidth(r) / 2 + extra, p = r.pts, me = id + 1;
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 1.5);
      for (let k = 0; k <= n; k++) {
        const cx = x0 + (x1 - x0) * k / n, cz = z0 + (z1 - z0) * k / n;
        for (let dz = -half; dz <= half; dz += 1.5) for (let dx = -half; dx <= half; dx += 1.5) {
          if (dx * dx + dz * dz > half * half) continue;
          const ix = Math.floor((cx + dx - X0) / C), iz = Math.floor((cz + dz - Z0) / C);
          if (ix < 0 || iz < 0 || ix >= W || iz >= H) continue;
          const v = m[iz * W + ix];
          m[iz * W + ix] = v === 0 || v === me ? me : 65535;
        }
      }
    }
  });
  return (x, z, id) => {
    const ix = Math.floor((x - X0) / C), iz = Math.floor((z - Z0) / C);
    if (ix < 0 || iz < 0 || ix >= W || iz >= H) return false;
    const v = m[iz * W + ix]; return v !== 0 && v !== id + 1;
  };
}

// 湘南の外側線: 区間の切れ目(同じ道路が続くだけの継ぎ目)では切らず、ほかの道路の車道に入る所(交差点・合流)だけ切る
function edgeLines(data, white) {
  const C = 20, grid = new Map(), R = data.roads;
  R.forEach((r, id) => {
    const half = roadWidth(r) / 2, p = r.pts;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      for (let gx = Math.floor((Math.min(ax, bx) - half) / C); gx <= Math.floor((Math.max(ax, bx) + half) / C); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - half) / C); gz <= Math.floor((Math.max(az, bz) + half) / C); gz++) {
          const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([ax, az, bx, bz, half, id]);
        }
    }
  });
  // 継ぎ目: 2本の道路だけが集まる点でつながる相手(同じ道路の続き)
  const at = new Map();
  const ends = new Map();   // 点 → その点を端に持つ道路
  R.forEach((r, id) => r.pts.forEach((q, i) => {
    const k = q.join(','); if (!at.has(k)) at.set(k, new Set()); at.get(k).add(id);
    if (i === 0 || i === r.pts.length - 1) { if (!ends.has(k)) ends.set(k, new Set()); ends.get(k).add(id); }
  }));
  const cont = R.map(() => new Set());
  for (const [k, ids] of at) if (ids.size === 2 && ends.get(k)?.size === 2) { const [a, b] = [...ids]; cont[a].add(b); cont[b].add(a); }   // 2本とも端で、ほかに道路がない
  const onOther = (x, z, id) => {
    for (const [ax, az, bx, bz, half, o] of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      if (o === id || cont[id].has(o)) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < (half - 0.1) ** 2) return true;
    }
    return false;
  };
  R.forEach((r, id) => {
    if (r.bridge) return;
    const half = roadWidth(r) / 2, inset = r.lanes === 1 && !r.oneway ? 0.4 : 0.25, wdt = r.lanes === 1 && !r.oneway ? 0.12 : 0.15;
    for (const sd of [-1, 1]) {
      const e = offset(r.pts, sd * (half - inset)), s = cumLen(e), L = s.at(-1);
      if (L < 3) continue;
      let start = null;
      for (let d = 0; d <= L + 0.01; d += 1) {
        const q = cut(e, s, Math.max(0, d - 0.01), Math.min(L, d + 0.01))[0] || e[0];
        const ok = !onOther(q[0], q[1], id);
        if (ok && start === null) start = d;
        if ((!ok || d + 1 > L + 0.01) && start !== null) {
          const end = ok ? L : d - 1;
          if (end - start >= 2) ribbon(cut(e, s, start, end), wdt, 0.08, white);
          start = null;
        }
      }
    }
  });
}
// 湘南の中央の破線(5m 引いて 5m あける)。角で折れ曲がる破線は長い方だけにし、最後に残る短い切れ端(2m 未満)は 2.7m までのばす
function centerDashes(p, width, y, out) {
  const s = cumLen(p), L = s.at(-1);
  for (let a = 0; a < L - 0.05; a += 10) {
    let q = cut(p, s, a, Math.min(L, a + 5)); if (q.length < 2) continue;
    for (let i = 1; i + 1 < q.length; i++) {
      const ux = q[i][0] - q[i - 1][0], uz = q[i][1] - q[i - 1][1], vx = q[i + 1][0] - q[i][0], vz = q[i + 1][1] - q[i][1];
      if ((ux * vx + uz * vz) / ((Math.hypot(ux, uz) * Math.hypot(vx, vz)) || 1) > 0.94) continue;   // 20 度より急に折れる所
      const h = q.slice(0, i + 1), t = q.slice(i); q = cumLen(h).at(-1) >= cumLen(t).at(-1) ? h : t; i = 0;
    }
    if (a + 5 > L) {
      const l = L - a, [x0, z0] = q.at(-2), [x1, z1] = q.at(-1), d = Math.hypot(x1 - x0, z1 - z0) || 1;
      if (l < 2) q = [...q, [x1 + (x1 - x0) / d * (2.7 - l), z1 + (z1 - z0) / d * (2.7 - l)]];
    }
    ribbon(q, width, y, out);
  }
}
function buildRoads(data, g, surfaceSink = null) {
  const shonanLines = (data.water || []).some((w) => w.sea);   // 湘南: 中央分離帯に接する線は白
  const ENDS = new Map(); for (const r of data.roads) for (const q of r.pts) { const k = q.join(','); ENDS.set(k, (ENDS.get(k) || 0) + 1); }
  const shared = makeCoverage(data);
  const decks = makeCoverage(data, 2.9, (r) => r.bridge);   // 橋の床(車道 + 両側 3m)
  const asphalt = [], white = [], yellow = [], placedCw = [], deck = [], walk = [], curb = [], parapet = { p: [], n: [] }, median = { p: [], n: [] };
  // 交差点の点と、その半径(集まる道の半幅の最大)
  const J = new Map();
  for (const r of data.roads) for (const i of r.junctions) {
    const k = r.pts[i].join(','); J.set(k, Math.max(J.get(k) || 0, roadWidth(r) / 2));
  }
  // 橋の欄干: 線を 1.5m ごとに切り、ほかの道路の車道にかかる所(交差点・三叉の橋など)は作らない
  const parapetLine = (e, rid, far) => {
    for (let i = 0; i + 1 < e.length; i++) {
      const [x0, z0] = e[i], [x1, z1] = e[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) continue;
      const n = Math.max(1, Math.ceil(L / 1.5)), ang = Math.atan2(x1 - x0, z1 - z0);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, cx = x0 + (x1 - x0) * t, cz = z0 + (z1 - z0) * t;
        if (shared(cx, cz, rid) || decks(cx, cz, rid)) continue;   // ほかの道の車道・ほかの橋の床の上
        if (far) { const fx = far[i][0] + (far[i + 1][0] - far[i][0]) * t, fz = far[i][1] + (far[i + 1][1] - far[i][1]) * t; if (shared(fx, fz, rid)) continue; }
        boxInto(parapet, cx, 0.6, cz, 0.55, 1.2, L / n + 0.3, ang);
        boxInto(parapet, cx, 1.27, cz, 0.7, 0.14, L / n + 0.3, ang);   // 笠石
      }
    }
  };
  // TOKYO: ゼブラゾーンの中には車線の線・中央線・外側線を引かない(外枠が車線の境目になる)
  const ZB = (data.zebras || []).map((z) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, y] of z.o) { x0 = Math.min(x0, x); z0 = Math.min(z0, y); x1 = Math.max(x1, x); z1 = Math.max(z1, y); } return { o: z.o, x0: x0 - 0.3, z0: z0 - 0.3, x1: x1 + 0.3, z1: z1 + 0.3 }; });
  const tokyo = data._tokyo;
  const inZebra = (x, z) => (tokyo ? tokyo.zones.at(x, z) : ZB).some((q) => {
    if (!tokyo && (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1)) return false;
    let c = false; const o = q.o;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > z) !== (o[j][1] > z) && x < (o[j][0] - o[i][0]) * (z - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c;
    return c;
  });
  // TOKYO: 交差点の中(道路データの車道交差部 pjunc)には車線の線を引かない。25m の升目で探す
  const PJ = new Map(), PJK = (x, z) => Math.floor(x / 25) * 100003 + Math.floor(z / 25);
  (data.pjunc || []).forEach((o) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, y] of o) { x0 = Math.min(x0, x); z0 = Math.min(z0, y); x1 = Math.max(x1, x); z1 = Math.max(z1, y); }
    const q = { o, x0, z0, x1, z1 };
    for (let gx = Math.floor(x0 / 25); gx <= Math.floor(x1 / 25); gx++) for (let gz = Math.floor(z0 / 25); gz <= Math.floor(z1 / 25); gz++) { const k = gx * 100003 + gz; if (!PJ.has(k)) PJ.set(k, []); PJ.get(k).push(q); }
  });
  const inJunc = (x, z) => (PJ.get(PJK(x, z)) || []).some((q) => {
    if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) return false;
    let c = false; const o = q.o;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > z) !== (o[j][1] > z) && x < (o[j][0] - o[i][0]) * (z - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c;
    return c;
  });
  // TOKYO: 停止線から交差点までは、車線の線を引かない(線が停止線を越えないように)
  const CL = new Map(); for (const [x, z, a, half, len] of data._clear || []) { const q = { x, z, s: Math.sin(a), c: Math.cos(a), half, len }, R = Math.hypot(half, len) + 1; for (let i = Math.floor((x - R) / 30); i <= Math.floor((x + R) / 30); i++) for (let j = Math.floor((z - R) / 30); j <= Math.floor((z + R) / 30); j++) { const k = i * 100003 + j; if (!CL.has(k)) CL.set(k, []); CL.get(k).push(q); } }
  const pastStop = (x, z) => (CL.get(Math.floor(x / 30) * 100003 + Math.floor(z / 30)) || []).some((q) => { const dx = x - q.x, dz = z - q.z, f = dx * q.s + dz * q.c; return f > -.45 && f < q.len && Math.abs(dx * q.c - dz * q.s) < q.half; });
  const noLine = (x, z) => (tokyo?.blocked(x, z) || inJunc(x, z) || inZebra(x, z) || pastStop(x, z));
  const lineZ = (pts, wd, y, out, dash) => {
    if (!ZB.length && !PJ.size) return ribbon(pts, wd, y, out, dash);
    const s = cumLen(pts), L = s.at(-1); let st = null;
    for (let d = 0; d <= L + 0.01; d += 0.5) {
      const q = cut(pts, s, Math.max(0, d - 0.01), Math.min(L, d + 0.01))[0] || pts[0], ok = !noLine(q[0], q[1]);
      if (ok && st === null) st = d;
      if ((!ok || d + 0.5 > L + 0.01) && st !== null) { const e = ok ? L : d - 0.5; if (e - st >= 0.5) ribbon(cut(pts, s, st, e), wd, y, out, dash); st = null; }
    }
  };
  // ゼブラゾーンのかかる道の車線: 1m ごとに、ゼブラが車道のどこを占めるかを見て、残りの幅に車線を並べ直す。
  //  ゼブラの先(進む向き、次の交差点まで 80m 以内)は、ゼブラの幅の所が 1 車線ふえる(右折車線など)。
  //  一方通行: ゼブラのない側に n 車線、先は n+1 車線。両方向: ゼブラの左右に分け、先は中央線をゼブラの端へずらして、その向きの車線を 1 本ふやす
  const zebraLanes = (r, p, s, L, half) => {
    const near = ZB.filter((q) => p.some(([x, z]) => x > q.x0 - half - 2 && x < q.x1 + half + 2 && z > q.z0 - half - 2 && z < q.z1 + half + 2));
    if (!near.length) return null;
    const st = [];
    for (let d = 0.5; d < L; d += 1) {
      const q0 = cut(p, s, Math.max(0, d - 0.5), Math.min(L, d + 0.5)); if (q0.length < 2) { st.push(null); continue; }
      const [ax, az] = q0[0], [bx, bz] = q0.at(-1), l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l, nx = tz, nz = -tx, cx = (ax + bx) / 2, cz = (az + bz) / 2;
      let lo = Infinity, hi = -Infinity;
      for (const q of near) {
        const o = q.o;
        for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
          // 横断の線(cx,cz)+n*u と辺の交わり
          const ex = o[i][0] - o[j][0], ez = o[i][1] - o[j][1], den = nx * ez - nz * ex; if (Math.abs(den) < 1e-9) continue;
          const wx = o[j][0] - cx, wz = o[j][1] - cz, u = (wx * ez - wz * ex) / den, t = (wx * nz - wz * nx) / den;
          if (t < 0 || t > 1 || Math.abs(u) > half + 1) continue;
          lo = Math.min(lo, u); hi = Math.max(hi, u);
        }
      }
      st.push({ d, cx, cz, nx, nz, z: lo < hi && hi - lo > 0.3 ? [Math.max(-half, lo), Math.min(half, hi)] : null });
    }
    const zs = st.filter((q) => q && q.z); if (!zs.length) return null;
    // 交差点の位置(道にそった長さ)
    const jd = [0, L, ...r.junctions.map((i) => s[i])].sort((u, v) => u - v);
    const z0 = zs[0].d, z1 = zs.at(-1).d, zEnd = zs.at(-1).z, zBeg = zs[0].z;
    const nextJ = jd.find((u) => u > z1 + 0.5) ?? L, prevJ = [...jd].reverse().find((u) => u < z0 - 0.5) ?? 0;
    const fwd = nextJ - z1 <= 80, bwd = z0 - prevJ <= 80;
    const n = r.lanes, per = Math.floor(n / 2);
    // 1m ごとの線: [横の位置, 種類(0=破線白 1=実線白 2=黄)]
    const linesAt = (q) => {
      const out = [[half - 0.25, 1], [-(half - 0.25), r.oneway ? (n >= 2 ? 2 : 1) : 1]];
      const spread = (a, b, k, typ) => { for (let i = 1; i < k; i++) out.push([a + (b - a) * i / k, typ]); };
      if (r.oneway) {
        if (q.z) { const [a, b] = q.z; if ((a + b) / 2 < 0) spread(b, half, n, 0); else spread(-half, a, n, 0); out[1][1] = q.z[0] <= -half + 0.5 ? -1 : out[1][1]; }
        else if (fwd && q.d > z1 && q.d < nextJ) spread(-half, half, n + 1, 0);
        else spread(-half, half, n, 0);
      } else {
        if (q.z) { const [a, b] = q.z; spread(b, half, per, 0); spread(-half, a, per, 0); }
        else if (fwd && q.d > z1 && q.d < nextJ) { const c = zEnd[0]; out.push([c, 2]); spread(c, half, per + 1, 0); spread(-half, c, per, 0); }
        else if (bwd && q.d < z0 && q.d > prevJ) { const c = zBeg[1]; out.push([c, 2]); spread(-half, c, per + 1, 0); spread(c, half, per, 0); }
        else { out.push([0, per >= 2 ? 2 : 0]); spread(0, half, per, 0); spread(-half, 0, per, 0); }
      }
      return out.filter(([u, t]) => t >= 0);
    };
    return (a, b) => {
      for (let i = 0; i + 1 < st.length; i++) {
        const q = st[i], q2 = st[i + 1]; if (!q || !q2 || q.d < a || q2.d > b) continue;
        const A = linesAt(q), B = linesAt(q2); if (A.length !== B.length) continue;   // 線の数が変わる所は 1m あける
        A.sort((u, v) => u[0] - v[0]); B.sort((u, v) => u[0] - v[0]);
        for (let k = 0; k < A.length; k++) {
          const [u0, t] = A[k], u1 = B[k][0];
          if (t === 0 && Math.floor(q.d / 5) % 2) continue;   // 破線(5m 引いて 5m あける)
          const P0 = [q.cx + q.nx * u0, q.cz + q.nz * u0], P1 = [q2.cx + q2.nx * u1, q2.cz + q2.nz * u1];
          if (noLine((P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2)) continue;
          ribbon([P0, P1], t === 0 ? 0.12 : 0.15, 0.08, t === 2 ? yellow : white);
        }
      }
    };
  };
  if (data.carriage) carriageFaces(data, asphalt);
  data.roads.forEach((r, rid) => {
    const w = roadWidth(r), half = w / 2, p = r.pts;
    if (r.bridge && r.pair) {
      // 上下線が並んだ橋: 外側の欄干から真ん中までを1枚の床に。真ん中にグレーの壁
      const s = r.pair.side, outer = half + 3.2, inner = r.pair.gap / 2 + 0.3;
      ribbon(offset(p, s * (inner - outer) / 2), inner + outer, 0.05, data.pillars ? asphalt : deck);
      ribbon(offset(p, s * (inner - outer) / 2), inner + outer - 0.6, 0.055, asphalt);
      const e = offset(p, -s * outer);
      if (!r.flat) parapetLine(e, rid, null);
      if (r.pair.wall && !r.flat) {
        const mline = offset(p, s * r.pair.gap / 2);
        for (let i = 0; i + 1 < mline.length; i++) {
          const [x0, z0] = mline[i], [x1, z1] = mline[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) continue;
          boxInto(median, (x0 + x1) / 2, 0.5, (z0 + z1) / 2, 0.6, 1.0, L + 0.3, Math.atan2(x1 - x0, z1 - z0));
        }
      }
    } else if (r.bridge) {
      ribbon(p, w + 6, 0.05, data.pillars ? asphalt : deck);   // 橋の床(上下線のすき間と歩道)。TOKYO は端まで車道の色
      if (!r.flat) for (const sd of [-1, 1]) {      // 両側に石の欄干(厚めの低い壁)
        const e = offset(p, sd * (half + 3.2));
        const far = offset(p, sd * (half + 6));   // 欄干の外側: ここが別の車道(上下線が並んだ橋)なら欄干は作らない
        parapetLine(e, rid, far);
      }
    }
    else {
      const sw = data.sidewalk ?? 4.5;
      // 湘南: 上下線が分かれた道路は、中央分離帯の側に歩道を作らない(外側だけ)
      let inner = 0;
      if (shonanLines && r.oneway) for (const sd of [1, -1]) {
        let hit = 0, n = 0;
        const s = cumLen(p), L = s.at(-1);
        for (let k = 1; k < 10; k++) {
          const q = cut(p, s, Math.max(0, L * k / 10 - 0.5), Math.min(L, L * k / 10 + 0.5)); if (q.length < 2) continue;
          const [ax, az] = q[0], [bx, bz] = q.at(-1), l = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / l * sd, nz = -(bx - ax) / l * sd;
          n++; for (let dd = half + 1; dd < half + 26; dd += 1) if (shared(ax + nx * dd, az + nz * dd, rid)) { hit++; break; }
        }
        if (n && hit >= n * 0.6) inner = sd;
      }
      if (data.carriage) {   // TOKYO(整えた道): 歩道は pwalk、その外は敷地の面
      } else if (r.sw) {   // TOKYO: 左右ごとの歩道の幅(tools/tokyo_dsm/sidewalks.py。0 = 歩道なし)
        for (const [k, sd] of [[0, 1], [1, -1]]) {
          const ws = r.sw[k]; if (!(ws > 0)) continue;
          const q = offset(p, sd * (half + ws / 2));
          ribbon(q, ws, 0.012, walk);
          for (let i = 1; i + 1 < q.length; i++) disc(q[i][0], q[i][1], ws / 2, 0.012, walk);   // 折れ目のすき間
        }
      } else if (data.sidewalksByRoad) {
        // TOKYO: 歩道の幅が決まっていない道(細い道)は歩道なし
      } else if (inner) {
        const q = offset(p, -inner * sw / 2);
        ribbon(q, w + sw, 0.012, walk);
        for (let i = 1; i + 1 < q.length; i++) joint(q, i, half + sw / 2, 0.012, walk);
        for (const e of [q[0], q.at(-1)]) disc(e[0], e[1], half + sw / 2, 0.012, walk);
      } else {
        ribbon(p, w + sw * 2, 0.012, walk);                                    // 歩道(アスファルト色)
        for (let i = 1; i + 1 < p.length; i++) joint(p, i, half + sw, 0.012, walk);
        if (shonanLines) for (const q of [p[0], p.at(-1)]) disc(q[0], q[1], half + sw, 0.012, walk);   // 端・交差点でも歩道を途切れさせない
      }
    }
    if (!data.carriage || r.bridge) {   // TOKYO: 車道は 1 枚につないだ形(carriage)を敷く
    ribbon(p, w, r.bridge ? 0.06 : 0.04, asphalt);
    for (let i = 1; i + 1 < p.length; i++) joint(p, i, half, r.bridge ? 0.06 : 0.04, asphalt);
    }   // 折れ目のすき間を埋める
    if (shonanLines && !r.bridge) for (const q of [p[0], p.at(-1)]) if ((ENDS.get(q.join(',')) || 0) === 2) disc(q[0], q[1], half, 0.04, asphalt);   // 2本の継ぎ目(カーブ)も車道を途切れさせない
    // 線を引く区間: 交差点の点のまわり(半径 + 1.5m)を除く
    const s = cumLen(p), L = s.at(-1), holes = [];
    for (const i of r.junctions) { const R = (J.get(p[i].join(',')) || half) + 1.5; holes.push([s[i] - R, s[i] + R]); }
    for (const [a, b] of r.quiet || []) holes.push([a, b]);   // TOKYO: 横断歩道から交差点の中まで
    // ほかの道路と重なる区間(と短い道路)は線を引かない
    if (L < 20 || /_link$/.test(r.kind)) holes.push([-1, L + 1]);
    else {
      let st = null;
      for (let d = 0; d <= L; d += 2) {
        const q = cut(p, s, Math.max(0, d - 0.01), Math.min(L, d + 0.01))[0] || p[0];
        const sh = shared(q[0], q[1], rid);
        if (sh && st === null) st = d - 3;
        if (!sh && st !== null) { holes.push([st, d + 3]); st = null; }
      }
      if (st !== null) holes.push([st, L + 1]);
    }
    holes.sort((a, b) => a[0] - b[0]);
    const spans = []; let x = 0;
    for (const [a, b] of holes) { if (a > x) spans.push([x, a]); x = Math.max(x, b); }
    if (L > x) spans.push([x, L]);
    const zl = !tokyo && !r.bridge && r.lanes >= 2 && !shonanLines ? zebraLanes(r, p, s, L, half) : null;   // TOKYO: ゼブラゾーンのかかる道は車線を引き直す
    for (const [a, b] of spans) {
      if (b - a < 3) continue;
      const body = cut(p, s, a, b);
      if (body.length < 2) continue;
      if (!r.bridge && !data.pwalk) for (const [k, sd] of [[1, -1], [0, 1]]) if (!r.sw || r.sw[k] > 0) ribbon(offset(body, sd * (half + 0.15)), 0.3, 0.03, curb);   // 縁石(歩道のある側だけ)
      if (data.lines && r.bridge) continue;   // 線は lines.py がまとめて引く
      if (tokyo && !r.bridge) {
        tokyo.drawTokyoSpan(tokyo, Object.assign(r, { from: a }), body, half,
          (a, b, type) => data.lines || ribbon([a, b], type ? 0.15 : 0.12, 0.08, type === 2 ? yellow : white),
          (a, b, c, d) => {
            for (const [x, z] of [a, b, c, c, b, d]) asphalt.push(x, 0.04, z);
          }, noLine);
        continue;
      }
      if (zl) { zl(a, b); continue; }
      if (r.oneway) {
        for (let k = 1; k < r.lanes; k++) lineZ(offset(body, half - k * laneWidth(r)), 0.12, 0.08, white, [5, 5]);
        if (!shonanLines) {
          lineZ(offset(body, half - 0.25), 0.15, 0.08, white);              // 左の外側線
          lineZ(offset(body, -(half - 0.25)), 0.15, 0.08, r.lanes >= 2 ? yellow : white);   // 右(中央分離側)
        }
      } else if (r.lanes >= 2) {
        const per = Math.floor(r.lanes / 2);
        if (data.outlineEdges && per < 2) centerDashes(body, 0.15, 0.08, white);
        else lineZ(body, 0.15, 0.08, per >= 2 ? yellow : white, per >= 2 ? null : [5, 5]);
        for (let k = 1; k < per; k++) for (const sd of [-1, 1]) lineZ(offset(body, sd * k * laneWidth(r)), 0.12, 0.08, white, [5, 5]);
        if (!shonanLines) for (const sd of [-1, 1]) lineZ(offset(body, sd * (half - 0.25)), 0.15, 0.08, white);
      } else {
        if (!shonanLines) for (const sd of [-1, 1]) lineZ(offset(body, sd * (half - 0.4)), 0.12, 0.08, white);   // 路側帯
      }
    }
  });
  if (shonanLines && !data.outlineEdges) edgeLines(data, white);   // outlineEdges: 外側線は build_surfaces.py が車道の輪郭に沿って引く
  for (const [type, q] of data.lines || []) { const p = []; for (let i = 0; i < q.length; i += 2) p.push([q[i], q[i + 1]]); ribbon(p, type ? .15 : .13, .08, type === 2 ? yellow : white); }   // TOKYO: tools/tokyo_tidy/lines.py
  if (tokyo) {
    // Keep one continuous asphalt bed across OSM seams. The paint is spaced
    // once over the entire crossing, independent of the 2 m coverage grid.
    for (const { cx, cz, ang, W, D, nx, nz } of data._crosswalks) {
      rect(cx, cz, ang, D + 0.25, W + 0.16, 0.043, asphalt);
      const n = Math.max(2, Math.round((W - 0.45) / 0.9) + 1);
      for (let i = 0; i < n; i++) {
        const u = (W - 0.45) * (i / (n - 1) - 0.5);
        rect(cx + nx * u, cz + nz * u, ang, D, 0.45, 0.085, white);
      }
    }
  } else if (data.crosswalks) {   // TOKYO: 点群の反射の強さで見つけた横断歩道(tools/tokyo_dsm/crosswalks.py)。[cx, cz, 道の向き, 横の長さ, 白線の長さ]
    data._crosswalks = data.crosswalks.map(([cx, cz, ang, W, D, all]) => {
      const tx = Math.sin(ang), tz = Math.cos(ang), nx = tz, nz = -tx;
      const n = Math.max(2, Math.round((W - 0.45) / 0.9) + 1), pitch = (W - 0.45) / (n - 1);
      for (let k = 0; k < n; k++) {   // 白線はゲームの車道の上だけ(OSM の道の線は実物から数 m ずれていることがある)
        const o = -W / 2 + 0.225 + pitch * k, x = cx + nx * o, z = cz + nz * o;
        if (all || shared(x, z, -1)) rect(x, z, ang, D, 0.45, 0.085, white);   // all = 上下線をまとめたもの(平らな分離帯の上にも)
      }
      return { cx, cz, ang, tx, tz, nx, nz, W };
    });
  } else placeCrosswalks(data, shared, J, white);
  for (const [cx, cz, ang, len] of data.stoplines || []) rect(cx, cz, ang, 0.45, len, 0.085, white);   // TOKYO: 停止線(tools/tokyo_dsm/road_marks25.py)
  for (const [cx, cz, ang] of data.diamonds || []) {   // TOKYO: 横断歩道の手前のひし形(点群で見つけた所)
    const tx = Math.sin(ang), tz = Math.cos(ang), nx = tz, nz = -tx;
    const v = [[cx + tx * 2.5, cz + tz * 2.5], [cx + nx * 0.75, cz + nz * 0.75], [cx - tx * 2.5, cz - tz * 2.5], [cx - nx * 0.75, cz - nz * 0.75]];
    ribbon([...v, v[0]], 0.2, 0.085, white);
  }
  for (const zb of data.zebras || []) {   // TOKYO: ゼブラゾーン(導流帯)。点群で見つけた形・縞の向き・間隔(tools/tokyo_dsm/zebras25.py)
    const o = zb.o, n = o.length; if (n < 3) continue;
    if (tokyo) {
      // Fill small gaps where the two OSM carriageways do not quite meet.
      const faces = THREE.ShapeUtils.triangulateShape(o.map(([x,z]) => new THREE.Vector2(x,z)), []);
      for (const face of faces) for (const i of face) asphalt.push(o[i][0], 0.042, o[i][1]);
    }
    ribbon([...o, o[0]], 0.15, 0.085, white);                                   // 外枠
    const tx = Math.cos(zb.a), tz = Math.sin(zb.a), nx = -tz, nz = tx;
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of o) { const d = x * nx + z * nz; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    for (let d = lo + zb.s / 2; d < hi; d += zb.s) {
      const ts = [];   // 縞の線と外枠の交わり
      for (let i = 0; i < n; i++) {
        const [ax, az] = o[i], [bx, bz] = o[(i + 1) % n], da = ax * nx + az * nz - d, db = bx * nx + bz * nz - d;
        if ((da < 0) === (db < 0)) continue;
        const t = da / (da - db), px = ax + (bx - ax) * t, pz = az + (bz - az) * t; ts.push(px * tx + pz * tz);
      }
      ts.sort((p, q) => p - q);
      for (let k = 0; k + 1 < ts.length; k += 2) {
        const u0 = ts[k] + 0.2, u1 = ts[k + 1] - 0.2; if (u1 - u0 < 0.3) continue;
        ribbon([[nx * d + tx * u0, nz * d + tz * u0], [nx * d + tx * u1, nz * d + tz * u1]], 0.45, 0.085, white);
      }
    }
  }
  const surface = (p, color, kind) => surfaceSink ? surfaceSink(p, color, kind) : g.add(flatMesh(p, color));
  // TOKYO: 段差のある歩道(pwalk)があるときは、道路にそった帯は歩道ではなく、ビルの敷地の色(歩道と分ける)
  surface(walk, data.pwalk ? PWALK_LOT : data.sidewalkColor ? new THREE.Color(data.sidewalkColor).getHex() : SIDEWALK_COLOR, 'sidewalk'); surface(curb, data.curbColor ? new THREE.Color(data.curbColor).getHex() : 0x9d9e9b, 'curb');
  if (parapet.p.length) g.add(solidMesh(parapet, new THREE.MeshLambertMaterial({ color: 0xb3ada1 })));
  if (median.p.length) g.add(solidMesh(median, new THREE.MeshLambertMaterial({ color: 0x8e9196 })));   // 橋の真ん中の壁(グレー)
  surface(deck, SIDEWALK_COLOR, 'deck'); surface(asphalt, ASPHALT, 'road');
  surface(white, 0xe9e9e6, 'white'); surface(yellow, 0xd9b23a, 'yellow');
}

// ---- 横断歩道: 地図の線からではなく、決まりで置き直す ----
//  候補: (1) 交差点の手前(交差点の半径 + 4m)、(2) 交差点のない長い直線(200m 以上)の真ん中。
//  置く条件: 道路を真横に切った線で、車道の端から端まで(中央分離帯をはさむ上下線もまとめて)一直線に渡り切れること。
//   - 両端の先が歩道(車道でない)
//   - 横断歩道の幅(前後 ±3m)の所が全部まっすぐな車道(交差点の角・合流にかからない)
//   - 同じ道の近く(40m 以内)に、もう横断歩道がない
function placeCrosswalks(data, shared, J, white) {
  const road = (x, z) => shared(x, z, -1);
  const placed = [], cws = [];
  const cands = [];
  const brEnds = []; for (const r of data.roads) if ((r.bridge || r.longBridge) && r.pts.length > 1) brEnds.push(r.pts[0], r.pts.at(-1));
  data.roads.forEach((r) => {
    if (r.bridge || r.longBridge || r.noCrosswalk || !(r.oneway ? r.lanes >= 2 : r.lanes >= 4) || /_link$/.test(r.kind)) return;   // 橋の上には置かない
    const p = r.pts, s = cumLen(p), L = s.at(-1); if (L < 30) return;
    const js = r.junctions.map((i) => s[i]).sort((a, b) => a - b);
    for (const i of r.junctions) {
      const R = (J.get(p[i].join(',')) || roadWidth(r) / 2) + 4;
      for (const sd of [-1, 1]) cands.push({ p, s, tries: [0, 4, 8, 12, 16, 20].map((k) => s[i] + sd * (R + k)).filter((sc) => sc > 3 && sc < L - 3), pri: 0 });
    }
    // 長い直線の真ん中
    const stops = [0, ...js, L];
    for (let k = 0; k + 1 < stops.length; k++) if (stops[k + 1] - stops[k] > 200) cands.push({ p, s, tries: [(stops[k] + stops[k + 1]) / 2], pri: 1 });
  });
  cands.sort((a, b) => a.pri - b.pri);
  for (const c of cands) for (const sc of c.tries) {   // 交差点から少しずつ離して、最初に置けた所に置く
    const seg = cut(c.p, c.s, sc - 1, sc + 1); if (seg.length < 2) continue;
    const [ax0, az0] = seg[0], [bx, bz] = seg.at(-1), dl = Math.hypot(bx - ax0, bz - az0) || 1, tx = (bx - ax0) / dl, tz = (bz - az0) / dl;
    const ax = (ax0 + bx) / 2, az = (az0 + bz) / 2, nx = tz, nz = -tx;
    const at = (o, d) => road(ax + nx * o + tx * d, az + nz * o + tz * d);
    const edge = (sd) => { let last = 0, d = 0; while (d < 45) { d += 0.5; if (at(d * sd, 0)) last = d; else if (d - last > 8) break; } return last; };
    const e1 = edge(1), e2 = edge(-1), W = e1 + e2;
    if (W < 6 || W > 45) continue;
    // 両端の先は歩道
    let ok = true;
    for (const d of [-3, 0, 3]) if (at(e1 + 2.5, d) || at(-e2 - 2.5, d)) ok = false;
    if (!ok) continue;
    // 車道の所は前後 ±3m もまっすぐ車道
    const stripes = []; let bad = 0;
    for (let o = -e2 + 0.5; o <= e1 - 0.3; o += 0.9) {
      if (!at(o, 0)) continue;
      if (!at(o, 3) || !at(o, -3)) bad++;
      stripes.push(o);
    }
    if (stripes.length < 4 || bad > stripes.length * 0.12) continue;
    const mo = (e1 - e2) / 2, cx = ax + nx * mo, cz = az + nz * mo, ang = Math.atan2(tx, tz);
    if (placed.some((q) => Math.abs(Math.sin(q[2] - ang)) < 0.35 && Math.abs((q[0] - cx) * tx + (q[1] - cz) * tz) < 40 && Math.abs((q[0] - cx) * nx + (q[1] - cz) * nz) < W / 2 + 10)) continue;
    if (brEnds.some(([x, z]) => Math.hypot(x - cx, z - cz) < 35)) continue;   // 橋のたもとには置かない
    if ((data.noCrosswalks || []).some(([x, z]) => Math.hypot(x - cx, z - cz) < 25)) continue;   // 指示で横断歩道を置かない所
    placed.push([cx, cz, ang]);
    // 横断歩道の外側(縁の 2.5m 先から 20m まで)が別の車道か(=中央分離帯の側か)
    const median = [1, -1].map((sd) => { const e0 = sd > 0 ? e1 : -e2; for (let d = 2.5; d < 40; d += 1) if (at(e0 + sd * d, 0)) return true; return false; });
    // 白線は車道の端から端まで等間隔に並べる(端に白線 1 本ぶんのすき間を残さない)
    // (中央分離帯などの車道でない所は空ける。車道の一続きごとに、その端から端まで)
    const even = [], runs = []; let r0 = null;
    for (let o = -e2 - 0.6; o <= e1 + 0.6; o += 0.1) { const on = at(o, 0); if (on && r0 === null) r0 = o; if (!on && r0 !== null) { runs.push([r0, o - 0.1]); r0 = null; } }
    if (r0 !== null) runs.push([r0, e1 + 0.6]);
    for (const [a, b] of runs) {
      if (b - a < 1.5) continue;
      const n = Math.max(2, Math.round((b - a - 0.5) / 0.9) + 1), pitch = (b - a - 0.5) / (n - 1);
      for (let k = 0; k < n; k++) even.push(a + 0.25 + pitch * k);
    }
    const gone = (data.noZebras || []).some((o) => {   // 横断歩道の中心が指示の形から 2.5m 以内
      let inn = false, best = 1e9;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
        const [ax, az] = o[j], [bx, bz] = o[i];
        if ((az > cz) !== (bz > cz) && cx < (bx - ax) * (cz - az) / (bz - az) + ax) inn = !inn;
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(ax + dx * t - cx, az + dz * t - cz));
      }
      return inn || best <= 2.5;
    });   // 指示で消す横断歩道(信号・停止線の扱いはそのまま、白線だけ描かない)
    cws.push({ cx, cz, ang, tx, tz, nx, nz, W, median, sh: 0, draw: (sh) => { if (gone) return; for (const o of even) rect(ax + nx * o + tx * sh, az + nz * o + tz * sh, ang, 4, 0.45, 0.085, white); } });
    break;
  }
  // 歩道から反対側の歩道までつながる横断歩道だけ残す: 中央分離帯の側には、向こうの車道にも横断歩道が並んでいること
  let keep = cws.slice(), changed = true;
  const partner = (c, sd) => keep.some((q) => q !== c && Math.abs(Math.sin(q.ang - c.ang)) < 0.3
    && Math.abs((q.cx - c.cx) * c.tx + (q.cz - c.cz) * c.tz) < 6 && ((q.cx - c.cx) * c.nx + (q.cz - c.cz) * c.nz) * sd > 0
    && Math.abs((q.cx - c.cx) * c.nx + (q.cz - c.cz) * c.nz) < c.W / 2 + q.W / 2 + 40);
  while (changed) {
    changed = false;
    const next = keep.filter((c) => [1, -1].every((sd, k) => !c.median[k] || partner(c, sd)));
    if (next.length !== keep.length) { keep = next; changed = true; }
  }
  // 中央分離帯をはさむ2本は、同じ線の上にそろえる(向こう側の横断歩道へまっすぐつながるように)
  for (const c of keep) {
    const ps = keep.filter((q) => q !== c && Math.abs(Math.sin(q.ang - c.ang)) < 0.3 && Math.abs((q.cx - c.cx) * c.tx + (q.cz - c.cz) * c.tz) < 6
      && Math.abs((q.cx - c.cx) * c.nx + (q.cz - c.cz) * c.nz) < c.W / 2 + q.W / 2 + 40);
    if (!ps.length) continue;
    const avg = ps.reduce((a, q) => a + (q.cx - c.cx) * c.tx + (q.cz - c.cz) * c.tz, 0) / (ps.length + 1);
    c.sh = avg;
  }
  for (const c of keep) { c.draw(c.sh); c.cx += c.tx * c.sh; c.cz += c.tz * c.sh; }
  data._crosswalks = keep.map(({ cx, cz, ang, tx, tz, nx, nz, W }) => ({ cx, cz, ang, tx, tz, nx, nz, W }));
  if (data.outlineEdges) crosswalkStops(data, J, white);
}

// 湘南: 横断歩道の手前の停止線。横断歩道の縁から 2m 手前、交差点の向こう側の横断歩道なら交差点に入る手前。左側通行
function crosswalkStops(data, J, white) {
  data._coastStops = [];
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), W = roadWidth, out = [], cws = data._crosswalks;
  const arms = new Map();   // その点から出る道の数。3 本以上だけを交差点とみなす(消した脇道の跡は数えない)
  for (const r of data.roads) r.pts.forEach((q, i) => { const k = q.join(','); arms.set(k, (arms.get(k) || 0) + (i && i < r.pts.length - 1 ? 2 : 1)); });
  const before = (r, rev) => {   // 進む向きの線。手前の道路(まっすぐつながる同じ名前の道)を 60m 以上つなげる
    let p = rev ? r.pts.slice().reverse() : r.pts.slice(), len = 0;
    for (let n = 0; n < 6 && len < 60; n++) {
      const [a, b] = p, dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1; let best = null;
      for (const o of data.roads) {
        if (o === r || W(o) < 6) continue;
        for (const e of [0, 1]) {
          if (o.oneway && e === 0) continue;                                  // 一方通行は終わりの端だけがこちらへ来る
          const q = e ? o.pts : o.pts.slice().reverse(); if (near(q.at(-1), a) > 0.02) continue;
          const [u, v] = [q.at(-2), q.at(-1)], l = near(u, v) || 1, c = ((v[0] - u[0]) * dx + (v[1] - u[1]) * dz) / l / d + (o.name === r.name ? 0.1 : 0);
          if (c > 0.85 && (!best || c > best.c)) best = { c, q };
        }
      }
      if (!best) break;
      len += cumLen(best.q).at(-1); p = [...best.q, ...p.slice(1)];
    }
    return p;
  };
  for (const c of cws) for (const r of data.roads) {
    if (r.bridge || r.longBridge || !(r.oneway ? r.lanes >= 2 : r.lanes >= 4)) continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {   // 横断歩道の線と道路の中心線の交点
      const [a, b] = [r.pts[i], r.pts[i + 1]], f = (q) => (q[0] - c.cx) * c.tx + (q[1] - c.cz) * c.tz, fa = f(a), fb = f(b);
      if ((fa > 0) === (fb > 0)) continue;
      const t = fa / (fa - fb), x = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (Math.abs((x[0] - c.cx) * c.nx + (x[1] - c.cz) * c.nz) > c.W / 2) continue;
      for (const rev of r.oneway ? [false] : [false, true]) {
        const p = before(r, rev), s = cumLen(p); let k = 0, best = 1e9, sc = 0;
        for (; k + 1 < p.length; k++) { const d = near(p[k], x) + near(p[k + 1], x) - near(p[k], p[k + 1]); if (d < best) { best = d; sc = s[k] + near(p[k], x); } }
        let at = sc - 4;
        for (let n = 0; n < 3; n++) for (let j = 0; j < p.length; j++) {     // 交差点の中になるなら、その手前へ
          const k1 = p[j].join(','), R = arms.get(k1) > 2 && J.get(k1); if (R && s[j] < sc && at > s[j] - R - 1.2 && at < s[j] + R + 4) at = s[j] - R - 1.5;
        }
        if (at < 1 || sc - at > 45) continue;
        const seg = cut(p, s, at - 0.5, at + 0.5); if (seg.length < 2) continue;
        const [u, v] = [seg[0], seg.at(-1)], l = near(u, v) || 1, tx = (v[0] - u[0]) / l, tz = (v[1] - u[1]) / l, m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
        // 手前にもう1本横断歩道があれば、その停止線にまかせる
        if (cws.some((q) => q !== c && Math.abs((q.cx - m[0]) * tx + (q.cz - m[1]) * tz) < 7 && Math.abs((q.cx - m[0]) * tz - (q.cz - m[1]) * tx) < q.W / 2)) continue;
        const h = W(r) / 2, o0 = r.oneway ? -h + 0.3 : 0.1, o1 = h - 0.3, o = (o0 + o1) / 2, X = m[0] + tz * o, Z = m[1] - tx * o;
        if (out.some((q) => near(q, [X, Z]) < 6)) continue;
        data._coastStops.push([X,Z,tx,tz,(o1-o0)/2]); out.push([X, Z]); rect(X, Z, Math.atan2(tx, tz), 0.45, o1 - o0, 0.085, white);
      }
    }
  }
  data._stops = out;
}

// ---- 橋のアーチ(飾り。道路の両わきに弓なりの桁と吊り材) ----
function buildArches(data, g) {
  const out = { p: [], n: [] };
  const beam = (x0, y0, z0, x1, y1, z1, r) => {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz); if (len < 0.05) return;
    const geo = new THREE.BoxGeometry(r, len, r).toNonIndexed(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    m.compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m); out.p.push(...geo.getAttribute('position').array); out.n.push(...geo.getAttribute('normal').array); geo.dispose();
  };
  let color = 0x8fb7d8;
  for (const A of data.arches || []) {
    color = new THREE.Color(A.color).getHex();
    const [ax, az] = A.a, [bx, bz] = A.b, L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = tz, nz = -tx;
    const N = 24, base = 1.2;
    for (const sd of [-1, 1]) {
      const P = (u) => { const y = base + A.h * 4 * u * (1 - u); return [ax + tx * L * u + nx * sd * A.w, y, az + tz * L * u + nz * sd * A.w]; };
      for (let i = 0; i < N; i++) { const p0 = P(i / N), p1 = P((i + 1) / N); beam(...p0, ...p1, 1.4); }
      // 下の桁(道路の高さ)
      beam(ax + nx * sd * A.w, base, az + nz * sd * A.w, bx + nx * sd * A.w, base, bz + nz * sd * A.w, 1.0);
      for (let i = 2; i < N - 1; i += 2) { const p = P(i / N); beam(p[0], base, p[2], p[0], p[1], p[2], 0.35); }   // 吊り材
    }
  }
  if (out.p.length) { const m = solidMesh(out, new THREE.MeshLambertMaterial({ color })); m.name = 'bridge-arches'; g.add(m); }
}

function buildElevated(data, g) {
  // 首都高(OSM の線から作る板)。点ごとの高さ hs で坂にする(上り下り口は地面まで下りる)
  const deck = { p: [], n: [] }, EH = data.elevH ?? 9.5;
  const quad = (a, b, c, d, nx, ny, nz) => { deck.p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let q = 0; q < 6; q++) deck.n.push(nx, ny, nz); };
  for (const e of data.elevated) {
    const w = e.lanes * LANE + 1.5, p = e.pts, hs = e.hs || p.map(() => EH);
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.2) continue;
      const h0 = hs[i], h1 = hs[i + 1]; if (h0 < 0.3 && h1 < 0.3) continue;   // 地面と同じ高さの所は描かない
      const tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = -tz, nz = tx, ex = tx * 0.3, ez = tz * 0.3;
      const P = (x, z, y, sd, k) => [x + nx * sd * w / 2 + (k ? ex : -ex), y, z + nz * sd * w / 2 + (k ? ez : -ez)];
      const T0 = h0 + 0.7, T1 = h1 + 0.7, B0 = Math.max(0, h0 - 0.7), B1 = Math.max(0, h1 - 0.7);
      quad(P(x0, z0, T0, -1, 0), P(x1, z1, T1, -1, 1), P(x1, z1, T1, 1, 1), P(x0, z0, T0, 1, 0), 0, 1, 0);        // 路面
      quad(P(x0, z0, B0, 1, 0), P(x1, z1, B1, 1, 1), P(x1, z1, B1, -1, 1), P(x0, z0, B0, -1, 0), 0, -1, 0);      // 裏
      for (const sd of [-1, 1]) {
        quad(P(x0, z0, B0, sd, 0), P(x1, z1, B1, sd, 1), P(x1, z1, T1 + 1.1, sd, 1), P(x0, z0, T0 + 1.1, sd, 0), nx * sd, 0, nz * sd);   // 側面と壁高欄
      }
    }
  }
  const m = solidMesh(deck, new THREE.MeshLambertMaterial({ color: CONCRETE, side: THREE.DoubleSide })); m.name = 'shutoko'; g.add(m);
}

// TOKYO: 首都高(OpenStreetMap の線の上で、東京都の点群データ(DSM)から実測した高さ・幅。tools/tokyo_dsm/make_highways.py)
// 路面・白線・壁高欄(1.1m)・桁・橋脚・掘割(地面の穴)・トンネルの口。出入り口は地面まで下りる。
// hw.wl / hw.wr = 点ごとの左右の幅、hw.wm = 壁を開けるふち(1 = 左, 2 = 右。合流・分岐で別の帯の路面とつながる所)
// Inspect every 1 m road cell touched by the pier including a clearance margin.
// The circumscribed circle also covers oblique piers on bends.
function pierFits(x, z, width, depth, forbidden) {
  const radius = Math.hypot(width, depth) / 2 + 0.45;
  for (let ix = Math.floor(x-radius); ix <= x+radius; ix++) {
    for (let iz = Math.floor(z-radius); iz <= z+radius; iz++) {
      const dx = Math.max(0, Math.abs(ix+0.5-x)-0.5);
      const dz = Math.max(0, Math.abs(iz+0.5-z)-0.5);
      if (dx*dx+dz*dz <= radius*radius && forbidden(ix+0.5, iz+0.5)) return false;
    }
  }
  return true;
}

// 高架の桁: 薄い緑の鋼板。縦の継ぎ目と、下の方の汚れ
function girderSkin() {
  const m = new THREE.MeshLambertMaterial({ color: 0xa6c1b8, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 gAt, gN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngAt = position; gN = normal;');
    sh.fragmentShader = 'varying vec3 gAt, gN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float u = dot(gAt.xz, normalize(vec2(gN.z, -gN.x) + 1e-5)) / 2.6, w = fwidth(u), e = abs(fract(u) - .5); diffuseColor.rgb *= 1. - .30 * smoothstep(.5 - .02 - w, .5 - w * .4, e) * (1. - smoothstep(.08, .3, w)); diffuseColor.rgb *= .96 + .06 * sin(floor(u) * 12.9); }`);
  };
  m.customProgramCacheKey = () => 'tokyo-girder'; return m;
}
// 穴の形(とがった所のない多角形)から、橋の床(data.decks)の所を切り抜いた残り
function holeAround(quad, decks) {
  let parts = [quad];
  for (const { o } of decks || []) {
    let area = 0; o.forEach(([x, z], i) => { const [X, Z] = o[(i + 1) % o.length]; area += x * Z - X * z; }); const w = Math.sign(area), next = [];
    for (let P of parts) {
      const out = [];
      for (let i = 0; i < o.length && P.length > 2; i++) {   // ふちの線ごとに、外側を残し、内側は次の線へ
        const [ax, az] = o[i], [bx, bz] = o[(i + 1) % o.length], D = (p) => w * ((bx - ax) * (p[2] - az) - (bz - az) * (p[0] - ax)), IN = [], OUT = [];
        P.forEach((p, k) => { const q = P[(k + 1) % P.length], d = D(p), e = D(q); (d >= 0 ? IN : OUT).push(p); if (d >= 0 !== e >= 0) { const t = d / (d - e), c = p.map((v, j) => v + (q[j] - v) * t); IN.push(c); OUT.push(c); } });
        if (OUT.length > 2) out.push(OUT); P = IN;
      }
      next.push(...out);
    }
    parts = next;
  }
  return parts;
}
function buildHighways(data, g, onRoad) {
  const piers = { p: [], n: [] };
  const U0 = { p: [], n: [] };   // 高架の裏(下から見る面)。夜に明るく浮かないよう暗い色で
  const S0 = { p: [], n: [] }, R0 = { p: [], n: [] }, W0 = { p: [], n: [] }, G0 = { p: [], n: [] };   // G0: 桁の横の面(TOKYO は薄い緑)
  // 掘割(地面より下): 別の入れ物にして先に描き、そのあと地面の高さに見えない板(奥行きだけ)を置く = 地面に穴(川と同じやり方)
  const TS = { p: [], n: [] }, TR = { p: [], n: [] }, TW = { p: [], n: [] }, TD = { p: [], n: [] }, TD2 = { p: [], n: [] }, MASK = [];   // TD2: 地面より上の口の中
  const ends = new Map(), EK = (q) => Math.round(q[0] * 2) + ',' + Math.round(q[2] * 2);
  for (const hw of data.highways) for (const q of [hw.p[0], hw.p[hw.p.length - 1]]) ends.set(EK(q), (ends.get(EK(q)) || 0) + 1);
  const tri = (o, a, b, c) => { o.p.push(...a, ...b, ...c); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; for (let q = 0; q < 3; q++) o.n.push(nx, ny, nz); };
  const quad = (o, a, b, c, d) => { tri(o, a, b, c); tri(o, a, c, d); };
  const GIRDER = 1.8, WALL = 1.1, WT = 0.35;
  // 高架の足元の地図(2m 升目ごとに、そこを通る一番低い路面の高さ)。橋脚が下の高架や連絡路に立たないように
  const lowAt = new Map(), K = (x, z) => Math.floor(x / 2) * 100003 + Math.floor(z / 2);
  for (const hw of data.highways) {
    const r = (hw.ln * LANE + 2.0) / 2 + 1;
    for (let i = 0; i + 1 < hw.p.length; i++) {
      const [x0, y0, z0] = hw.p[i], [x1, y1, z1] = hw.p[i + 1], L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(L / 1.5));
      for (let k = 0; k <= m; k++) {
        const x = x0 + (x1 - x0) * k / m, z = z0 + (z1 - z0) * k / m, y = y0 + (y1 - y0) * k / m;
        for (let dx = -r; dx <= r; dx += 1.5) for (let dz = -r; dz <= r; dz += 1.5) {
          if (dx * dx + dz * dz > r * r) continue; const q = K(x + dx, z + dz), v = lowAt.get(q); if (v === undefined || y < v) lowAt.set(q, y);
        }
      }
    }
  }
  // TOKYO: 2 本の帯がまっすぐつながる所は、横向きと幅をそろえる(桁に縦のすき間ができないように)
  const joint = new Map(); if (data.pillars) {
    const at = new Map(), dir = (a, b) => { const x = b[0] - a[0], z = b[2] - a[2], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    for (const hw of data.highways) { const p = hw.p, n = p.length; if (n > 1) for (const [i, d] of [[0, dir(p[0], p[1])], [n - 1, dir(p[n - 2], p[n - 1])]]) { const k = p[i][0].toFixed(1) + ',' + p[i][2].toFixed(1); if (!at.has(k)) at.set(k, []); at.get(k).push({ hw, i, d }); } }
    for (const l of at.values()) {
      if (l.length !== 2 || l[0].hw === l[1].hw) continue; const [a, b] = l, flip = (a.i === 0) === (b.i === 0) ? -1 : 1, c = a.d[0] * b.d[0] * flip + a.d[1] * b.d[1] * flip; if (c < .8 || Math.abs(a.hw.p[a.i][1] - b.hw.p[b.i][1]) > .3) continue;
      const x = a.d[0] + b.d[0] * flip, z = a.d[1] + b.d[1] * flip, m = Math.hypot(x, z), N = [-z / m, x / m]; for (const [q, s] of [[a, 1], [b, flip]]) { if (!joint.has(q.hw)) joint.set(q.hw, {}); joint.get(q.hw)[q.i] = [N[0] * s, N[1] * s]; }
      if (a.hw.wl && b.hw.wl) for (const [k, o] of [['wl', flip > 0 ? 'wl' : 'wr'], ['wr', flip > 0 ? 'wr' : 'wl']]) { const v = (a.hw[k][a.i] + b.hw[o][b.i]) / 2; a.hw[k][a.i] = v; b.hw[o][b.i] = v; }
    }
  }
  for (const hw of data.highways) {
    const p = hw.p, n = p.length;
    let w = hw.ln * LANE + 2.0, hw2 = w / 2;   // hw.wl / hw.wr(左右の幅)か hw.ws があれば点ごとの幅
    // 点ごとの横向き(つなぎ目で角を合わせる)
    const N = p.map((q, i) => {
      const J = joint.get(hw)?.[i]; if (J) return J;
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l];
    });
    const half = (i, sd) => (hw.wl ? (sd < 0 ? hw.wl[i] : hw.wr[i]) : hw.ws ? hw.ws[i] / 2 : hw2);   // 中心から左(sd<0)・右(sd>0)のふちまで
    const open = (i, sd) => hw.wm && (hw.wm[i] & (sd < 0 ? 1 : 2));   // そのふちは別の帯の路面の上(合流・分岐): 壁高欄・白線を作らない
    const shared = (i, sd) => hw.wm && (hw.wm[i] & (sd < 0 ? 4 : 8));   // となりの帯の壁を使う所(tools/tokyo_tidy/onewall.py): 白線だけ描く
    const at = (i, off, y) => {
      if ((hw.ws || hw.wl) && Math.abs(off) > hw2 - 2) off += Math.sign(off) * (half(i, Math.sign(off)) - hw2);   // はしの物は点ごとの幅に合わせる(つなぎ目のすき間をなくす)
      return [p[i][0] + N[i][0] * off, y, p[i][2] + N[i][1] * off];
    };
    // 地面の点: 高架から道なりに 25m までだけ描く(出入り口の取り付け)
    const near = p.map((q) => (Math.abs(q[1]) >= 0.3 ? 0 : 1e9));
    for (let i = 1; i < n; i++) near[i] = Math.min(near[i], near[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
    for (let i = n - 2; i >= 0; i--) near[i] = Math.min(near[i], near[i + 1] + Math.hypot(p[i][0] - p[i + 1][0], p[i][2] - p[i + 1][2]));
    for (let i = 0; i + 1 < n; i++) {
      if (hw.wl) { hw2 = (hw.wl[i] + hw.wr[i] + hw.wl[i + 1] + hw.wr[i + 1]) / 4; w = hw2 * 2; } else if (hw.ws) { w = (hw.ws[i] + hw.ws[i + 1]) / 2; hw2 = w / 2; }
      const y0 = p[i][1], y1 = p[i + 1][1];
      if (Math.abs(y0) < 0.3 && Math.abs(y1) < 0.3 && !(hw.link && near[i] < 25 && near[i + 1] < 25)) {   // 地面の所: 路面と白線だけ(壁・桁なし)。出入り口の取り付け(高架から 25m)はふつうに描く
        const g0 = y0 + 0.05, g1 = y1 + 0.05;
        quad(R0, at(i, -hw2, g0), at(i + 1, -hw2, g1), at(i + 1, hw2, g1), at(i, hw2, g0));
        for (const sd of [-1, 1]) {
          if (open(i, sd) && open(i + 1, sd)) continue;
          const l0 = sd * (hw2 - 0.6), l1 = sd * (hw2 - 0.75);
          const P0 = at(i, l0, g0 + 0.02), P1 = at(i + 1, l0, g1 + 0.02), P2 = at(i + 1, l1, g1 + 0.02), P3 = at(i, l1, g0 + 0.02);
          sd > 0 ? quad(W0, P0, P1, P2, P3) : quad(W0, P1, P0, P3, P2);
        }
        continue;
      }
      const dig = Math.min(y0, y1) < -0.05, [S, R, W] = dig ? [TS, TR, TW] : [S0, R0, W0];
      const t0 = y0 + 0.25, t1 = y1 + 0.25;                       // 路面(地面に着く所でも少しだけ浮かす)
      let b0 = y0 < 0.3 ? y0 - GIRDER : Math.max(0.02, y0 - GIRDER), b1 = y1 < 0.3 ? y1 - GIRDER : Math.max(0.02, y1 - GIRDER);
      const roof = data.decks?.[0]?.y ?? -.6;   // 橋(data.decks)の下: 壁は橋の床の裏まで。hw.u: 橋の下になる側(1 = 左, 2 = 右)
      let u0, u1;   // 壁の上: 掘割では地面から 1.1m
      if (dig) {   // 地面の穴(横切る道の所はあけない)
        const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][2] - p[i][2]), m = Math.max(1, Math.ceil(L));
        for (let k = 0; k < m; k++) {
          const a = k / m, b = (k + 1) / m, cx = p[i][0] + (p[i + 1][0] - p[i][0]) * (a + b) / 2, cz = p[i][2] + (p[i + 1][2] - p[i][2]) * (a + b) / 2;
          // 上を一般道が横切る所(橋)は穴をあけない。ただし車がくぐれる深さ(4.5m)がない浅い所は、道と重なっても穴をあける(坂の上で地面がふさがないように)
          if (Math.min(y0, y1) < -4.5 && onRoad && [-0.6, 0, 0.6].some((f) => onRoad(cx + N[i][0] * f * hw2, cz + N[i][1] * f * hw2))) continue;
          const Q = (u, sd) => { const hh = (1 - u) * half(i, sd) + u * half(i + 1, sd); return [p[i][0] + (p[i + 1][0] - p[i][0]) * u + (N[i][0] * (1 - u) + N[i + 1][0] * u) * sd * hh, 0.2, p[i][2] + (p[i + 1][2] - p[i][2]) * u + (N[i][1] * (1 - u) + N[i + 1][1] * u) * sd * hh]; };
          for (const c of holeAround([Q(a, -1), Q(b, -1), Q(b, 1), Q(a, 1)], hw.u ? data.decks : null)) for (let e = 1; e + 1 < c.length; e++) MASK.push(...c[0], ...c[e], ...c[e + 1]);
        }
      }
      const in_ = (j, sd) => sd * (hw2 - (open(j, sd) || shared(j, sd) ? 0 : .12));   // 路面のふちが壁の外へ黒い線になって見えないように、壁の中で止める
      quad(R, at(i, in_(i, -1), t0), at(i + 1, in_(i + 1, -1), t1), at(i + 1, in_(i + 1, 1), t1), at(i, in_(i, 1), t0));
      quad(dig ? S : U0, at(i, hw2, b0), at(i + 1, hw2, b1), at(i + 1, -hw2, b1), at(i, -hw2, b0));    // 裏
      for (const sd of [-1, 1]) {
        const op0 = open(i, sd), op1 = open(i + 1, sd);
        const under = dig && hw.u && (hw.u[i] & (sd < 0 ? 1 : 2));
        u0 = under ? roof : y0 < 0 ? Math.max(t0 + WALL, WALL) : t0 + WALL; u1 = under ? roof : y1 < 0 ? Math.max(t1 + WALL, WALL) : t1 + WALL;
        if (op0 && op1) continue;   // 合流・分岐で別の帯の路面とつながっている側
        if (shared(i, sd) && shared(i + 1, sd)) {
          const l0 = sd * (hw2 - .6), l1 = sd * (hw2 - .75), a = at(i, l0, t0 + .02), b = at(i + 1, l0, t1 + .02), c = at(i + 1, l1, t1 + .02), d = at(i, l1, t0 + .02);
          if (!op0 && !op1) sd > 0 ? quad(W, a, b, c, d) : quad(W, b, a, d, c); continue;
        }
        const o = sd * hw2, oi = sd * (hw2 - WT);
        // 片方のはしだけ開いている区間は、閉じている側の半分だけ壁を作る(開いた側の路面に壁がはみ出さない)
        const cut = (P, Q, atStart) => (atStart ? [P.map((v, k) => (v + Q[k]) / 2), Q] : [P, P.map((v, k) => (v + Q[k]) / 2)]);
        const pair = (P, Q) => (op0 ? cut(P, Q, true) : op1 ? cut(P, Q, false) : [P, Q]);
        // 外側の面(桁 + 壁高欄)
        const [A, B] = pair(at(i, o, b0), at(i + 1, o, b1)), [D, C] = pair(at(i, o, u0), at(i + 1, o, u1));
        if (dig || !data.pillars) sd > 0 ? quad(S, A, B, C, D) : quad(S, B, A, D, C);
        else { const mid = (P, Q, y) => [P[0], Math.max(P[1], Math.min(Q[1], y)), P[2]], E1 = mid(A, D, t0 + .05), F1 = mid(B, C, t1 + .05); if (sd > 0) { quad(G0, A, B, F1, E1); quad(S, E1, F1, C, D); } else { quad(G0, B, A, E1, F1); quad(S, F1, E1, D, C); } }
        // 壁高欄の内側と上面
        const [E, F] = pair(at(i, oi, t0), at(i + 1, oi, t1)), [H, G] = pair(at(i, oi, u0), at(i + 1, oi, u1));
        sd > 0 ? quad(S, F, E, H, G) : quad(S, E, F, G, H);
        sd > 0 ? quad(S, H, D, C, G) : quad(S, D, H, G, C);
        // 白線(端から 0.6m 内側、幅 0.15m)
        const l0 = sd * (hw2 - WT - 0.6), l1 = sd * (hw2 - WT - 0.75);
        const P0 = at(i, l0, t0 + 0.02), P1 = at(i + 1, l0, t1 + 0.02), P2 = at(i + 1, l1, t1 + 0.02), P3 = at(i, l1, t0 + 0.02);
        sd > 0 ? quad(W, P0, P1, P2, P3) : quad(W, P1, P0, P3, P2);
      }
    }
    // トンネル・覆われた区間の口(hw.pt)と、掘割のはしで続きの道がない所(地図の端): 中が暗いトンネルを 12m 作る
    for (const [i, j, e] of [[0, 1, 0], [n - 1, n - 2, 1]]) {
      const y = p[i][1], isP = hw.pt ? hw.pt[e] : 0;
      if (isP === -1) continue;   // 先に別の帯の掘割が続いている(onewall.py)
      if (!isP && (y > -1 || (ends.get(EK(p[i])) || 0) > 1)) continue;
      if (y > -1) {   // 地面より上で覆いに入る口: コンクリートの覆い(屋根・横の壁・口の上の壁)と暗い中
        const dx = p[i][0] - p[j][0], dz = p[i][2] - p[j][2], l = Math.hypot(dx, dz) || 1, fx = dx / l * 12, fz = dz / l * 12;
        const t = y + 0.25, top = t + 5.0, M = (off, yy, f) => { const q = at(i, off, yy); return [q[0] + fx * f, yy, q[2] + fz * f]; };
        const hl = half(i, -1) + 0.4, hr = half(i, 1) + 0.4;
        quad(S0, M(-hl, top, 0), M(hr, top, 0), M(hr, top + 1.2, 0), M(-hl, top + 1.2, 0));          // 口の上の壁
        quad(S0, M(-hl, top + 1.2, 0), M(hr, top + 1.2, 0), M(hr, top + 1.2, 1), M(-hl, top + 1.2, 1));   // 屋根
        quad(S0, M(-hl, Math.min(0, t), 0), M(-hl, Math.min(0, t), 1), M(-hl, top + 1.2, 1), M(-hl, top + 1.2, 0));   // 横の壁
        quad(S0, M(hr, Math.min(0, t), 0), M(hr, Math.min(0, t), 1), M(hr, top + 1.2, 1), M(hr, top + 1.2, 0));
        quad(TD2, M(-hl + 0.3, top, 0.02), M(hr - 0.3, top, 0.02), M(hr - 0.3, top, 1), M(-hl + 0.3, top, 1));   // 中(暗い)
        for (const o of [-hl + 0.3, hr - 0.3]) quad(TD2, M(o, t, 0.02), M(o, t, 1), M(o, top, 1), M(o, top, 0.02));
        quad(TD2, M(-hl + 0.3, t, 1), M(hr - 0.3, t, 1), M(hr - 0.3, top, 1), M(-hl + 0.3, top, 1));
        continue;
      }
      const dx = p[i][0] - p[j][0], dz = p[i][2] - p[j][2], l = Math.hypot(dx, dz) || 1, fx = dx / l * 12, fz = dz / l * 12;
      const t = y + 0.25, top = Math.min(t + 5.5, -0.6),   // 天井は地面のもとの面(-0.3m)より下に(上から透けないように)
        M = (off, yy, f) => { const q = at(i, off, yy); return [q[0] + fx * f, yy, q[2] + fz * f]; };
      quad(TS, M(-hw2, top, 0), M(hw2, top, 0), M(hw2, 0.2, 0), M(-hw2, 0.2, 0));             // 口の上の壁
      quad(TD, M(-hw2, top, 0), M(hw2, top, 0), M(hw2, top, 1), M(-hw2, top, 1));             // 天井
      for (const sd of [-1, 1]) quad(TD, M(sd * hw2, t, 0), M(sd * hw2, t, 1), M(sd * hw2, top, 1), M(sd * hw2, top, 0));
      quad(TD, M(-hw2, t, 0), M(hw2, t, 0), M(hw2, t, 1), M(-hw2, t, 1));
      quad(TD, M(-hw2, t, 1), M(hw2, t, 1), M(hw2, top, 1), M(-hw2, top, 1));                  // 奥
    }
    // 橋脚: 30m おき。高い所だけ、道の上は避ける(前後にずらす)
    let acc = 15;
    for (let i = data.pillars ? n : 0; i + 1 < n; i++) {   // TOKYO: 柱は buildPillars
      const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][2] - p[i][2]); acc += L; if (acc < 30) continue;
      const y = p[i][1]; if (y < GIRDER + 2.5) continue;
      const [x, , z] = p[i], [nx, nz] = N[i];
      const left = half(i,-1), right = half(i,1);
      const pd = 1.8, ang = -Math.atan2(nz,nx);
      const forbidden = (u,v) => (onRoad && onRoad(u,v)) || lowAt.get(K(u,v)) < y-3;
      // Try the middle, then move across the deck before advancing along it.
      const pw = Math.min(6, (left+right)*0.55);
      const room = Math.max(0,(left+right-pw)/2-0.35);
      for (const shift of [0,room,-room]) {
        const off = (right-left)/2+shift;
        const cx = x+nx*off, cz = z+nz*off;
        if (!pierFits(cx,cz,pw,pd,forbidden)) continue;
        // Embed foundations below the deepest water plane. Dry ground hides
        // them elsewhere. Render after the water and before its depth mask.
        const foot = -Math.max(RIVER_DEPTH,MOAT_DEPTH,SEA_DEPTH)-0.35;
        const head = y-GIRDER+0.18;
        boxInto(piers,cx,(head+foot)/2,cz,pw,head-foot,pd,ang);
        acc = 0;
        break;
      }
    }
  }
  for (const { o, y } of data.decks || []) {   // 橋の床の横の面と裏(掘割の中から見える所)
    o.forEach((a, i) => { const b = o[(i + 1) % o.length]; quad(TS, [a[0], y, a[1]], [b[0], y, b[1]], [b[0], .15, b[1]], [a[0], .15, a[1]]); });
    for (let i = 1; i + 1 < o.length; i++) tri(TS, [o[0][0], y, o[0][1]], [o[i][0], y, o[i][1]], [o[i + 1][0], y, o[i + 1][1]]);
  }
  const mat = new THREE.MeshLambertMaterial({ color: CONCRETE, side: THREE.DoubleSide });
  // 傾きに応じたずらし(factor)は付けない: 真横から見た路面が、手前の壁を突き抜けて黒い線になる
  const road = new THREE.MeshLambertMaterial({ color: ASPHALT, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
  const white = new THREE.MeshBasicMaterial({ color: 0xd8d8d0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -10 });
  // トンネルの中: 地面のもとの面(奥へずらして描く)より、さらに奥へずらす。斜め上から見ても地面の下の箱が透けないように
  const dark = new THREE.MeshBasicMaterial({ color: 0x111214, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 8, polygonOffsetUnits: 8 });
  for (const [o, m, nm, ro] of [[piers, mat, 'shutoko-piers', -1.7], [S0, mat, 'shutoko', 0], [G0, girderSkin(), 'shutoko', 0], [U0, new THREE.MeshLambertMaterial({ color: data.pillars ? 0x74817b : 0x4c4e50, side: THREE.DoubleSide }), 'shutoko', 0], [R0, road, 'shutoko-road', 0], [W0, white, 'shutoko-line', 0],
    [TD2, new THREE.MeshBasicMaterial({ color: 0x111214, side: THREE.DoubleSide }), 'shutoko-cover', 0],
    [TS, mat, 'shutoko-trench', -1.8], [TR, road, 'shutoko-trench-road', -1.8], [TW, white, 'shutoko-trench-line', -1.8], [TD, dark, 'shutoko-tunnel', -1.8]]) {
    if (!o.p.length) continue; const ms = solidMesh(o, m); ms.name = nm; ms.renderOrder = ro; ms.userData.noLift = true; g.add(ms);
  }
  if (MASK.length) {   // 掘割の上の地面を消す(水の穴と同じ: 奥行きだけ書く見えない板)
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(MASK, 3));
    const mk = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); mk.matrixAutoUpdate = false; mk.renderOrder = -1.6; mk.userData.noLift = true; mk.name = 'shutoko-trench-hole'; g.add(mk);
  }
}


// 東京: 線路の高架(OpenStreetMap の線路から。tools/tokyo/make_rails.py)。阪神高速と同じ考え方で 1 本ずつ板を作り、並んだ線路は 1 つの高架になる
//  れんが(embankment): 地面まで続くれんがの壁。道路・川の上は桁だけ
//  コンクリート(viaduct / bridge): 板・桁・低い壁と、12m おきの柱(道路・川・下の線路の上は避ける)
function buildRailDecks(data, g, onRoad, overWater) {
  const top = { p: [], n: [] }, bottom = { p: [], n: [] }, brick = { p: [], n: [] }, conc = { p: [], n: [] }, agtTop = { p: [], n: [] };   // agtTop: ゆりかもめのコンクリートの走る面
  const HW = 2.3, GIRDER = 1.4, PARA = 0.9;
  const occ = new Map(), K = (x, z) => Math.round(x) * 100003 + Math.round(z);   // 1m 升目ごとの高架の板の高さ
  const quad = (o, a, b, c, d, nx, ny, nz) => { o.p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let q = 0; q < 6; q++) o.n.push(nx, ny, nz); };
  const segs = [];
  for (const rl of data.rails) {
    const p = rl.pts, n = p.length;
    const N = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
    for (let i = 0; i + 1 < n; i++) {
      const y0 = rl.hs[i], y1 = rl.hs[i + 1]; if (y0 < 0.5 && y1 < 0.5) continue;
      segs.push({ rl, i, N, y0, y1 });
      const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(L));
      for (let k = 0; k <= m; k++) for (let o = -HW; o <= HW; o += 0.7) {
        const t = k / m, x = x0 + (x1 - x0) * t + N[i][0] * o, z = z0 + (z1 - z0) * t + N[i][1] * o, y = y0 + (y1 - y0) * t, q = K(x, z), v = occ.get(q);
        if (v === undefined) occ.set(q, [y]); else if (!v.some((w) => Math.abs(w - y) < 1.5)) v.push(y);
      }
    }
  }
  for (const t of data.railFill || []) {   // 並んだ線路のすき間の板(上と下)。升目にも入れる(ここに面した縁には壁を作らない)
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
    top.p.push(ax, ay, az, bx, by, bz, cx, cy, cz); for (let q = 0; q < 3; q++) top.n.push(0, 1, 0);
    bottom.p.push(ax, ay - GIRDER, az, bx, by - GIRDER, bz, cx, cy - GIRDER, cz); for (let q = 0; q < 3; q++) bottom.n.push(0, -1, 0);
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-6) continue;
    for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx) + 1; x++) for (let z = Math.floor(Math.min(az, bz, cz)); z <= Math.max(az, bz, cz) + 1; z++) {
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
      if (l1 < -0.1 || l2 < -0.1 || l3 < -0.1) continue;
      const y = l1 * ay + l2 * by + l3 * cy, q = K(x, z), v = occ.get(q);
      if (v === undefined) occ.set(q, [y]); else if (!v.some((w) => Math.abs(w - y) < 1.5)) v.push(y);
    }
  }
  const covered = (x, z, y) => (occ.get(K(x, z)) || []).some((w) => Math.abs(w - y) < 1.5);
  const lower = (x, z, y) => (occ.get(K(x, z)) || []).some((w) => w < y - 3);
  for (const { rl, i, N, y0, y1 } of segs) {
    const p = rl.pts, at = (j, off, y) => [p[j][0] + N[j][0] * off, y, p[j][1] + N[j][1] * off];
    quad(rl.kind === 'agt' ? agtTop : top, at(i, -HW, y0), at(i + 1, -HW, y1), at(i + 1, HW, y1), at(i, HW, y0), 0, 1, 0);
    quad(bottom, at(i, -HW, y0 - GIRDER), at(i + 1, -HW, y1 - GIRDER), at(i + 1, HW, y1 - GIRDER), at(i, HW, y0 - GIRDER), 0, -1, 0);
    const isBrick = !data._railSolid && rl.kind === 'brick';
    for (const sd of [-1, 1]) {
      // 外側の縁だけ(となりに同じ高さの板がある所は内側なので作らない)。1m ずつ見る
      const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), m = Math.max(1, Math.round(L));
      for (let k = 0; k < m; k++) {
        const t0 = k / m, t1 = (k + 1) / m, lerp = (a, b, t) => a + (b - a) * t;
        const A0 = at(i, sd * HW, 0), B0 = at(i + 1, sd * HW, 0);
        const LL = Math.hypot(B0[0] - A0[0], B0[2] - A0[2]) || 1, ex = (B0[0] - A0[0]) / LL * 0.6, ez = (B0[2] - A0[2]) / LL * 0.6;   // 少し長めにして、つなぎ目のすき間をなくす
        const x0 = lerp(A0[0], B0[0], t0) - ex, z0 = lerp(A0[2], B0[2], t0) - ez, x1 = lerp(A0[0], B0[0], t1) + ex, z1 = lerp(A0[2], B0[2], t1) + ez;
        const ya = lerp(y0, y1, t0), yb = lerp(y0, y1, t1), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, nx = N[i][0] * sd, nz = N[i][1] * sd;
        if (covered(mx + nx * 0.9, mz + nz * 0.9, (ya + yb) / 2)) continue;
        // 壁の下: れんがは地面まで。道路・川・下の線路の上は桁だけ
        const open = !isBrick || (onRoad(mx + nx * 1.5, mz + nz * 1.5) && onRoad(mx - nx * 2, mz - nz * 2)) || overWater(mx, mz) || lower(mx - nx * 1.5, mz - nz * 1.5, (ya + yb) / 2);
        const ba = open ? ya - GIRDER : 0, bb = open ? yb - GIRDER : 0;
        const o = isBrick && !open ? brick : conc;
        quad(o, [x0, ba, z0], [x1, bb, z1], [x1, yb, z1], [x0, ya, z0], nx, 0, nz);
        quad(conc, [x0, ya, z0], [x1, yb, z1], [x1, yb + PARA, z1], [x0, ya + PARA, z0], nx, 0, nz);   // 低い壁
      }
    }
  }
  // The cut faces along each road form the inside walls of the underpass.
  // The existing measured deck and infill supply its ceiling.
  if (data._railSolid) for (const block of data.railBlocks) {
    for (const ring of [block.o, ...block.h]) {
      for (let i = 0; i < ring.length; i++) {
        const [x,z,y] = ring[i], [X,Z,Y] = ring[(i+1)%ring.length];
        const length = Math.hypot(X-x,Z-z);
        if (length < 0.001) continue;
        quad(brick,[x,-0.05,z],[X,-0.05,Z],[X,Y,Z],[x,y,z],(Z-z)/length,0,(x-X)/length);
      }
    }
  }
  // 柱(コンクリートの高架): 線路ごとに 12m おき。道路・川・下の線路の上は避ける
  for (const rl of data.pillars ? [] : data.rails) {
    if (data._railSolid ? data._railSolid.has(rl) : rl.kind === 'brick') continue;
    const p = rl.pts; let acc = 6;
    for (let i = 0; i + 1 < p.length; i++) {
      acc += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); if (acc < 12) continue;
      const y = rl.hs[i], [x, z] = p[i]; if (y < GIRDER + 2) continue;
      if (overWater(x,z) || !pierFits(x,z,1.2,1.2,(u,v) => onRoad(u,v) || lower(u,v,y))) continue;
      acc = 0; boxInto(conc, x, (y - GIRDER) / 2, z, 1.2, y - GIRDER, 1.2, 0);
    }
  }
  upward(top.p);
  const gravel = solidMesh(top, new THREE.MeshLambertMaterial({ map: makeGravelTexture(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const uv = []; for (let k = 0; k < top.p.length; k += 3) uv.push(top.p[k] / 6, top.p[k + 2] / 6);
  gravel.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gravel.name = 'rail-deck-top'; g.add(gravel);
  upward(bottom.p);   // 向きをそろえる(裏の明るさが板ごとに変わらないように)
  const mb = solidMesh(bottom, new THREE.MeshLambertMaterial({ color: 0x5a5751, side: THREE.DoubleSide })); mb.name = 'rail-deck-bottom'; g.add(mb);
  if (agtTop.p.length) { upward(agtTop.p); const ma = solidMesh(agtTop, new THREE.MeshLambertMaterial({ color: 0x9c9b96, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); ma.name = 'rail-deck-agt'; g.add(ma); }
  addWallUV(brick, 4, 2);
  const mk = solidMesh(brick, new THREE.MeshLambertMaterial({ map: makeBrickTexture(), side: THREE.DoubleSide })); mk.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(brick.u, 2)); mk.name = 'rail-deck-brick'; g.add(mk);
  const mc = solidMesh(conc, new THREE.MeshLambertMaterial({ color: CONCRETE, side: THREE.DoubleSide })); mc.name = 'rail-deck-concrete'; g.add(mc);
}

// ---- 線路の高架・ホーム・ホームの屋根(OSM の railway / building=roof から) ----
function slab(rings, y0, depth, out) {
  // 多角形を厚み depth の板にして y0 の高さに置く
  for (const { o, h } of rings) {
    const sh = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z)));
    (h || []).forEach((hh) => sh.holes.push(new THREE.Path(hh.map(([x, z]) => new THREE.Vector2(x, -z)))));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).toNonIndexed();
    g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); g.computeVertexNormals();
    out.p.push(...g.getAttribute('position').array); out.n.push(...g.getAttribute('normal').array);
    g.dispose();
  }
}
// 線路の砂利の絵(茶色の小石)。1枚 = 6m 四方
function makeGravelTexture() {
  const W = 256, c = document.createElement('canvas'); c.width = W; c.height = W;
  const g = c.getContext('2d'), R = seeded(5151);
  g.fillStyle = '#7e6a58'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 9000; i++) { const l = 30 + R() * 22; g.fillStyle = `hsl(${22 + R() * 14},${16 + R() * 14}%,${l}%)`; g.fillRect(R() * W, R() * W, 1 + R() * 2.5, 1 + R() * 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// れんがの壁の絵(1枚 = 横 4m × 縦 2m)
function makeBrickTexture() {
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), R = seeded(4242);
  g.fillStyle = '#b8aa98'; g.fillRect(0, 0, W, H);                  // 目地
  const rows = 16, bh = H / rows, bw = W / 8;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let k = -1; k < 9; k++) {
      const v = 0.82 + R() * 0.3;
      g.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(74 * v)},${Math.round(52 * v)})`;
      g.fillRect(k * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// 面の向きから、横方向の位置と高さで UV を付ける(箱を並べた形用)
function addWallUV(o, tileW, tileH) {
  const u = [];
  for (let i = 0; i < o.p.length; i += 3) {
    const nx = o.n[i], nz = o.n[i + 2];
    const along = Math.abs(nx) > Math.abs(nz) ? o.p[i + 2] : o.p[i];
    u.push(along / tileW, o.p[i + 1] / tileH);
  }
  o.u = u;
}
function makeWaterMask(data, margin) {
  const vs = data.viaducts || [], rk = (data.rails || []).filter((r) => r.kind); if (!vs.length && !rk.length) return () => false;   // 東京: 線路の線から
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const v of vs) for (const r of v.rings) for (const [x, z] of r) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  for (const r of rk) for (const [x, z] of r.pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  const C = 2, pad = margin + 4; x0 -= pad; z0 -= pad; x1 += pad; z1 += pad;
  const W = Math.ceil((x1 - x0) / C), H = Math.ceil((z1 - z0) / C), m = new Uint8Array(W * H);
  const paint = (ax, az, bx, bz, test) => {
    const i0 = Math.max(0, Math.floor((ax - x0) / C)), i1 = Math.min(W - 1, Math.floor((bx - x0) / C));
    const j0 = Math.max(0, Math.floor((az - z0) / C)), j1 = Math.min(H - 1, Math.floor((bz - z0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (m[j * W + i]) continue;
      if (test(x0 + (i + 0.5) * C, z0 + (j + 0.5) * C)) m[j * W + i] = 1;
    }
  };
  // 水の多角形は横の行ごとに塗る(行と辺の交わりの間を塗る。穴も同じ交わりに入れれば偶奇で抜ける)
  for (const w of data.water) {
    const rings = [w.o, ...(w.h || [])];
    let b = Infinity, d = -Infinity;
    for (const [, z] of w.o) { b = Math.min(b, z); d = Math.max(d, z); }
    const j0 = Math.max(0, Math.floor((b - z0) / C)), j1 = Math.min(H - 1, Math.floor((d - z0) / C));
    for (let j = j0; j <= j1; j++) {
      const z = z0 + (j + 0.5) * C, xs = [];
      for (const r of rings) for (let k = 0, l = r.length - 1; k < r.length; l = k++) {
        const [ax, az] = r[k], [bx, bz] = r[l];
        if ((az > z) !== (bz > z)) xs.push(ax + (z - az) / (bz - az) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - x0) / C - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / C - 0.5));
        for (let i = i0; i <= i1; i++) m[j * W + i] = 1;
      }
    }
  }
  for (const rv of data.rivers || []) for (let k = 0; k + 1 < rv.pts.length; k++) {
    const [ax, az] = rv.pts[k], [bx, bz] = rv.pts[k + 1], hw = rv.w / 2 + 1, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    paint(Math.min(ax, bx) - hw, Math.min(az, bz) - hw, Math.max(ax, bx) + hw, Math.max(az, bz) + hw, (x, z) => {
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      return Math.hypot(x - ax - dx * u, z - az - dz * u) < hw;
    });
  }
  // margin ぶん広げる(縦横に)
  const r = Math.ceil(margin / C), tmp = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (m[j * W + i]) for (let k = Math.max(0, i - r); k <= Math.min(W - 1, i + r); k++) tmp[j * W + k] = 1;
  const out = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (tmp[j * W + i]) for (let k = Math.max(0, j - r); k <= Math.min(H - 1, j + r); k++) out[k * W + i] = 1;
  return (x, z) => {
    const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C);
    return i >= 0 && j >= 0 && i < W && j < H && out[j * W + i] === 1;
  };
}
function buildRailways(data, g, onRoad) {
  // 川・濠の上とそのまわり 8m には柱・壁を立てない。高架のまわりだけ 2m 角の升目に水を塗っておく(速さのため)
  const overWater = makeWaterMask(data, 8);
  if (data.rails?.[0]?.kind) buildRailDecks(data, g, onRoad, overWater);   // 東京: 線路の高架を OSM の線路から
  const deck = { p: [], n: [] }, rail = [], ballast = [], conc = { p: [], n: [] };
  const grey = { p: [], n: [] }, yr = data.yaesu, lid = { p: [], n: [] }, lidTop = { p: [], n: [] };   // lid: 下面(茶)、lidTop: 上面(グレー)。模様なしの一枚板
  const onYaesu = (x, z) => {
    if (!yr) return false;
    const [ax, az] = yr.a, [bx, bz] = yr.b, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const u = ((x - ax) * dx + (z - az) * dz) / L2; if (u < -0.01 || u > 1.01) return false;
    return Math.hypot(ax + dx * u - x, az + dz * u - z) < 1.5;
  };
  // まとめた高架: 上面と、まわりの壁(道路・水の上は壁なし)
  for (const v of data.viaducts || []) {
    const tp = v.top;
    if (v.ceil) {   // れんがのトンネル・橋の天井: 上面と下面だけ(まわりの壁はとなりのれんがの塊が持つ)
      for (let k = 0; k < tp.length; k += 3) { lidTop.p.push(tp[k], tp[k + 1], tp[k + 2]); lidTop.n.push(0, 1, 0); }
      upward(lidTop.p);
      for (let k = 0; k < tp.length; k += 3) { lid.p.push(tp[k], tp[k + 1] - 1.6, tp[k + 2]); lid.n.push(0, -1, 0); }
      for (const ring of v.rings) for (let i = 0; i < ring.length; i++) {   // 外側の縁(桁の厚み)
        const [ax, az, ah] = ring[i], [bx, bz, bh] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const nx = (bz - az) / L, nz = -(bx - ax) / L;
        deck.p.push(ax, ah - 1.6, az, bx, bh - 1.6, bz, bx, bh, bz, ax, ah - 1.6, az, bx, bh, bz, ax, ah, az);
        for (let q = 0; q < 6; q++) deck.n.push(nx, 0, nz);
      }
      continue;
    }
    if (v.concrete) {   // 空中に浮いたコンクリートの高架: 上面・下面・厚み 1.6m の縁だけ
      { const t0 = lidTop.p.length; for (let k = 0; k < tp.length; k += 3) { lidTop.p.push(tp[k], tp[k + 1], tp[k + 2]); lidTop.n.push(0, 1, 0); } const sub = lidTop.p.splice(t0); upward(sub); lidTop.p.push(...sub); }   // 上面は砂利(線路)
      for (let k = 0; k < tp.length; k += 3) { conc.p.push(tp[k], tp[k + 1] - 1.6, tp[k + 2]); conc.n.push(0, -1, 0); }
      for (const ring of v.rings) for (let i = 0; i < ring.length; i++) {
        const [ax, az, ah] = ring[i], [bx, bz, bh] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const nx = (bz - az) / L, nz = -(bx - ax) / L;
        conc.p.push(ax, ah - 1.6, az, bx, bh - 1.6, bz, bx, bh + 1.0, bz, ax, ah - 1.6, az, bx, bh + 1.0, bz, ax, ah + 1.0, az);
        for (let q = 0; q < 6; q++) conc.n.push(nx, 0, nz);
      }
      continue;
    }
    for (let k = 0; k < tp.length; k += 3) { lidTop.p.push(tp[k], tp[k + 1], tp[k + 2]); lidTop.n.push(0, 1, 0); }
    upward(lidTop.p);
    for (const ring of v.rings) {
      const segs = [];
      for (let i = 0; i < ring.length; i++) {
        const [ax, az, ah] = ring[i], [bx, bz, bh] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const nx = (bz - az) / L, nz = -(bx - ax) / L, n = Math.max(1, Math.round(L / 3)), tx = (bx - ax) / L, tz = (bz - az) / L;
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
          const h0 = ah + (bh - ah) * t0, h1 = ah + (bh - ah) * t1, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          let open = false;
          for (const d of [-3.5, -1.75, 0, 1.75, 3.5]) {
            const qx = mx - nx * 1.5 + tx * d, qz = mz - nz * 1.5 + tz * d;
            // 道路・川の所はあらかじめ切り抜いてあるので、れんがの塊のまわりは全部壁
          }
          segs.push({ x0, z0, x1, z1, h0, h1, nx, nz, len: L / n, open });
        }
      }
      for (const q of segs) {
        const y0 = q.open ? Math.min(q.h0, q.h1) - 1.6 : 0;   // 道路・水の上は桁の厚みだけ
        if (onYaesu((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2)) {   // 八重洲側の壁は薄いグレー
          grey.p.push(q.x0, y0, q.z0, q.x1, y0, q.z1, q.x1, q.h1, q.z1, q.x0, y0, q.z0, q.x1, q.h1, q.z1, q.x0, q.h0, q.z0);
          for (let k = 0; k < 6; k++) grey.n.push(q.nx, 0, q.nz);
          continue;
        }
        deck.p.push(q.x0, y0, q.z0, q.x1, y0, q.z1, q.x1, q.h1, q.z1, q.x0, y0, q.z0, q.x1, q.h1, q.z1, q.x0, q.h0, q.z0);
        for (let k = 0; k < 6; k++) deck.n.push(q.nx, 0, q.nz);
      }
    }
  }
  // 道路が高架の下をくぐる所: 道路の両側に壁を立ててトンネルのように囲む(中の空洞が見えないように)
  const nearWater = makeWaterMask(data, 45);
  const vsList = (data.viaducts || []).filter((v) => !v.concrete).map((v) => {
    const r0 = v.rings[0]; let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r0) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
    return { v, box: [a, b, c, d], H: r0[0][2] };
  });
  const underVia = (x, z) => {
    for (const it of vsList) {
      const [a, b, c, d] = it.box; if (x < a || x > c || z < b || z > d) continue;
      const rs = it.v.rings;
      if (pointIn(rs[0], x, z) && !rs.slice(1).some((h) => pointIn(h, x, z))) return it.H;
    }
    return 0;
  };
  for (const r of [] /* トンネルの壁は切り抜いた形の壁で足りる */) {
    if (r.bridge) continue;
    const half = roadWidth(r) / 2 + 1.6;   // 道路の印(車道 + 0.5m・1m 角)より外
    for (const sd of [-1, 1]) {
      const e = offset(r.pts, sd * half);
      for (let i = 0; i + 1 < e.length; i++) {
        const [ax, az] = e[i], [bx, bz] = e[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const n = Math.max(1, Math.round(L / 2));
        for (let k = 0; k < n; k++) {
          const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
          const H = underVia((x0 + x1) / 2, (z0 + z1) / 2); if (!H) continue;
          if (nearWater((x0 + x1) / 2, (z0 + z1) / 2)) continue;   // 川の近く(橋の所)は壁なし
          // 交差する別の道路の上には壁を立てない(交差点がふさがらないように)
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, nx = (z1 - z0) / (L / n), nz = -(x1 - x0) / (L / n);
          if (onRoad(mx, mz) || [1.2, 4, 8, 12].some((k) => onRoad(mx + nx * sd * k, mz + nz * sd * k))) continue;   // 中央分離帯など道路と道路のあいだには立てない(橋脚のように見えるので)
          const y1 = H - 1.6;
          deck.p.push(x0, 0, z0, x1, 0, z1, x1, y1, z1, x0, 0, z0, x1, y1, z1, x0, y1, z0);
          for (let q = 0; q < 6; q++) deck.n.push(-nx * sd, 0, -nz * sd);
        }
      }
    }
  }
  // 下面(道路の上で見上げた時)
  for (const v of data.viaducts || []) {
    if (v.concrete || v.ceil) continue;
    const tp = v.top;
    for (let k = 0; k < tp.length; k += 3) { lid.p.push(tp[k], tp[k + 1] - 1.6, tp[k + 2]); lid.n.push(0, -1, 0); }
  }
  // レール
  for (const rl of data.rails || []) {
    if (rl.kind === 'agt') continue;   // ゆりかもめ: 砂利・レールはなし(コンクリートの走る面だけ)
    const p = rl.pts;
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.2) continue;
      const H = rl.hs ? (rl.hs[i] + rl.hs[i + 1]) / 2 : rl.h;
      const ang = Math.atan2(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L;
      rect((x0 + x1) / 2, (z0 + z1) / 2, ang, L + 0.05, 2.6, H + 0.03, ballast);   // 枕木の帯(少し濃い砂利)
      for (const sd of [-0.75, 0.75]) rect((x0 + x1) / 2 + tz * sd, (z0 + z1) / 2 - tx * sd, ang, L + 0.05, 0.14, H + 0.07, rail);
    }
  }
  const pf = { p: [], n: [] };
  for (const q of data.platforms || []) if (q.y > 0) slab([q], q.y, 1.1, pf);
  const roof = { p: [], n: [] };
  for (const c of data.canopies || []) slab([{ o: c.o, h: [] }], c.y, 0.5, roof);
  // 線路の高架はれんが造り
  addWallUV(deck, 4, 2);
  const m1 = solidMesh(deck, new THREE.MeshLambertMaterial({ map: makeBrickTexture(), side: THREE.DoubleSide }));
  m1.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(deck.u, 2));
  m1.name = 'rail-viaduct'; g.add(m1);
  if (lid.p.length) { const ml = solidMesh(lid, new THREE.MeshLambertMaterial({ color: 0x7a4232, side: THREE.DoubleSide })); ml.name = 'rail-viaduct-lid'; g.add(ml); }
  if (lidTop.p.length) {   // 線路の上面は茶色の砂利(絵は地図の座標で 6m 四方を繰り返す)
    const mt = solidMesh(lidTop, new THREE.MeshLambertMaterial({ map: makeGravelTexture(), side: THREE.DoubleSide }));
    const uv = []; for (let k = 0; k < lidTop.p.length; k += 3) uv.push(lidTop.p[k] / 6, lidTop.p[k + 2] / 6);
    mt.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); mt.name = 'rail-viaduct-top'; g.add(mt);
  }
  if (ballast.length) { const mb = flatMesh(ballast, 0x5d4f45); mb.name = 'rail-ballast'; g.add(mb); }
  if (rail.length) { const mr = flatMesh(rail, 0x9c9a96); mr.name = 'rail-steel'; g.add(mr); }
  if (grey.p.length) g.add(solidMesh(grey, new THREE.MeshLambertMaterial({ color: 0xc9cbcc, side: THREE.DoubleSide })));
  if (yr) {   // 八重洲口の白い斜めの屋根(グランルーフ)と、斜めの柱
    const [ax, az] = yr.a, [bx, bz] = yr.b, [nx, nz] = yr.n, H = yr.h, roof = { p: [], n: [] }, mast = { p: [], n: [] };
    const I0 = 1, I1 = 20, Y0 = H + 4, Y1 = H + 10;   // 壁から 1m(高さ H+4) → 20m(高さ H+10)
    const P = (t, o, y) => [ax + (bx - ax) * t + nx * o, y, az + (bz - az) * t + nz * o];
    const N = 24;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, a0 = P(t0, I0, Y0), a1 = P(t1, I0, Y0), b0 = P(t0, I1, Y1), b1 = P(t1, I1, Y1);
      roof.p.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
      for (let k = 0; k < 6; k++) roof.n.push(0, 1, 0);
      // 屋根の先の縁(厚み)
      const c0 = [b0[0], b0[1] - 0.6, b0[2]], c1 = [b1[0], b1[1] - 0.6, b1[2]];
      roof.p.push(...b0, ...b1, ...c1, ...b0, ...c1, ...c0);
      for (let k = 0; k < 6; k++) roof.n.push(nx, 0, nz);
    }
    const L = Math.hypot(bx - ax, bz - az), M = Math.max(2, Math.round(L / 22));
    for (let i = 0; i <= M; i++) {   // 地面(壁から 12m)から屋根の先へ斜めの細い柱
      const t = 0.03 + 0.94 * i / M, [x0, , z0] = P(t, 12, 0), [x1, , z1] = P(t, I1 - 1, 0);
      const dx = x1 - x0, dz = z1 - z0, dy = Y1 - 0.6, len = Math.hypot(dx, dy, dz);
      const geo = new THREE.CylinderGeometry(0.25, 0.35, len, 6).toNonIndexed();
      const m = new THREE.Mesh(geo); m.position.set((x0 + x1) / 2, dy / 2, (z0 + z1) / 2);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); m.updateMatrix();
      geo.applyMatrix4(m.matrix);
      mast.p.push(...geo.getAttribute('position').array); mast.n.push(...geo.getAttribute('normal').array);
    }
    const rm = solidMesh(roof, new THREE.MeshLambertMaterial({ color: 0xf2f2ee, side: THREE.DoubleSide })); rm.name = 'grand-roof'; g.add(rm);
    g.add(solidMesh(mast, new THREE.MeshLambertMaterial({ color: 0xd8dadb })));
  }
  if (conc.p.length) { const mc = solidMesh(conc, new THREE.MeshLambertMaterial({ color: CONCRETE, side: THREE.DoubleSide })); mc.name = 'rail-viaduct-concrete'; g.add(mc); }
  const m2 = solidMesh(pf, new THREE.MeshLambertMaterial({ color: 0xbdbcb6 })); g.add(m2);
  const m3 = solidMesh(roof, new THREE.MeshLambertMaterial({ color: 0xd6d8d9, side: THREE.DoubleSide })); m3.name = 'platform-roof'; g.add(m3);
  // 東京駅のホームの屋根(白・薄い水色・グレー)と有楽町駅の白い屋根(tools/tokyo_station_roofs.py)。細い柱で支える
  const byCol = new Map(), post = { p: [], n: [] };
  for (const r of data.stationRoofs || []) {
    if (!byCol.has(r.c)) byCol.set(r.c, { p: [], n: [] });
    slab([{ o: r.o, h: [] }], r.y, 0.5, byCol.get(r.c));
    for (const [x, z] of r.posts || []) boxInto(post, x, (r.y + (r.y - 5.5)) / 2, z, 0.35, 5.5, 0.35, 0);
  }
  for (const [c, o] of byCol) { const m = solidMesh(o, new THREE.MeshLambertMaterial({ color: new THREE.Color(c) })); m.name = 'station-roof'; g.add(m); }
  if (post.p.length) g.add(solidMesh(post, new THREE.MeshLambertMaterial({ color: 0xd8d8d4 })));
}

// ---- 首都高・KK線(PLATEAU の橋梁モデルの形)。見た目だけで、下はくぐれる ----
// Tokyo PLATEAU footbridges. Key by the first footprint vertex so reordering
// the bridge file cannot turn a motorway into a footbridge.
// [deck height, width, ends]. Each end gives a landing centre, the direction
// along its sidewalk and the two available approach lengths in metres.
const TOKYO_FOOTBRIDGES = new Map([
  ['-17.6,341.2', [5.8, 2.1, [-17.95,339.6,0.59,-0.81,14,15], [12.7,361.5,0.59,-0.81,18,14]]], // 銀座一
  ['226.4,-92.6', [6.1, 2.25, [227.8,-94.6,0.46,-0.89,0,16], [261.3,-77,0.46,-0.89,0,16]]], // 宝町
  ['436.9,-1638.2', [5.55, 1.8, [445.8,-1630,0.326,0.945,10.4,10.6], [483.1,-1645.7,0.326,0.945,9.45,8.0]]], // 本町
  ['589.7,-806', [6.35, 2.05, [594.1,-817,0.45,-0.89,15,14], [637,-816,0.45,-0.89,16,14]]], // 江戸橋南詰
  ['476.2,-2283.6', [5.75, 1.9, [474.4,-2297,-0.05,1,0,14.3], [513.1,-2295,0.20,0.98,0,15.8]]] // 和泉橋南
]);

function footbridgeGeometry([height, width, a, b], deck, trim, posts) {
  const half = width / 2, foot = 0.15; // buildPWalk top
  const up = ([x,y,z], h) => [x,y+h,z];
  const face = (out,p,q,r,s) => out.push(...p,...q,...r,...p,...r,...s);
  // A closed prism connecting two transverse edges. The foot is tapered
  // into the sidewalk and has no raised sill or rail across the opening.
  function slab([p,q], [r,s], thickness, end = thickness, surface = deck) {
    const P = up(p,-thickness), Q = up(q,-thickness), R = up(r,-end), S = up(s,-end);
    face(surface,p,q,s,r); face(surface,P,R,S,Q);
    face(trim,p,r,R,P); face(trim,q,Q,S,s);
    face(trim,p,P,Q,q); face(trim,r,s,S,R);
  }
  function rail(p,q) {
    const dx = q[0]-p[0], dz = q[2]-p[2], length = Math.hypot(dx,dz);
    const n = Math.ceil(length/1.6);
    const at = (t,side,h) => [p[0]+dx*t+dz*side/length, p[1]+(q[1]-p[1])*t+h, p[2]+dz*t-dx*side/length];
    for (const h of [0.16,0.48,0.77,1.08]) {
      const w = h === 0.16 ? 0.065 : 0.032;
      const edge = t => [at(t,-w,h),at(t,w,h)];
      const depth = h === 0.16 ? 0.16 : 0.06;
      slab(edge(0),edge(1),depth,depth,trim);
    }
    for (let j = 0; j <= n; j++) {
      const t = j/n, u = 0.04/length;
      const edge = f => [at(f,-0.04,1.08),at(f,0.04,1.08)];
      slab(edge(t-u),edge(t+u),1.1,1.1,trim);
    }
  }
  function landing([x,z,dx,dz,back,forward], other) {
    const len = Math.hypot(dx,dz), ux = dx/len, uz = dz/len;
    const side = Math.sign((other[0]-x)*uz-(other[1]-z)*ux);
    const edge = (t,h) => [-half,half].map(v => [x+t*ux+v*uz*side,h,z+t*uz-v*ux*side]);
    const low = edge(-half,height), high = edge(half,height);
    slab(low,high,0.44);
    rail(low[0],high[0]);
    boxInto(posts,x,(height-0.4)/2,z,width*0.68,height-0.4,0.85,Math.atan2(ux,uz));
    for (const [start,dist] of [[low,-back],[high,forward]]) {
      if (!dist) { rail(...start); continue; }
      const end = edge(dist,foot);
      slab(start,end,0.32,0.1);
      for (let j = 0; j < 2; j++) rail(start[j],end[j]);
    }
    return [low[1],high[1]];
  }
  const first = landing(a,b), last = landing(b,a);
  slab(first,last,0.44);
  rail(first[0],last[0]); rail(first[1],last[1]);
}

// Complex plazas retain their surveyed outlines. Correct only approach
// elevations, keeping the upper deck and the buildings it meets in place.
function footbridgePlaza(key, arr) {
  const out = arr.slice();
  for (let i = 0; i < out.length; i += 3) {
    const x = out[i], y = out[i+1], z = out[i+2];
    let base, ground = 0.15;
    if (key === '-882.5,1363') { // 汐留駅前
      if (x < -915 || (x > -782 && z > 1390)) base = 0.4;
      else if (x > -740) { base = -1.2; ground = 0; }
    } else if (key === '-560.4,974.7') { // 銀座東八丁目
      base = z < 960 ? 2 : (z > 999 && x < -523 ? 1.4 : 0.2);
    } else if (key === '-139.3,-1247.7') { // 竜閑さくら橋
      ground = 0;
      base = z < -1344 ? 2.5 : x < -130 ? 0.6 : 1.7;
    }
    if (base === undefined || y >= 5) continue;
    out[i+1] = y <= base ? ground + Math.min(0,y-base+0.45) :
      ground + (y-base)*(5-ground)/(5-base);
  }
  return out;
}

function buildBridges(br, g, area) {
  const walking = {p:[],n:[]}, metal = {p:[],n:[]};
  const top = { p: [], n: [] }, side = { p: [], n: [] };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3();
  const put = (arr, o) => {
    for (let k = 0; k + 8 < arr.length; k += 9) {
      A.set(arr[k], arr[k + 1], arr[k + 2]); B.set(arr[k + 3], arr[k + 4], arr[k + 5]); C.set(arr[k + 6], arr[k + 7], arr[k + 8]);
      N.subVectors(B, A).cross(T.subVectors(C, A)); if (N.lengthSq() < 1e-8) continue; N.normalize();
      for (const P of [A, B, C]) { o.p.push(P.x, P.y, P.z); o.n.push(N.x, N.y, N.z); }
    }
  };
  // 橋脚(縦に長い面)は描かない: 高さの幅が 4m 以上で、横の幅より縦が長い三角形を落とす
  const noPier = (arr) => {
    const out = [];
    for (let k = 0; k + 8 < arr.length; k += 9) {
      const ys = [arr[k + 1], arr[k + 4], arr[k + 7]], xs = [arr[k], arr[k + 3], arr[k + 6]], zs = [arr[k + 2], arr[k + 5], arr[k + 8]];
      const dy = Math.max(...ys) - Math.min(...ys), dh = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
      if (dy > 4 && dy > dh * 0.5) continue;
      for (let q = 0; q < 9; q++) out.push(arr[k + q]);
    }
    return out;
  };
  // 走れる範囲の外にぽつんとある高架(どこにもつながっていない)は描かない
  // 範囲(+30m)の外へはみ出した部分は描かない(地図の端で宙に浮く高架をなくす)
  const nearArea = (x, z) => { if (!area) return true; if (pointIn(area, x, z)) return true; for (const [dx, dz] of [[30, 0], [-30, 0], [0, 30], [0, -30]]) if (pointIn(area, x + dx, z + dz)) return true; return false; };
  const clipArea = (arr) => { const out = []; for (let k = 0; k + 8 < arr.length; k += 9) { const cx = (arr[k] + arr[k + 3] + arr[k + 6]) / 3, cz = (arr[k + 2] + arr[k + 5] + arr[k + 8]) / 3; if (nearArea(cx, cz)) for (let q = 0; q < 9; q++) out.push(arr[k + q]); } return out; };
  const inArea = (b) => !area || b.fp.some((r) => r.some(([x, z]) => pointIn(area, x, z)));
  for (const b of br.bridges) {
    if (b.kind === 'pier') { put(b.top, side); continue; }   // 水の上のコンクリートの面
    if (!inArea(b)) continue;
    const key = b.fp[0][0].join(',');
    const layout = TOKYO_FOOTBRIDGES.get(key);
    if (layout) {
      const deck = [], trim = [];
      footbridgeGeometry(layout,deck,trim,metal);
      put(deck,walking); put(trim,metal);
    } else if (['-882.5,1363','-560.4,974.7','-139.3,-1247.7'].includes(key)) {
      put(footbridgePlaza(key,clipArea(noPier(b.top))),walking);
      put(footbridgePlaza(key,clipArea(noPier(b.side))),metal);
    } else {
      const solid = key === '-748.3,359.9';   // 数寄屋橋公園の北の高架: 下まで壁の造り。柱とみなして壁を落とさない(利用者の水色の線)
      put(clipArea(noPier(b.top)),top); put(clipArea(solid ? b.side : noPier(b.side)),side);
    }
  }
  for (const [o,color,name] of [[walking,0xc7cdd1,'footbridge-deck'],[metal,0xdce1e4,'footbridge-rails']]) {
    if (!o.p.length) continue;
    const mesh = solidMesh(o,new THREE.MeshLambertMaterial({color,side:THREE.DoubleSide}));
    mesh.name = name; g.add(mesh);
  }
  const m1 = solidMesh(top, new THREE.MeshLambertMaterial({ color: 0x5d6064, side: THREE.DoubleSide })); m1.name = 'shutoko-deck'; g.add(m1);
  const m2 = solidMesh(side, new THREE.MeshLambertMaterial({ color: CONCRETE, side: THREE.DoubleSide })); m2.name = 'shutoko'; g.add(m2);
}

// ---- 地形(江の島だけ): 2m の升目の高さ。読み込んだら TERRAIN に入れ、建物・木・道路を持ち上げる ----
let TERRAIN = null;
function makeTerrain(T) {
  const { x0, z0, c, w, h } = T, d = T.d;
  const at = (x, z) => {
    const fx = (x - x0) / c, fz = (z - z0) / c;
    if (fx < 0 || fz < 0 || fx >= w - 1 || fz >= h - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * w + i;
    return ((d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + w] * (1 - u) + d[k + w + 1] * u) * v) / 10;
  };
  const inBox = (x, z) => x >= x0 && z >= z0 && x <= x0 + (w - 1) * c && z <= z0 + (h - 1) * c;
  // 傾き(高さの差 / 距離)。急な所は入れないようにする
  const slope = (x, z) => Math.max(Math.abs(at(x + c, z) - at(x - c, z)), Math.abs(at(x, z + c) - at(x, z - c))) / (2 * c);
  return { at, inBox, slope, min: (pts) => Math.min(...pts.map(([x, z]) => at(x, z))), T };
}
function buildTerrainMesh(g) {
  // 16x16 升目ごとの小さなメッシュに分ける(車の真下を調べる時に、近くの小片だけを見るように)
  const { x0, z0, c, w, h, d } = TERRAIN.T, col = new THREE.Color(), out = [];
  const hv = (i, j) => d[j * w + i] / 10;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  const B = 16;
  for (let bj = 0; bj + 1 < h; bj += B) for (let bi = 0; bi + 1 < w; bi += B) {
    const P = [], C = [];
    const put = (i, j) => {
      const y = hv(i, j); P.push(x0 + i * c, y, z0 + j * c);
      if (y < 1.2) col.set(0xd8c9a3); else col.setHSL(0.24 + Math.min(0.06, y / 900), 0.32, 0.36 - Math.min(0.08, y / 600));
      C.push(col.r, col.g, col.b);
    };
    for (let j = bj; j < Math.min(bj + B, h - 1); j++) for (let i = bi; i < Math.min(bi + B, w - 1); i++) {
      if (Math.max(hv(i, j), hv(i + 1, j), hv(i, j + 1), hv(i + 1, j + 1)) < 0.05) continue;
      put(i, j); put(i, j + 1); put(i + 1, j); put(i + 1, j); put(i, j + 1); put(i + 1, j + 1);
    }
    if (!P.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, mat);
    m.matrixAutoUpdate = false; m.name = 'M06_Steel_Smoke'; m.userData.noLift = true; g.add(m); out.push(m);
  }
  return out;
}
// 島の上にある平らなもの(道路・白線・敷地など)の頂点を地形の高さだけ上げる
function liftToTerrain(g) {
  const { x0, z0, c, w, h } = TERRAIN.T, X1 = x0 + (w - 1) * c, Z1 = z0 + (h - 1) * c;
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.noLift) return;
    const pos = o.geometry.getAttribute('position'); if (!pos) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    if (bb.max.x < x0 || bb.min.x > X1 || bb.max.z < z0 || bb.min.z > Z1) return;
    let changed = false;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k), y = TERRAIN.at(x, z);
      if (y > 0) { pos.setY(k, pos.getY(k) + y + 0.02); changed = true; }
    }
    if (changed) { pos.needsUpdate = true; o.geometry.computeBoundingSphere(); }
  });
}

// ---- 江の島シーキャンドル: 下が細く上へ広がる白い塔(格子の窓)、上に展望台と灯台 ----
function buildSeaCandle(g, pts, gy) {
  let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; } cx /= pts.length; cz /= pts.length;
  // 塔の形(半径, 高さ)。下から上へ
  const prof = [[2.6, 0], [2.9, 6], [3.5, 16], [4.2, 26], [4.8, 34], [5.1, 39], [5.0, 41], [4.4, 42.5], [3.9, 43], [3.9, 47], [3.2, 48], [2.6, 48.5], [2.6, 52], [1.8, 53], [0.01, 53.4]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 36);
  // 白い太い格子(縦 10 本・横 13 段)と、そのすき間の青みがかったガラス
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#c3cbd1'; x.fillRect(0, 0, 512, 512);                 // ガラス(明るいグレー)
  x.fillStyle = 'rgba(255,255,255,0.18)'; for (let j = 0; j < 13; j++) x.fillRect(0, j * 512 / 13 + 8, 512, 10);
  x.fillStyle = '#f6f6f3';
  for (let i = 0; i < 10; i++) x.fillRect(i * 512 / 10, 0, 14, 512);    // 縦の柱
  for (let j = 0; j < 13; j++) x.fillRect(0, j * 512 / 13, 512, 9);     // 横の梁
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  m.position.set(cx, gy, cz); m.updateMatrix(); m.matrixAutoUpdate = false; m.userData.noLift = true; m.name = 'sea-candle';
  g.add(m);
}

// ---- 遠くの山並み(湘南: 富士山・丹沢・箱根・伊豆): カメラのまわり遠くに立てた2次元の絵。近づいても大きさは変わらない ----
// 方位(北=0°、時計回り)と見上げる角度で描く。富士山は西北西(約290°)
function makeMountainPanorama() {
  const A0 = 215, A1 = 355, R = 4300, W = 4096, H = 512, TOP = 5.0;   // 横: 方位 A0〜A1、縦: 地平線から TOP 度まで
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = (deg) => (deg - A0) / (A1 - A0) * W, Y = (elev) => H * (1 - elev / TOP);
  const ridge = (pts, color) => {   // pts: [方位, 見上げる角度]
    g.beginPath(); g.moveTo(X(pts[0][0]), H);
    for (const [a, e] of pts) g.lineTo(X(a), Y(e));
    g.lineTo(X(pts[pts.length - 1][0]), H); g.closePath();
    const haze=g.createLinearGradient(0,Y(2.8),0,H);
    haze.addColorStop(0,color); haze.addColorStop(.72,color); haze.addColorStop(1,'#b6c4bf');
    g.fillStyle=haze; g.fill();
  };
  // Smooth the skyline in azimuth. The former independent noise bands
  // jumped at 248 degrees, particularly visible against the sea.
  const ridgeLine=(anchors,roughness)=>{
    const out=[];
    for(let i=1;i<anchors.length;i++){
      const [a,h]=anchors[i-1],[b,k]=anchors[i];
      const n=Math.ceil((b-a)*10);
      for(let j=0;j<n;j++){
        const t=j/n,x=a+(b-a)*t;
        const detail=roughness*(.58*Math.sin(x*2.1)+.27*Math.sin(x*4.7)+.15*Math.cos(x*9.3));
        out.push([x,1.3*(h+(k-h)*t*t*(3-2*t)+detail)]);
      }
    }
    out.push([anchors.at(-1)[0],anchors.at(-1)[1]*1.3]);
    return out;
  };
  const shapes = [
    [ridgeLine([[A0,.2],[224,1],[229,.76],[234,1.1],[241,.84],[245,.69],[250,1.21],
      [254,1.29],[258,1.55],[261,1.45],[264,1.7],[267,1.4],[272,.7]],.085),'#a6b7b3'],
    [ridgeLine([[280,.5],[286,1.1],[291,1.8],[295,1.58],[302,2.25],[305,2.05],[308,2.3],
      [311,2.1],[317,1.47],[321,1.6],[326,1],[334,.6],[345,.4],[A1,.3]],.1),'#9eafaa'],
    // 富士山は裾を長く引き、頂上だけ少し平らにする
    [[[262,.78],[266,1.12],[269,1.56],[271,2.04],[273,2.72],[275.4,3.72],[276.5,3.73],
      [279,2.68],[281,2.02],[284,1.44],[287,1.07],[290,.78]],'#97a9a6'],
    [ridgeLine([[A0,.15],[228,.38],[237,.29],[245,.49],[252,.36],[258,.53],[265,.34],
      [274,.48],[282,.39],[290,.74],[299,.55],[312,.84],[330,.61],[345,.73],[A1,.25]],.065),'#849b90'],
  ];
  // 左右の端はぼかして消す(ぶつ切りにしない)。地平線の白い霞の帯は描かない
  const fade = (gc) => {
    gc.globalCompositeOperation = 'destination-in';
    const gr = gc.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.12, 'rgba(0,0,0,1)'); gr.addColorStop(0.88, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    gc.fillStyle = gr; gc.fillRect(0, 0, W, H); gc.globalCompositeOperation = 'source-over';
  };
  for (const [pts, color] of shapes) ridge(pts, color);
  fade(g);
  // 夜: 暗いグレー一色(光らない)
  const cn = document.createElement('canvas'); cn.width = W; cn.height = H;
  const gn = cn.getContext('2d');
  for (const [pts] of shapes) { gn.beginPath(); gn.moveTo(X(pts[0][0]), H); for (const [a, e] of pts) gn.lineTo(X(a), Y(e)); gn.lineTo(X(pts[pts.length - 1][0]), H); gn.closePath(); gn.fillStyle = '#2a2d31'; gn.fill(); }
  fade(gn);
  const texNight = new THREE.CanvasTexture(cn); texNight.colorSpace = THREE.SRGBColorSpace;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  // 円柱の一部(カメラが中心)
  const P = [], U = [], n = 64, y0 = -Math.tan(0.2 * Math.PI / 180) * R, y1 = Math.tan(TOP * Math.PI / 180) * R;
  for (let k = 0; k < n; k++) {
    const a = (A0 + (A1 - A0) * k / n) * Math.PI / 180, b = (A0 + (A1 - A0) * (k + 1) / n) * Math.PI / 180;
    const ax = Math.sin(a) * R, az = -Math.cos(a) * R, bx = Math.sin(b) * R, bz = -Math.cos(b) * R, ua = k / n, ub = (k + 1) / n;
    P.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    U.push(ua, 0, ub, 0, ub, 1, ua, 0, ub, 1, ua, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  m.renderOrder = -1.9; m.frustumCulled = false; m.name = 'mountains'; m.userData.noLift = true;
  m.userData.setNight = (on) => { m.material.map = on ? texNight : tex; m.material.needsUpdate = true; };
  return m;
}

const SMALL_AREA = 150;
const WHITE_COLORS = [0xf2f1ec, 0xeeece6, 0xe9e7e0, 0xf4f3ef, 0xe3e2dd];
// 小さい建物の色: 黄土色・グレー・白っぽいグレー・赤茶
const SMALL_COLORS = [0xb59a68, 0xa8925f, 0x8f9194, 0x9a9c9e, 0xc9c9c4, 0xd6d4ce, 0x8a5a44, 0x7b4f3d];   // これより小さい建物(m²)は出入口・小屋などの構築物とみなす
// 湘南の小さな建物(一戸建て・小規模ビル): 窓・入口の模様なしで、白いグレー・白・薄い茶色のどれか一色
const SHONAN_SMALL_COLORS = [0xd3d4d0, 0xf1f0eb, 0xcdb89c];
// TOKYO の小さな建物: 白・薄いグレー・茶色
const TOKYO_SMALL_COLORS = [0xf1f0eb, 0xc9cac7, 0xa07f60];
// 低い建物の窓(絵は使わずシェーダーで描く)。壁を 4m 前後の区画に分け、
// 1階: 地面からの大きなガラス(ショーウインドウ・入口。区画ごとに中の仕切りや扉の横枠を変える)、2階より上: 階ごとに大きな窓
function shopWindowMat() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 });   // 夜は emissiveIntensity を上げる(窓の明かり)
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 wl; varying vec2 vWU; flat varying vec3 vWL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWU = uv; vWL = wl;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWU; flat varying vec3 vWL;\nfloat glassLit = 0.0;\nfloat wh(float n) { return fract(sin(n * 91.7 + vWL.x * 13.1) * 43758.5); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float L = vWL.x, H = vWL.y, u = vWU.x, y = vWU.y;
          if (L > 2.2) {
            // 1 面の 1 列に 1 つか 2 つまで。大きめ
            // 1階建て: 入口 1 + 窓 1(短い壁はどちらか 1 つ)。2階以上: 1階は入口 1 つ、上の階は窓 2 つ(短い壁は 1 つ)
            bool one = H < 5.5;
            vec3 glass = mix(vec3(0.16, 0.21, 0.25), vec3(0.42, 0.50, 0.56), smoothstep(0.0, 1.0, mod(y, 3.0) / 3.0));
            vec3 frame = vec3(0.30, 0.31, 0.32);
            if (y < 2.6) {
              float nb = one && L >= 6.0 ? 2.0 : 1.0, bw = L / nb, k = floor(u / bw), x = u - k * bw, cx = abs(x - bw * 0.5);
              bool door = nb > 1.5 ? (k == floor(wh(1.0) * 2.0)) : (!one || wh(2.0) < 0.5);
              float hw = door ? min(1.0, bw * 0.5 - 0.4) : min(1.6, bw * 0.5 - 0.4);   // 入口 幅 2m、窓(ショーウインドウ) 幅 3.2m
              float top = door ? 2.4 : 2.3;
              if (cx < hw && y < top) {
                vec3 c = glass;
                if (y > top - 0.1 || cx > hw - 0.08) c = frame;                       // 外枠
                else if (door && cx < 0.04) c = frame;                                 // 両開きの合わせ目
                else if (door && y > 2.0 && y < 2.07) c = frame;                       // 入口の上の横枠
                else if (!door && y < 0.15) c = frame;                                 // ショーウインドウの下枠(地面に接する)
                else glassLit = 1.0;
                diffuseColor.rgb = c;
              }
            }
            // 1階と2階の間の帯(看板のような少し濃い色)
            else if (y > 2.9 && y < 3.3 && !one) diffuseColor.rgb *= 0.85;
            // 2階より上: 階ごと(3m)に窓 2 つ(短い壁は 1 つ)。屋上の近くは窓にしない
            if (y > 3.0 && !one) {
              float nb = L >= 6.0 ? 2.0 : 1.0, bw = L / nb, k = floor(u / bw), x = u - k * bw, cx = abs(x - bw * 0.5);
              float b0 = 3.0 + floor((y - 3.0) / 3.0) * 3.0, y0 = b0 + 0.8, y1 = b0 + 2.4, hw = min(1.2, bw * 0.5 - 0.5);
              if (y1 < H - 0.4 && y > y0 && y < y1 && cx < hw) {
                vec3 c = glass * 0.95;
                if (y > y1 - 0.07 || y < y0 + 0.07 || cx > hw - 0.07 || cx < 0.035) c = frame; else glassLit = 1.0;
                diffuseColor.rgb = c;
              }
            }
          }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vec3(1.0, 0.86, 0.62) * glassLit * vWL.z;');   // 明かりは 1 面のガラスだけ
  };
  return mat;
}
function buildBuildings(data, g, wallMats, roofMat, opts = {}) {
  const walls = STYLES.map(() => ({ p: [], u: [], c: [], n: [], f: [], r: [] }));
  const plain = { p: [], u: [], c: [], n: [], f: [], r: [] };   // 小さい構築物: 窓なしのグレー一色
  const shop = { p: [], u: [], c: [], n: [], f: [], r: [], w: [] };   // 湘南: 海側・幹線道路沿いの窓なしだった建物。大きな窓、1階は地面までのガラス(入口・ショーウインドウ)
  const roofShapes = [];
  data.buildings.forEach((b, i) => {
    const R = seeded((b.n ?? i) * 131 + 17);   // n: 建物を減らす前の番号(壁や窓の柄が変わらないように)
    const pts = b.p; let a = 0;
    for (let k = 0; k < pts.length; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[(k + 1) % pts.length]; a += x0 * z1 - x1 * z0; }
    const area = Math.abs(a) / 2;
    // 高さが分からない建物: 小さいもの(出入口・小屋・住宅)は低く
    let h = b.h ?? (area < 400 ? 4 + R() * 5 : Math.min(70, 10 + Math.sqrt(area) * 0.9 * (0.6 + R() * 0.8)));
    h = Math.max(4, h);
    if (opts.groundAt) b.coastHeight = h;
    const lk = b.look;
    let gy = TERRAIN ? TERRAIN.min(pts) : 0;
    if (opts.groundAt && gy <= 0.01) gy = Math.min(gy, ...pts.map(([x, z]) => opts.groundAt(x, z)));   // 江の島: 地面の高さ。湘南: 砂浜の上は 2m 下
    if (lk && lk.special === 'seacandle') { buildSeaCandle(g, pts, gy); return; }
    let style = h > 50 ? [0, 0, 1, 2, 4][Math.floor(R() * 5)] : [1, 1, 3, 4, 0][Math.floor(R() * 5)];
    const base = style === 2 ? GLASS_COLORS[Math.floor(R() * GLASS_COLORS.length)] : WALL_COLORS[Math.floor(R() * WALL_COLORS.length)];
    if (lk && lk.style != null) style = lk.style;
    const small = area < SMALL_AREA && !lk;
    let wallHex = small ? SMALL_COLORS[Math.floor(R() * SMALL_COLORS.length)] : (lk?.wall ?? base);
    if (b.white && !lk && R() < 0.65) wallHex = WHITE_COLORS[Math.floor(R() * WHITE_COLORS.length)];   // 湘南: 海沿い・幹線道路沿い・江の島は白多め
    if (b.grey) wallHex = 0xb9bcbf;   // 指定のグレーのビル
    const plainSmall = b.plain || (!!opts.smallColors && !lk && !b.grey && area < 400 && h <= 13);   // plain: 指定の窓なしの建物
    if (plainSmall) wallHex = b.plain || b.conbini ? 0xf1f0eb : opts.smallColors[Math.floor(R() * opts.smallColors.length)];
    const isShop = plainSmall && !b.plain && (b.white || b.conbini) && !!opts.smallColors;   // 窓なしだった海側・幹線道路沿いの建物(1階〜3階以上)
    const col = new THREE.Color(wallHex), S = STYLES[style], W = isShop ? shop : plainSmall ? plain : walls[style];
    // 高さで色を分ける帯: [下, 上, 色, 1階の出入口を描くか]
    const bands = lk
      ? [[0, lk.base ? lk.baseH : 0, new THREE.Color(lk.base ?? 0), 0], [lk.base ? lk.baseH : 0, lk.top ? h - lk.topH : h, col, 0], [lk.top ? h - lk.topH : h, h, new THREE.Color(lk.top ?? 0), 0]].filter((x) => x[1] > x[0])
      : [[0, h, col, 1]];
    if (b.y0) { bands.length = 0; bands.push([b.y0, h, col, 0]); }   // 道路の上にかかる建物(駅舎・通路など): 下の端 y0 から上だけ
    // コンビニ(ファミリーマート風): 白い壁、上に緑・白・青の帯。1階はガラスの出入口
    if (b.conbini) { const W0 = new THREE.Color(0xf4f4f2); bands.length = 0; bands.push([0, h - 1.0, W0, 1], [h - 1.0, h - 0.55, new THREE.Color(0x0a9a4a), 0], [h - 0.55, h - 0.45, W0, 0], [h - 0.45, h - 0.2, new THREE.Color(0x1d63c4), 0], [h - 0.2, h, W0, 0]); }
    const litR = 1 + Math.floor(R() * 900) + 0.1 + R() * 0.1;   // 夜の窓: 整数部は種、小数部は点いている割合(1〜2割)
    const ccw = a > 0;      // x-z 平面での向き
    // 窓のある小さい建物: 夜に明かりがつくのは 1 面だけ(窓のある長さ 2.2m 超の外壁から 1 つ)
    let litEdge = -1;
    if (isShop) { const long = pts.map((p, k) => k).filter((k) => { const [x0, z0] = pts[k], [x1, z1] = pts[(k + 1) % pts.length]; return Math.hypot(x1 - x0, z1 - z0) > 2.2; }); if (long.length) litEdge = long[Math.floor(seeded(i * 7 + 3)() * long.length)]; }
    const wall = (ring) => {
      let s = 0;
      for (let k = 0; k < ring.length; k++) {
        const [x0, z0] = ring[k], [x1, z1] = ring[(k + 1) % ring.length], len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.05) continue;
        let nx = (z1 - z0) / len, nz = -(x1 - x0) / len; if (ccw) { nx = -nx; nz = -nz; }
        const u0 = s / S.tileW, u1 = (s + len) / S.tileW;
        for (const [ya, yb, bc, sf] of bands) {
          const va = ya / S.tileH, vb = yb / S.tileH;
          if (W === shop && ccw) {   // 片面の材質: 三角形の表を外へ向ける(逆回りの建物は頂点の順を入れ替える)
            W.p.push(x0, ya + gy, z0, x1, yb + gy, z1, x1, ya + gy, z1, x0, ya + gy, z0, x0, yb + gy, z0, x1, yb + gy, z1);
            W.u.push(0, ya, len, yb, len, ya, 0, ya, 0, yb, len, yb);
          } else W.p.push(x0, ya + gy, z0, x1, ya + gy, z1, x1, yb + gy, z1, x0, ya + gy, z0, x1, yb + gy, z1, x0, yb + gy, z0);
          if (W === shop) { if (!ccw) W.u.push(0, ya, len, ya, len, yb, 0, ya, len, yb, 0, yb); const on = ring === pts && k === litEdge ? 1 : 0; for (let q = 0; q < 6; q++) W.w.push(len, h, on); }   // 窓の絵: u = 壁に沿った m、v = 地面からの m
          else W.u.push(u0, va, u1, va, u1, vb, u0, va, u1, vb, u0, vb);
          for (let q = 0; q < 6; q++) { W.c.push(bc.r, bc.g, bc.b); W.n.push(nx, 0, nz); W.f.push(sf); W.r.push(litR); }
        }
        s += len;
      }
    };
    wall(pts); (b.holes || []).forEach(wall);
    roofShapes.push({ o: pts, h: b.holes || [], y: h + gy, col: col.clone().multiplyScalar(0.72) });
    if (b.y0) roofShapes.push({ o: pts, h: b.holes || [], y: b.y0 + gy, col: col.clone().multiplyScalar(0.5) });   // 下の面
  });
  const mk = (o, mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    geo.setAttribute('sf', new THREE.Float32BufferAttribute(o.f, 1));
    if (o.r) geo.setAttribute('lr', new THREE.Float32BufferAttribute(o.r, 1));
    const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.userData.noLift = true; return m;
  };
  walls.forEach((w, i) => { if (w.p.length) g.add(mk(w, wallMats[i])); });
  if (plain.p.length) g.add(mk(plain, roofMat));
  if (shop.p.length) { const m = mk(shop, opts.shopMat || shopWindowMat()); m.geometry.setAttribute('wl', new THREE.Float32BufferAttribute(shop.w, 3)); m.name = 'shop-buildings'; g.add(m); }
  // 屋上: 形ごとに作って1つにまとめる
  const P = [], C = [];
  for (const r of roofShapes) {
    const sh = new THREE.Shape(r.o.map(([x, z]) => new THREE.Vector2(x, -z)));
    r.h.forEach((hh) => sh.holes.push(new THREE.Path(hh.map(([x, z]) => new THREE.Vector2(x, -z)))));
    const sg = new THREE.ShapeGeometry(sh); sg.rotateX(-Math.PI / 2);
    const pos = sg.getAttribute('position'), idx = sg.index ? sg.index.array : null, n = idx ? idx.length : pos.count;
    for (let k = 0; k < n; k++) { const v = idx ? idx[k] : k; P.push(pos.getX(v), r.y, pos.getZ(v)); C.push(r.col.r, r.col.g, r.col.b); }
    sg.dispose();
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  rg.computeVertexNormals();
  const rm = new THREE.Mesh(rg, roofMat); rm.matrixAutoUpdate = false; rm.userData.noLift = true; g.add(rm);
}

// ---- 濠と川: 地面より下げて、岸に壁 ----
// 地面は1枚の板なので、水の所に「穴」をあける代わりに、
//  1) 水面と岸の壁を先に描き、2) 水の形を地面の高さに「見えない板」で描いて奥行きだけ書き込み、
//  3) そのあと地面を描く(見えない板より奥なので水の所には描かれない)。
const MOAT_DEPTH = 3, RIVER_DEPTH = 5, SEA_DEPTH = 0.8;
const SAND = 0xd8c9a3, SEA = 0x3d6b66;   // 海は川と同じ色
const STONE = 0xa39a88, RIVER_WALL = 0x6c6e70;
function buildWater(data, g, wallsOnly = false) {
  const sets = [
    { rings: data.water.filter((w) => w.moat), lines: [], d: MOAT_DEPTH, wall: STONE },
    { rings: data.water.filter((w) => !w.moat && !w.sea), lines: data.rivers || [], d: RIVER_DEPTH, wall: RIVER_WALL },
    { rings: data.water.filter((w) => w.sea), lines: [], d: SEA_DEPTH, wall: SAND, color: SEA },
  ];
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  if (data.pillars && !wallsOnly) {   // TOKYO: 岸の壁のない所のすき間から空が見えないように、水の底より下に大きな水面を 1 枚敷く
    // data.dry(tools/tokyo_tidy/onewall.py): 首都高の掘割。板より深い道が水に沈んで見えるので、そこは切り抜く
    const [x0, z0, x1, z1] = data.bounds, dry = data.dry || [], big = { o: [[x0 - 300, z0 - 300], [x1 + 300, z0 - 300], [x1 + 300, z1 + 300], [x0 - 300, z1 + 300]], h: dry.map((d) => d.o) };
    const m = polyFill([big, ...dry.flatMap((d) => d.h.map((o) => ({ o, h: [] })))], -RIVER_DEPTH - .08, WATER); cityWater(m.material); m.material.polygonOffset = false; m.renderOrder = -1.9; m.userData.noLift = true; m.name = 'water-under'; g.add(m);
  }
  const inAnyWater = (x, z) => data.water.some((w) => pointIn(w.o, x, z) && !(w.h || []).some((h) => pointIn(h, x, z)));
  for (const s of sets) {
    const wall = { p: [], n: [] };
    const quad = (ax, az, bx, bz) => {
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) return;
      const nx = (bz - az) / L, nz = -(bx - ax) / L, y0 = -s.d, y1 = 0.02;
      wall.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
      for (let q = 0; q < 6; q++) wall.n.push(nx, 0, nz);
    };
    // 海の中・海との境目に川の岸の壁を立てない(海に浮く柵に見えるので)
    const seaR = data.water.filter((w) => w.sea);
    const inSea = (x, z) => seaR.some((w) => pointIn(w.o, x, z) && !(w.h || []).some((h) => pointIn(h, x, z)));
    const nearSea = (ax, az, bx, bz) => {
      if (s.color === SEA || !seaR.length) return false;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L * 3, nz = -(bx - ax) / L * 3;
      return inSea(mx, mz) || inSea(mx + nx, mz + nz) || inSea(mx - nx, mz - nz);
    };
    // 両側が水の所(水どうしの境目)にも壁を立てない
    const onRiverLine = (x, z) => (data.rivers || []).some((rv) => {
      for (let i = 0; i + 1 < rv.pts.length; i++) {
        const [ax, az] = rv.pts[i], [bx, bz] = rv.pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        if ((ax + dx * u - x) ** 2 + (az + dz * u - z) ** 2 < (rv.w / 2) ** 2) return true;
      }
      return false;
    });
    const wet = (x, z) => inAnyWater(x, z) || onRiverLine(x, z);
    const between = (ax, az, bx, bz) => {
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L * 1.5, nz = -(bx - ax) / L * 1.5;
      return wet(mx + nx, mz + nz) && wet(mx - nx, mz - nz);
    };
    const ringWall = (r) => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (!nearSea(a[0], a[1], b[0], b[1]) && !between(a[0], a[1], b[0], b[1])) quad(a[0], a[1], b[0], b[1]); } };
    for (const w of s.rings) { ringWall(w.o); (w.h || []).forEach(ringWall); }
    const floor = [], mask = [];
    for (const rv of s.lines) {
      const bed = data.pillars ? [] : floor;   // TOKYO: 水面は下に敷いた 1 枚(water-under)で足りる。重ねると、ふちが細い線になって見える
      ribbon(rv.pts, rv.w, -s.d, bed); ribbon(rv.pts, rv.w, 0, mask);
      for (let i = 1; i + 1 < rv.pts.length; i++) { disc(rv.pts[i][0], rv.pts[i][1], rv.w / 2, -s.d, bed); disc(rv.pts[i][0], rv.pts[i][1], rv.w / 2, 0, mask); }
      // 岸の壁: 面で描いた川(や濠)の中に入る所は作らない
      for (const sd of [-1, 1]) {
        const e = offset(rv.pts, sd * rv.w / 2);
        for (let i = 0; i + 1 < e.length; i++) {
          const mx = (e[i][0] + e[i + 1][0]) / 2, mz = (e[i][1] + e[i + 1][1]) / 2;
          if (inAnyWater(mx, mz) || nearSea(e[i][0], e[i][1], e[i + 1][0], e[i + 1][1]) || between(e[i][0], e[i][1], e[i + 1][0], e[i + 1][1])) continue;
          quad(e[i][0], e[i][1], e[i + 1][0], e[i + 1][1]);
        }
      }
    }
    const add = (m, order) => { m.renderOrder = order; m.userData.noLift = true; g.add(m); };
    if (!wallsOnly && s.rings.length) {
      const face = polyFill(s.rings, -s.d, s.color ?? WATER); if (data.pillars) { cityWater(face.material, s.d === MOAT_DEPTH ? 1 : 0); } add(face, -1.8);
      const mk = polyFill(s.rings, 0, WATER); mk.material = maskMat; add(mk, -1.6);
    }
    if (!wallsOnly && mask.length) {
      if (floor.length) add(flatMesh(floor, WATER), -1.8);
      const mk = flatMesh(mask, WATER); mk.material = maskMat; add(mk, -1.6);
    }
    if (wall.p.length) { const m = new THREE.MeshLambertMaterial({ color: s.wall, side: THREE.DoubleSide }); if (data.pillars) bankWall(m, s.d === MOAT_DEPTH); add(solidMesh(wall, m), -1.8); }
  }
}

// ---- 皇居の奥などの森: 木を1本ずつではなく、こんもりした大きな塊をいくつか ----
function buildForests(data, g) {
  const area = data.area;
  const inWater = (x, z) => data.water.some((w) => pointIn(w.o, x, z));
  // 走れる範囲の外にある建物(皇居の中など)のまわりには森を置かない
  const bg = new Map();
  for (const b of data.buildings) {
    const [x, z] = b.p[0]; if (area && pointIn(area, x, z)) continue;
    for (const [px, pz] of b.p) { const k = Math.floor(px / 20) + ',' + Math.floor(pz / 20); if (!bg.has(k)) bg.set(k, []); bg.get(k).push([px, pz]); }
  }
  const nearBld = (x, z, r) => {
    for (let gx = Math.floor((x - r) / 20); gx <= Math.floor((x + r) / 20); gx++) for (let gz = Math.floor((z - r) / 20); gz <= Math.floor((z + r) / 20); gz++)
      for (const [px, pz] of bg.get(gx + ',' + gz) || []) if ((px - x) ** 2 + (pz - z) ** 2 < r * r) return true;
    return false;
  };
  const geo0 = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  const P0 = geo0.getAttribute('position').array;
  let n = 0;
  const regions = data.parks.slice();
  if (data.palace && data.palace.length > 3) regions.push({ o: data.palace, h: [] });   // 皇居の中も森に
  for (const pk of regions) {
    const o = pk.o;
    let a = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < o.length; k++) {
      const [ax, az] = o[k], [bx, bz] = o[(k + 1) % o.length]; a += ax * bz - bx * az;
      x0 = Math.min(x0, ax); z0 = Math.min(z0, az); x1 = Math.max(x1, ax); z1 = Math.max(z1, az);
    }
    if (Math.abs(a) / 2 < 15000) continue;                    // 大きな緑地だけ
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (area && pointIn(area, cx, cz)) continue;              // 走れる範囲の公園(日比谷公園など)は芝生のまま
    const R = seeded(Math.round(cx * 7 + cz * 13)), pos = [], col = [];
    const c = new THREE.Color();
    for (let x = x0 + 12; x < x1; x += 26) for (let z = z0 + 12; z < z1; z += 26) {
      const px = x + (R() - 0.5) * 14, pz = z + (R() - 0.5) * 14;
      if (!pointIn(o, px, pz) || inWater(px, pz) || (area && pointIn(area, px, pz))) continue;
      const r = 15 + R() * 9, h = 9 + R() * 7;
      if (nearBld(px, pz, r + 3)) continue;
      c.setHSL(0.27 + R() * 0.05, 0.42, 0.22 + R() * 0.08);
      for (let k = 0; k < P0.length; k += 3) {
        pos.push(px + P0[k] * r, Math.max(0, h * 0.55 + P0[k + 1] * h * 0.75), pz + P0[k + 2] * r);
        col.push(c.r, c.g, c.b);
      }
    }
    if (!pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    m.matrixAutoUpdate = false; m.name = 'forest'; g.add(m); n++;
  }
  document.body.dataset.osmForests = String(n);
}

// ---- 敷地(ビルのまわりの空き地): いくつかの色の舗装を混ぜる ----
const LOT_COLORS = [0x6e7073, 0x7c7e80, 0x8f8a80, 0xa59a86, 0x9c8a74, 0x8a6e5c, 0xb3aea4, 0x797670, 0x9fa3a6];
function buildLots(data, g) {
  const groups = LOT_COLORS.map(() => []);
  (data.lots || []).forEach((L) => {
    let cx = 0, cz = 0; for (const [x, z] of L.o) { cx += x; cz += z; }
    const R = seeded(Math.round(cx / L.o.length * 7 + cz / L.o.length * 3));
    groups[Math.floor(R() * LOT_COLORS.length)].push(L);
  });
  const tones = data.pillars ? [0x6e7073, 0x7c7e80, 0x86847f, 0x8e8a82, 0x7f7c76, 0x77716b, 0x96938c, 0x797670, 0x85888a] : LOT_COLORS;   // TOKYO: 舗装らしい灰色にそろえる
  groups.forEach((list, i) => { if (list.length) g.add(polyFill(list, 0.008, tones[i])); });
}

// ---- 工事中の敷地: 白い仮囲い、建設中のビル(柱と床の骨組み)、タワークレーン ----
function buildSites(data, g, townMat = null) {
  const TW = townMat ? new Walls() : null;
  const wall = { p: [], n: [] }, steel = { p: [], n: [] }, slab = { p: [], n: [] }, crane = { p: [], n: [] }, ground = [];
  for (const s of data.sites || []) {
    const o = s.o;
    let A = 0, cx = 0, cz = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < o.length; k++) {
      const [ax, az] = o[k], [bx, bz] = o[(k + 1) % o.length], c = ax * bz - bx * az;
      A += c; cx += (ax + bx) * c; cz += (az + bz) * c;
      x0 = Math.min(x0, ax); z0 = Math.min(z0, az); x1 = Math.max(x1, ax); z1 = Math.max(z1, az);
      // 仮囲い(白い壁 3m)
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.1) continue;
      boxInto(wall, (ax + bx) / 2, 1.5, (az + bz) / 2, 0.15, 3, L + 0.15, Math.atan2(bx - ax, bz - az));
    }
    const area = Math.abs(A) / 2; if (area < 1) continue;
    cx /= 3 * A; cz /= 3 * A;
    ground.push({ o, h: [] });
    if (area < 1500) continue;            // 小さい工事は囲いだけ
    const R = seeded(Math.round(cx * 13 + cz * 7));
    // 建設中のビル: 敷地の中に入る格子状の柱、3.8m ごとの床。上の方ほど柱だけ
    const side = Math.min(Math.sqrt(area) * 0.55, 60), floors = 4 + Math.floor(R() * Math.min(20, area / 600)), done = Math.floor(floors * (0.5 + R() * 0.3));
    const step = 7.2, n = Math.max(2, Math.round(side / step));
    // 骨組みの向き: いちばん近い道と平行(斜めに置かない)
    let best = Infinity, ra = 0;
    for (const r of data.roads || []) for (let k = 0; k + 1 < r.pts.length; k++) {
      const [ax, az] = r.pts[k], [qx, qz] = r.pts[k + 1], dx = qx - ax, dz = qz - az, L2 = dx * dx + dz * dz; if (L2 < 1) continue;
      const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / L2)), d = Math.hypot(ax + dx * t - cx, az + dz * t - cz);
      if (d < best) { best = d; ra = Math.atan2(dx, dz); }
    }
    const ezx = Math.sin(ra), ezz = Math.cos(ra), exx = Math.cos(ra), exz = -Math.sin(ra);
    const P = (u, v) => [cx + exx * (u - (n * step) / 2) + ezx * (v - (n * step) / 2), cz + exz * (u - (n * step) / 2) + ezz * (v - (n * step) / 2)];
    const inside = (x, z) => pointIn(o, x, z);
    if (TW) {   // TOKYO: 骨組みは上の 2 階だけ。下は防音シートで囲った建設中のビル
      const has = (i, j) => i >= 0 && j >= 0 && i < n && j < n && inside(...P((i + .5) * step, (j + .5) * step)), high = Math.max(2, floors - 2) * 3.8, seed = Math.floor(R() * 900) + 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (has(i, j)) for (const [di, dj, a, b] of [[-1, 0, [0, 1], [0, 0]], [1, 0, [1, 0], [1, 1]], [0, -1, [0, 0], [1, 0]], [0, 1, [1, 1], [0, 1]]]) {
        if (has(i + di, j + dj)) continue; const [ax, az] = P((i + a[0]) * step, (j + a[1]) * step), [bx, bz] = P((i + b[0]) * step, (j + b[1]) * step), nx = exx * di + ezx * dj, nz = exz * di + ezz * dj, u = di ? j : i;
        TW.quad(TW.at(ax, az), ax, az, bx, bz, 0, high, nx, nz, 0xb9bfbd, n * step, high, 36, seed, u * step, (u + 1) * step);
        boxInto(steel, ax, high + 3.6, az, .5, 7.2, .5, ra); for (const y of [3.8, 7.4]) boxInto(steel, (ax + bx) / 2, high + y, (az + bz) / 2, .35, .4, step, Math.atan2(bx - ax, bz - az));
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (has(i, j)) { const [x, z] = P((i + .5) * step, (j + .5) * step); boxInto(slab, x, high, z, step, .3, step, ra); }
    }
    if (!TW) for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const [x, z] = P(i * step, j * step); if (!inside(x, z)) continue;
      boxInto(steel, x, floors * 3.8 / 2, z, 0.6, floors * 3.8, 0.6, ra);
    }
    if (!TW) for (let f = 1; f <= floors; f++) {
      const y = f * 3.8;
      for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) {
        const A1 = P(i * step, j * step), A2 = P(i * step, (j + 1) * step);
        if (inside(...A1) && inside(...A2)) { const [x, z] = P(i * step, (j + 0.5) * step); boxInto(steel, x, y, z, 0.4, 0.5, step, ra); }
        const B1 = P(j * step, i * step), B2 = P((j + 1) * step, i * step);
        if (inside(...B1) && inside(...B2)) { const [x, z] = P((j + 0.5) * step, i * step); boxInto(steel, x, y, z, step, 0.5, 0.4, ra); }
      }
      if (f <= done) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const [x, z] = P((i + 0.5) * step, (j + 0.5) * step);
        if (inside(x, z)) boxInto(slab, x, y, z, step, 0.3, step, ra);
      }
    }
    // タワークレーン: マスト、運転室、長いジブとカウンタージブ
    const cu = n * step * (0.3 + R() * 0.4), cv = n * step * (0.3 + R() * 0.4), [mx, mz] = P(cu, cv), top = floors * 3.8 + 22, ang = R() * Math.PI * 2;
    const ux = Math.sin(ang), uz = Math.cos(ang), jl = Math.min(55, side + 15);
    boxInto(crane, mx, top / 2, mz, 2, top, 2);
    boxInto(crane, mx, top + 1.5, mz, 3, 3, 3);
    boxInto(crane, mx + ux * jl / 2, top + 3.5, mz + uz * jl / 2, 1.4, 1.4, jl, ang);
    boxInto(crane, mx - ux * 8, top + 3.5, mz - uz * 8, 1.4, 1.4, 16, ang);
    boxInto(crane, mx - ux * 13, top + 2, mz - uz * 13, 3, 3, 4, ang);   // おもり
    boxInto(crane, mx, top + 8, mz, 0.8, 9, 0.8);                         // 頭の塔
    boxInto(crane, mx + ux * jl * 0.7, top - 6, mz + uz * jl * 0.7, 0.15, 18, 0.15);   // 吊りワイヤー
  }
  if (TW) for (const m of TW.meshes(townMat, 'tokyo-bldg')) g.add(m);
  if (ground.length) g.add(polyFill(ground, 0.009, 0x8c8172));                 // 土
  g.add(solidMesh(wall, new THREE.MeshLambertMaterial({ color: 0xf0f0ec })));
  g.add(solidMesh(steel, new THREE.MeshLambertMaterial({ color: 0x8a7f74 })));
  g.add(solidMesh(slab, new THREE.MeshLambertMaterial({ color: 0xb9b7b1 })));
  g.add(solidMesh(crane, new THREE.MeshLambertMaterial({ color: 0xe0b52c })));
  document.body.dataset.osmSites = String((data.sites || []).length);
}

// ---- 歩道の柵: 片側2車線以上の道路の、車道と歩道の間 ----
// 車道の上か(道路の中心線からの距離で判定。歩道は含まない)。湘南の地表は歩道も「道路」なので、柵の判定に使う
function makeCarriageTest(data) {
  if (data.carriage) { const [a, b, c, d] = data.bounds, bridge = makeCarriageTest({ roads: data.roads.filter((r) => r.bridge) }), on = data._carriageMask ||= carriageMask(data, a, b, Math.ceil(c - a), Math.ceil(d - b)); return (x, z) => on(x, z) || bridge(x, z); }
  const C = 25, grid = new Map();
  for (const r of data.roads) {
    const half = roadWidth(r) / 2, p = r.pts;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1], seg = [ax, az, bx, bz, half];
      for (let gx = Math.floor((Math.min(ax, bx) - half) / C); gx <= Math.floor((Math.max(ax, bx) + half) / C); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - half) / C); gz <= Math.floor((Math.max(az, bz) + half) / C); gz++) {
          const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(seg);
        }
    }
  }
  return (x, z) => {
    for (const [ax, az, bx, bz, half] of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < half * half) return true;
    }
    return false;
  };
}
// ---- 湘南: 歩道と海の岸壁の境目の柵(護岸の上が歩道の所だけ)。形は歩道の柵と同じ ----
function coastRail(post,bar,x,z,y,ang,len,guard,urban=false) {
  const tx=Math.sin(ang), tz=Math.cos(ang);
  if (guard) {
    boxInto(bar,x,y+.59,z,.055,.29,len+.025,ang);
    for (const h of [.49,.69]) boxInto(bar,x,y+h,z,.105,.066,len+.02,ang);
  } else {
    for (const h of [.18,.505]) boxInto(bar,x,y+h,z,.053,.028,len+.02,ang,'bz');   // 見えない裏と端の面は作らない
    if (urban) for(let d=.33;d<len;d+=.39)
      boxInto(bar,x+tx*(d-len/2),y+.34,z+tz*(d-len/2),.03,.325,.03,ang,'y');
  }
  const height=guard ? .78 : .52;
  const n=Math.ceil(len/3);
  for(let i=0;i<n;i++){
    const d=len*(i/n-.5);
    boxInto(post,x+tx*d,y+height/2-.035,z+tz*d,.078,height+.07,.078,ang,'b');
  }
}
function buildSeaFences(walls, g, native, carriage, onRail, plan) {
  if (!walls) return;
  const post={p:[],n:[]},bar={p:[],n:[]},w=walls.w;
  for(let k=0;k<w.length;k+=walls.stride){
    const [ax,az,ay,bx,bz,by,nx,nz,drop]=w.slice(k,k+9);
    const len=Math.hypot(bx-ax,bz-az);
    if(len<.1||drop<.9)continue;
    const n=Math.ceil(len/3), ang=Math.atan2(bx-ax,bz-az);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=ax+(bx-ax)*t-nx*.32,z=az+(bz-az)*t-nz*.32;
      if(onRail?.(x,z)||plan.onDeck(x,z))continue;
      const hit=native.at(x-nx*.6,z-nz*.6);
      if(hit?.kind!==1)continue;
      const guard=carriage(x-nx*.6,z-nz*.6);
      if(guard&&(carriage(x,z)||plan.open(x,z,len/n/2)))continue;
      if(plan.nearRail?.(x,z,Math.sin(ang),Math.cos(ang),len/n))continue;
      coastRail(post,bar,x,z,hit.y,ang,len/n,guard);
    }
  }
  const mat=new THREE.MeshLambertMaterial({color:0xc3cbd1});
  for(const part of [post,bar])if(part.p.length){
    const m=solidMesh(part,mat);m.userData.noLift=true;g.add(m);
  }
}
// Shonan only. Record accepted segments, not the original guide lines.
function roadsideRails(plan,native,onRoad,onRail,post,bar){
  const cells=new Map(), key=(i,j)=>i*65536+j;
  function duplicate(x,z,tx,tz,len){
    const a=Math.floor(x/5),b=Math.floor(z/5);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      for(const s of cells.get(key(i,j))||[]){
        const dx=x-s.x,dz=z-s.z,dot=Math.abs(tx*s.tx+tz*s.tz);
        if(dot<.78)continue;
        const along=Math.abs(dx*s.tx+dz*s.tz),across=Math.abs(dx*s.tz-dz*s.tx);
        if(across<1.55&&along<(s.len+len*dot)/2-.04)return true;
      }
    }
    return false;
  }
  function put(x,z,ang,len,guard=false,urban=false,solid=false){   // solid: 途切れさせない指示の線
    if(len<.05||len>3.6||!solid&&(plan.open(x,z,len/2+.08)||plan.onDeck(x,z)))return;
    const tx=Math.sin(ang),tz=Math.cos(ang);
    if(duplicate(x,z,tx,tz,len))return;
    const n=Math.ceil(len/.45);
    for(let j=0;j<=n&&!solid;j++){
      const d=len*(j/n-.5),a=x+tx*d,b=z+tz*d;
      if(onRoad(a,b)||onRail?.(a,b)||plan.open(a,b,.1))return;
      const h=native.at(a,b);
      if(h?.kind!==1||h.y<.15)return;
    }
    const k=key(Math.floor(x/5),Math.floor(z/5));
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push({x,z,tx,tz,len});
    coastRail(post,bar,x,z,solid?Math.max(.2,native.at(x,z)?.y??.2):native.at(x,z).y,ang,len,guard,urban);
  }
  // Follow a single side of the raised kerb. Use the tangent through each
  // bend rather than independently pushing vertices in opposite directions.
  function guide(line,solid=false){
    const points=[];
    for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[u,v]=line[i],n=Math.ceil(Math.hypot(u-x,v-z)/2.4);
      for(let j=0;j<n;j++)points.push([x+(u-x)*j/n,z+(v-z)*j/n]);
    }
    points.push(line.at(-1));
    let last=null,side=0;
    const projected=points.map(([x,z],i)=>{
      const [a,b]=points[i-1]||points[i],[u,v]=points[i+1]||points[i];
      const len=Math.hypot(v-b,u-a)||1,nx=(v-b)/len,nz=(a-u)/len;
      const raised=d=>{
        const X=x+nx*d,Z=z+nz*d,h=native.at(X,Z);
        return h?.kind===1&&h.y>=.15&&!onRoad(X,Z);
      };
      if(!side){
        for(let j=1;j<=16&&!side;j++){
          const p=raised(j*.15),m=raised(-j*.15);
          if(p!==m)side=p?1:-1;
        }
      }
      if(!side)return raised(0)?[x,z]:null;
      for(let j=-16;j<=16;j++){
        const d=j*.15*side;
        if(raised(d)&&onRoad(x+nx*(d-.25*side),z+nz*(d-.25*side))&&raised(d+.3*side))
          return [x+nx*(d+.3*side),z+nz*(d+.3*side)];
      }
      return raised(0)?[x,z]:null;
    });
    if(solid)fill(points,projected);
    for(let i=0;i<points.length;i++){
      let p=projected[i];
      if(p&&projected[i-1]&&projected[i+1])
        p=p.map((q,k)=>(projected[i-1][k]+4*q+projected[i+1][k])/6);
      if(last&&p){
        const dx=p[0]-last[0],dz=p[1]-last[1];
        const [a,b]=points[i-1],[u,v]=points[i];
        if(dx*(u-a)+dz*(v-b)>.75*Math.hypot(dx,dz)*Math.hypot(u-a,v-b))
          put(last[0]+dx/2,last[1]+dz/2,Math.atan2(dx,dz),Math.hypot(dx,dz),false,false,solid);
      }
      last=p;
    }
  }
  // 縁石が見つからない所は、前後の柵の、線からのずれをなだらかにつないで続ける
  function fill(points,projected){
    const off=projected.map((p,i)=>{
      if(!p)return null;
      const [a,b]=points[i-1]||points[i],[u,v]=points[i+1]||points[i],len=Math.hypot(u-a,v-b)||1;
      return (p[0]-points[i][0])*(v-b)/len-(p[1]-points[i][1])*(u-a)/len;
    });
    for(let i=0;i<off.length;i++){
      if(off[i]!==null)continue;
      let a=i-1,b=i+1;while(a>=0&&!projected[a])a--;while(b<off.length&&off[b]===null)b++;
      const l=a<0?null:off[a],r=b<off.length?off[b]:null,d=l===null?r??0:r===null?l:l+(r-l)*(i-a)/(b-a);
      off[i]=d;
      const [p,q]=points[i-1]||points[i],[u,v]=points[i+1]||points[i],len=Math.hypot(u-p,v-q)||1;
      projected[i]=[points[i][0]+(v-q)/len*d,points[i][1]-(u-p)/len*d];
    }
  }
  return {put,guide,duplicate};
}
function buildFences(data, g, onRoad, yo = 0, k = 1, opts_onRail = null, plan = null, native = null) {   // yo: 柵の足元の高さ(湘南は歩道が 20cm 高い)、k: 高さの倍率
  const post = { p: [], n: [] }, bar = { p: [], n: [] };
  const rails=plan&&roadsideRails(plan,native,onRoad,opts_onRail,post,bar);
  if(rails){
    for(const line of data.fences||[])rails.guide(line);
    for(const line of data.solidFences||[])rails.guide(line,true);
    for(const line of data.outerFences||[])for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[u,v]=line[i],n=Math.ceil(Math.hypot(u-x,v-z)/2.4),L=Math.hypot(u-x,v-z)/n,a=Math.atan2(u-x,v-z);
      for(let j=0;j<n;j++)rails.put(x+(u-x)*(j+.5)/n,z+(v-z)*(j+.5)/n,a,L,false,false,true);
    }
    for(const section of plan.fence.sections)for(let i=1;i<section.length;i++){
      const [x,z]=section[i-1],[u,v]=section[i];
      rails.put((x+u)/2,(z+v)/2,Math.atan2(u-x,v-z),Math.hypot(u-x,v-z));
    }
    plan.nearRail=rails.duplicate;
  }
  const CNT = new Map(), AT = new Map();
  for (const r of data.roads) r.pts.forEach((q, i) => { const k = q.join(','); CNT.set(k, (CNT.get(k) || 0) + 1); if (!AT.has(k)) AT.set(k, []); AT.get(k).push([r, i]); });
  // 向き(その点の前後の線分)
  const dirAt = (r, i) => { const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // 2本がつながるだけの点: まっすぐ続く継ぎ目なら true(柵をあけない)。脇道が T 字に入る所は false(あける)
  const isSeam = (r, i) => { const L = AT.get(r.pts[i].join(',')) || []; if (L.length !== 2) return false; const [o, j] = L[0][0] === r ? L[1] : L[0], [ax, az] = dirAt(r, i), [bx, bz] = dirAt(o, j); return Math.abs(ax * bx + az * bz) > 0.8; };
  const J = new Map();
  for (const r of data.roads) for (const i of r.junctions) {
    const k = r.pts[i].join(','); J.set(k, Math.max(J.get(k) || 0, roadWidth(r) / 2));
  }
  for (const r of data.roads) {
    if (r.bridge || (plan && r.name === '西湘バイパス')) continue;
    if (!(plan && r.name === '国道134号') && !(r.oneway ? r.lanes >= 2 : r.lanes >= 4)) continue;
    const half = roadWidth(r) / 2, p = r.pts, s = cumLen(p), L = s.at(-1), holes = [];
    for (const i of r.junctions) { if (yo && isSeam(r, i)) continue; const R = (J.get(p[i].join(',')) || half) + 6; holes.push([s[i] - R, s[i] + R]); }   // 交差点と横断歩道の所はあける(湘南: 2本がまっすぐ続くだけの継ぎ目はあけない)
    // 脇道の端が頂点でなく線分の途中に乗っている所もあける
    for (const q of data.roads) {
      if (q === r) continue;
      for (const j of [0, q.pts.length - 1]) {
        const [ex, ez] = q.pts[j]; if (CNT.get(q.pts[j].join(',')) > 1 && (AT.get(q.pts[j].join(',')) || []).some(([o]) => o === r)) continue;
        for (let m = 0; m + 1 < p.length; m++) {
          const [ax, az] = p[m], [bx, bz] = p[m + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; if (!l2) continue;
          const t = Math.max(0, Math.min(1, ((ex - ax) * dx + (ez - az) * dz) / l2)), px = ax + dx * t - ex, pz = az + dz * t - ez;
          if (px * px + pz * pz > (half + 1.5) ** 2) continue;
          const [qx, qz] = dirAt(q, j), l = Math.sqrt(l2); if (Math.abs((qx * dx + qz * dz) / l) > 0.8) continue;   // 並んで続く道は別
          const sp = s[m] + t * l, R = roadWidth(q) / 2 + 6; holes.push([sp - R, sp + R]); break;
        }
      }
    }
    holes.sort((a, b) => a[0] - b[0]);
    const spans = []; let x = 0;
    for (const [a, b] of holes) { if (a > x) spans.push([x, a]); x = Math.max(x, b); }
    if (L > x) spans.push([x, L]);
    for (const [a, b] of spans) {
      if (b - a < (yo ? 1 : 6)) continue;
      const body = cut(p, s, a, b); if (body.length < 2) continue;
      for (const sd of [-1, 1]) {
        const e = offset(body, sd * (half + 0.45));
        let acc = 0;
        for (let i = 0; i + 1 < e.length; i++) {
          const [x0, z0] = e[i], [x1, z1] = e[i + 1], len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.1) continue;
          const tx = (x1 - x0) / len, tz = (z1 - z0) / len, nx = tz * sd, nz = -tx * sd, ang = Math.atan2(tx, tz);   // 外向き(offset と同じ向き)
          // 外側が別の車道(中央分離帯)なら柵は作らない
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          if ((yo && r.oneway ? [1.6, 3, 5, 8, 11, 14, 18, 22, 26, 30, 35, 40] : [1.6, 3, 5, 8, 11, 14]).some((d) => onRoad(mx + nx * d, mz + nz * d))) { acc += len; continue; }   // 中央分離帯(向こうも車道)には柵なし
          if (opts_onRail && (opts_onRail(mx, mz) || opts_onRail(x0, z0) || opts_onRail(x1, z1))) { acc += len; continue; }   // 線路の上には柵を置かない
          if (plan) {
            const n=Math.ceil(len/3),size=len/n;
            for(let j=0;j<n;j++){
              const d=(j+.5)*size,x=x0+tx*d,z=z0+tz*d;
              if(plan.fence.replaces(x,z)||plan.onDeck(x,z)||plan.open(x,z,size/2)||onRoad(x,z))continue;
              const hit=native.at(x,z),outside=native.at(x+nx*2.6,z+nz*2.6);
              const cliff=outside && outside.y<(hit?.y??0)-.95;
              const curve=i>0 && Math.abs((x0-e[i-1][0])*tz-(z0-e[i-1][1])*tx)>.14*Math.hypot(x0-e[i-1][0],z0-e[i-1][1]);
              const guard=cliff||curve;
              if(!guard&&(hit?.kind!==1||hit.y<.15||Math.sin(.026*x+.018*z+sd)<-.24&&!plan.beside?.(x,z,nx,nz)))continue;   // ところどころ抜く。藪の前は続ける
              rails.put(x,z,ang,size,guard,nz<0&&Math.sin(x*.011)>.64);
            }
            continue;
          }
          if (data._tokyo) {
            for (const [x, z, , length] of data._tokyo.pieces(mx, mz, ang, len, 0.1)) {
              boxInto(bar, x, 0.95, z, 0.06, 0.08, length, ang);
              boxInto(bar, x, 0.45, z, 0.04, 0.05, length, ang);
              for (let d = -length / 2; d < length / 2; d += 3)
                boxInto(post, x + tx*d, 0.5, z + tz*d, 0.07, 1, 0.07, ang);
            }
            continue;
          }
          boxInto(bar, mx, yo + 0.95 * k, mz, 0.06, 0.08, len, ang);
          boxInto(bar, mx, yo + 0.45 * k, mz, 0.04, 0.05, len, ang);
          for (let d = (3 - acc % 3) % 3; d < len; d += 3) boxInto(post, x0 + tx * d, yo + 0.5 * k, z0 + tz * d, 0.07, 1.0 * k, 0.07, ang);
          acc += len;
        }
      }
    }
  }
  const mat = new THREE.MeshLambertMaterial({ color: 0xd9dcdd });
  for (const part of [post,bar]) { const mesh=solidMesh(part,mat); if(plan)mesh.userData.noLift=true; g.add(mesh); }
}

// ---- 林(防砂林・松林など): 芝の地面に、こんもりした木の塊を並べる。道路・建物の上には置かない ----
// 森の壁の絵(横長): 木の絵をたくさん重ねて、すき間のない木立にする。下は暗く、上は明るい
function makeForestStrip(seed) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), R = seeded(seed);
  // 奥の暗い茂み
  for (let q = 0; q < 1800; q++) {
    const x = R() * W, top = H * (0.18 + 0.25 * Math.abs(Math.sin(x * 0.011 + seed)) + R() * 0.1), y = top + R() * (H * 0.92 - top);
    const d = (y - top) / (H - top), r = 6 + R() * 10;
    g.fillStyle = `hsl(${82 + R() * 22},${34 + R() * 14}%,${Math.round(31 - d * 7 + R() * 5)}%)`;   // 奥: 街路樹の色を中心に少し暗く
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, R() * 3, 0, Math.PI * 2); g.fill();
  }
  // 手前の幹(ところどころ見える)
  g.strokeStyle = 'rgba(60,45,35,0.9)';
  for (let q = 0; q < 26; q++) { const x = R() * W; g.lineWidth = 3 + R() * 4; g.beginPath(); g.moveTo(x, H); g.lineTo(x + (R() - 0.5) * 10, H * 0.62); g.stroke(); }
  // 手前の明るい葉の塊(上の方)
  for (let q = 0; q < 900; q++) {
    const x = R() * W, top = H * (0.16 + 0.25 * Math.abs(Math.sin(x * 0.011 + seed))), y = top + R() * H * 0.45;
    const r = 4 + R() * 8;
    g.fillStyle = `hsl(${80 + R() * 24},${36 + R() * 16}%,${Math.round(35 + R() * 10 - (y - top) / H * 10)}%)`;   // 手前: 淡めの緑
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, R() * 3, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  return tex;
}
function buildWoods(data, g, onRoad, blocked, railOn = null, skip = null) {
  // 林: 芝の地面と、縁に沿って立てた「森の壁の絵」を何枚か重ねる(車から見た背景が木立に見えるように)
  const W = (data.woods || []).filter((w) => !skip?.has(w));   // skip: 別の描き方をする林(湘南の松林)
  if (!W.length) return;
  g.add(polyFill(W.filter((w) => !w.t), 0.03, 0x5f7f45));   // t: 江の島。床は地表の面として斜面に沿わせてある
  const P = [], U = [], N = [];
  let panels = 0;
  for (const w of W) {
    const o = w.o; let A = 0;
    for (let k = 0; k < o.length; k++) { const [ax, az] = o[k], [bx, bz] = o[(k + 1) % o.length]; A += ax * bz - bx * az; }
    const inward = A > 0 ? 1 : -1;   // 内側の向き
    const R = seeded(Math.round(o[0][0] * 3 + o[0][1] * 7));
    for (const depth of [2.5, 9, 17]) {
      for (let k = 0; k < o.length; k++) {
        const [ax, az] = o[k], [bx, bz] = o[(k + 1) % o.length], L = Math.hypot(bx - ax, bz - az); if (L < 4) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz * inward, nz = tx * inward;
        for (let s0 = 0; s0 < L; s0 += 22) {
          const s1 = Math.min(L, s0 + 24), h = 11 + R() * 5;
          const x0 = ax + tx * s0 + nx * depth, z0 = az + tz * s0 + nz * depth, x1 = ax + tx * s1 + nx * depth, z1 = az + tz * s1 + nz * depth;
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          if (!pointIn(o, mx, mz)) continue;
          let hit = false; for (let t = 0; t <= 1.0001 && !hit; t += 1 / 6) hit = onRoad(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) || !pointIn(o, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);   // 道路・歩道や林の外にかかる絵は立てない
          if (!hit && railOn) for (let t = 0; t <= 1.0001 && !hit; t += 1 / 6) hit = railOn(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 1);   // 線路にかかる森の絵は立てない
          if (hit) continue;
          if (blocked.hitsBuilding && blocked.hitsBuilding(mx, mz, 1)) continue;
          const u0 = R() * 4, u1 = u0 + (s1 - s0) / 24;
          // 表と裏の両方を表向きの三角形で(両面の材質だと裏は法線が下向きになり、真っ黒に近く見えるため)
          P.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, 0, z0, x1, h, z1, x0, h, z0);
          U.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
          P.push(x0, 0, z0, x1, h, z1, x1, 0, z1, x0, 0, z0, x0, h, z0, x1, h, z1);
          U.push(u0, 0, u1, 1, u1, 0, u0, 0, u0, 1, u1, 1);
          for (let q = 0; q < 12; q++) N.push(0, 1, 0);
          panels++;
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: makeForestStrip(7), alphaTest: 0.5 }));
  m.matrixAutoUpdate = false; m.name = 'woods'; g.add(m);
  // 中にも街路樹と同じ木の絵を並べる(上から見ても林に見えるように)
  const pts = [];
  for (const w of W) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of w.o) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    const R = seeded(Math.round(x0 * 5 + z0 * 3));
    for (let x = x0 + 6; x < x1; x += 11) for (let z = z0 + 6; z < z1; z += 11) {
      const px = x + (R() - 0.5) * 7, pz = z + (R() - 0.5) * 7;
      if (!pointIn(w.o, px, pz)) continue;
      if ([[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => onRoad(px + a, pz + b))) continue;
      if (blocked.hitsBuilding && blocked.hitsBuilding(px, pz, 3)) continue;
      if (railOn && railOn(px, pz, 4)) continue;   // 線路の上に木をかぶせない(木の幅)
      pts.push([px, pz]);
    }
  }
  buildTrees({ trees: pts }, g, 1.3);
  document.body.dataset.osmWoods = String(panels + pts.length);
}

// ---- 街路樹(位置は osm_to_city.py が決める) ----
// 木の絵(2次元)。何種類かを1枚に並べる。
// 幹から枝を伸ばし、枝先ごとに葉の塊(小さな葉をたくさん、下は暗く上は明るく)を描く。塊のすき間から枝が見える。
const TREE_KINDS = [
  { w: 0.92, top: 0.06, bot: 0.55, clumps: 16, hue: 0.27 },   // 横に広い(ケヤキ風)
  { w: 0.80, top: 0.03, bot: 0.62, clumps: 14, hue: 0.25 },   // 写真のような高木
  { w: 0.55, top: 0.03, bot: 0.70, clumps: 12, hue: 0.22 },   // 縦長(イチョウ風・黄緑)
  { w: 0.95, top: 0.14, bot: 0.55, clumps: 18, hue: 0.29 },   // 低く横に張る
  { w: 0.70, top: 0.05, bot: 0.66, clumps: 13, hue: 0.30 },   // 濃い緑
  { w: 0.85, top: 0.08, bot: 0.58, clumps: 15, hue: 0.24 },   // 明るい緑
];
function makeTreeAtlas() {
  const S = 384, c = document.createElement('canvas'); c.width = S * TREE_KINDS.length; c.height = S;
  const g = c.getContext('2d');
  TREE_KINDS.forEach((k, i) => {
    const R = seeded(900 + i * 37), ox = i * S, bx = ox + S / 2;
    // 隣の木の枠へはみ出さない(はみ出すと隣の木の横に葉が浮いて見える)
    g.save(); g.beginPath(); g.rect(ox + 3, 0, S - 6, S); g.clip();
    const cy = S * (k.top + k.bot) / 2, ry = S * (k.bot - k.top) / 2, rx = S * k.w / 2;
    // 葉の塊の位置(樹冠の楕円の中、外側寄り)
    const cl = [];
    for (let q = 0; q < k.clumps; q++) {
      const a = (q / k.clumps) * Math.PI * 2 + R() * 0.5, r = 0.45 + R() * 0.5;
      cl.push([bx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r * 0.9 - ry * 0.05, S * (0.07 + R() * 0.05)]);
    }
    cl.push([bx, cy - ry * 0.55, S * 0.09]);
    // 幹
    const forkY = cy + ry * 0.35;
    g.strokeStyle = '#4a3b2e'; g.lineCap = 'round';
    g.lineWidth = S * 0.032; g.beginPath(); g.moveTo(bx, S); g.lineTo(bx + (R() - 0.5) * S * 0.02, forkY); g.stroke();
    // 枝: 幹の上から各塊へ(根元は太く)
    for (const [x, y] of cl) {
      g.lineWidth = S * (0.008 + R() * 0.01);
      g.beginPath(); g.moveTo(bx, forkY + R() * ry * 0.3);
      g.quadraticCurveTo((bx + x) / 2 + (R() - 0.5) * 20, (forkY + y) / 2, x, y); g.stroke();
    }
    // 葉の塊: 下から上へ描く(上の塊が手前)
    cl.sort((a, b) => b[1] - a[1]);
    for (const [x, y, r] of cl) {
      for (let q = 0; q < 140; q++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r;
        const px = x + Math.cos(a) * d * 1.25, py = y + Math.sin(a) * d * 0.8;
        const up = (y - py) / r;                                   // -1(下)〜1(上)
        const light = 0.20 + 0.16 * (up + 1) / 2 + (R() - 0.5) * 0.08 + (px < x ? 0.03 : 0);
        g.fillStyle = `hsl(${Math.round((k.hue + (R() - 0.5) * 0.04) * 360)},${Math.round(48 + R() * 20)}%,${Math.round(light * 100)}%)`;
        const lr = S * (0.008 + R() * 0.008);
        g.beginPath(); g.ellipse(px, py, lr * 1.6, lr, R() * Math.PI, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
// 木の絵を貼る1枚の板。いつもカメラの方を向く(縦は立てたまま)。
function treeGeometry(kind) {
  const u0 = kind / TREE_KINDS.length + 0.004, u1 = (kind + 1) / TREE_KINDS.length - 0.004, P = [], U = [], N = [];
  const q = [[-0.5, 0, u0, 0], [0.5, 0, u1, 0], [0.5, 1, u1, 1], [-0.5, 0, u0, 0], [0.5, 1, u1, 1], [-0.5, 1, u0, 1]];
  for (const [x, y, u, v] of q) { P.push(x, y, 0); U.push(u, v); N.push(0, 1, 0); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return geo;
}
function billboard(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
      vec4 bbC = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float bbW = length(instanceMatrix[0].xyz), bbH = length(instanceMatrix[1].xyz);
      vec3 bbR = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * vec3(1.0, 0.0, 1.0) + vec3(1e-5, 0.0, 0.0));
      vec4 mvPosition = viewMatrix * vec4(bbC.xyz + bbR * position.x * bbW + vec3(0.0, position.y * bbH, 0.0), 1.0);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return mat;
}
// ---- 中央分離帯の低い植え込み(湘南): 緑地の上に高さ 0.75m の箱。端は交差点に出ないよう 0.5m ずつ縮める ----
// 色は濃い緑が基本。約 2.5m ごとに区切り、濃い緑の数種類から選んで並べる。
const HEDGE_GREENS = [0x2c5426, 0x35612d, 0x274a22, 0x3d6b34, 0x2f5a30].map((h) => new THREE.Color(h));
// 刈り込みの箱: 直角の角を、斜めにひと削りする(丸くはしない)。y0 / y1: 下と上、free: [手前の端, 向こうの端] が開いているか(となりと続く端は、上だけまっすぐつなぐ)
function trimmedBox(out, cx, cz, ang, len, wid, y0, y1, free = [true, true], col = null) {
  const c = Math.min(0.16, wid * 0.18, (y1 - y0) * 0.3, len * 0.3), tx = Math.sin(ang), tz = Math.cos(ang);
  const ring = (i) => { const pts = [], B = wid / 2 - i, k = c * (i ? 0.6 : 1); for (const [e, f] of [[1, free[1]], [-1, free[0]]]) { const A = len / 2 - (f ? i : 0), q = f ? k : 0; for (const [a, b] of [[A - q, B], [A, B - q], [A, q - B], [A - q, -B]]) pts.push([e * a, e * b]); } return pts; };
  const low = ring(0), top = ring(c), at = ([a, b], y) => [cx + tx * a + tz * b, y, cz + tz * a - tx * b];
  const tri = (p, q, r, shade) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-7) return;
    const mx = (p[0] + q[0] + r[0]) / 3 - cx, mz = (p[2] + q[2] + r[2]) / 3 - cz, flip = (Math.abs(ny) > 1e-6 * l ? ny : nx * mx + nz * mz) < 0, s = (flip ? -1 : 1) / l; nx *= s; ny *= s; nz *= s;
    out.p.push(...p, ...(flip ? r : q), ...(flip ? q : r)); for (let i = 0; i < 3; i++) { out.n.push(nx, ny, nz); if (col) out.c.push(col.r * shade, col.g * shade, col.b * shade); }
  };
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, a = at(low[i], y0), b = at(low[j], y0), d = at(low[i], y1 - c), e = at(low[j], y1 - c), u = at(top[i], y1), v = at(top[j], y1); tri(a, b, e, .5); tri(a, e, d, .5); tri(d, e, v, .7); tri(d, v, u, .7); }
  for (let i = 1; i < 7; i++) tri(at(top[0], y1), at(top[i], y1), at(top[i + 1], y1), 1);
}
function buildHedges(data, g, native, railCheck = null) {
  const o = { p: [], n: [], c: [] }, all = [], H = 0.75;   // 膝丈の1.5倍
  let seed = 0;
  for (const [x, z, ang, len, wid, cont] of data.medians || []) {
    const L = cont ? len : len - 1.0, W = Math.min(1.2, Math.max(0.5, wid - 0.6)); if (L < (cont ? 0.3 : 1)) continue;   // cont: となりと続く短い区切り(端を縮めない)   // 幅は一定(1.2m)で緑地帯の真ん中。狭い所だけ細く
    const y0 = native?.at(x, z)?.y ?? 0, y1 = y0 + H;
    const tx = Math.sin(ang), tz = Math.cos(ang);
    const R = seeded(Math.round(x * 13 + z * 7) + seed++);
    // 横断歩道(幅 4m)が横切る所は、その幅だけ植え込みを切る
    const cuts = [];
    for (const c of data._crosswalks || []) {
      if (Math.abs(tx * c.tx + tz * c.tz) < 0.85) continue;   // 向きの違う道路の横断歩道は関係ない
      const dn = (x - c.cx) * c.nx + (z - c.cz) * c.nz; if (Math.abs(dn) > c.W / 2 + 25) continue;
      const along = (c.cx - x) * tx + (c.cz - z) * tz; cuts.push([along - 2.1, along + 2.1]);
    }
    const pieces = [];
    let a0 = -L / 2;
    for (const [c0, c1] of cuts.sort((p, q) => p[0] - q[0])) { if (c0 > a0) pieces.push([a0, Math.min(c0, L / 2)]); a0 = Math.max(a0, c1); }
    if (a0 < L / 2) pieces.push([a0, L / 2]);
    const boxes = [];
    for (const [p0, p1] of pieces) { const len2 = p1 - p0; if (len2 < 0.4) continue; const m = Math.max(1, Math.round(len2 / 2.5)); for (let k = 0; k < m; k++) boxes.push([p0 + len2 * (k + 0.5) / m, len2 / m]); }
    // 植え込みは緑地の中だけ: 箱の両わき・真ん中を 0.25m ごとに調べ、車道・歩道(地表の種類 1)にかかる所を切り落とす
    const onRoadAt = (a, b) => native?.at(x + tx * a + tz * b, z + tz * a - tx * b)?.kind === 1;
    const trimmed = [];
    for (const [off, seg] of boxes) {
      let s0 = null, s1 = null;
      for (let a = off - seg / 2; a <= off + seg / 2 + 1e-6; a += 0.25) {
        const ok = ![-W / 2 + 0.05, 0, W / 2 - 0.05].some((b) => onRoadAt(a, b));
        if (ok) { if (s0 === null) s0 = a; s1 = a; } else if (s0 !== null) { if (s1 - s0 >= 0.4) trimmed.push([(s0 + s1) / 2, s1 - s0]); s0 = s1 = null; }
      }
      if (s0 !== null && s1 - s0 >= 0.4) trimmed.push([(s0 + s1) / 2, s1 - s0]);
    }
    for (const [off, seg] of trimmed) {
      const cx = x + tx * off, cz = z + tz * off;
      if (railCheck && railCheck(cx, cz, 1)) continue;   // 線路の上には植え込みを置かない
      const col = HEDGE_GREENS[Math.floor(R() * HEDGE_GREENS.length)];
      all.push({ x: cx, z: cz, ang, tx, tz, len: seg, W, y0, y1, col });
    }
  }
  // となりの植え込みと続いている端は削らない
  const cells = new Map(), key = (x, z) => Math.floor(x / 4) * 65536 + Math.floor(z / 4);
  for (const b of all) { const k = key(b.x, b.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); }
  const joined = (b, e) => { const x = b.x + b.tx * e * (b.len / 2 + 0.12), z = b.z + b.tz * e * (b.len / 2 + 0.12); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of cells.get(key(x, z) + i * 65536 + j) || []) { const u = x - q.x, v = z - q.z; if (q !== b && Math.abs(u * q.tx + v * q.tz) < q.len / 2 + 0.05 && Math.abs(u * q.tz - v * q.tx) < q.W / 2) return true; } return false; };
  for (const b of all) trimmedBox(o, b.x, b.z, b.ang, b.len, b.W, b.y0, b.y1, [!joined(b, -1), !joined(b, 1)], b.col);
  if (!o.p.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.matrixAutoUpdate = false; m.name = 'median-hedges'; m.userData.noLift = true; g.add(m);
}
// 線路わきの草むら(h=1: 雑草など 高さ 1m)・茂み(h=2: 藪・雑木林 高さ 2m)。どちらも縦の板にギザギザのシルエットの絵
// 茂みは板 1 枚、草むらは 30cm 離して 2 枚重ね
function bushTexture(tall) {
  const W = 1024, H = tall ? 256 : 128, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), R = seeded(tall ? 77 : 33);
  const cols = tall ? ['#24391a', '#2e4620', '#355126', '#2a4019', '#3f5c2b', '#1e3115'] : ['#5f7a30', '#6f8a3a', '#7d9442', '#8a9a4a', '#56702b', '#93a052'];
  const wrap = (f) => { for (const o of [-W, 0, W]) f(o); };   // 横につなぎ目なく繰り返す
  if (tall) {
    // 葉の塊を重ねて、上の縁がでこぼこな藪の形に
    for (let i = 0; i < 260; i++) {
      const cx = R() * W, top = H * (0.05 + 0.35 * Math.abs(Math.sin(cx / W * Math.PI * 6 + R() * 0.6)) * (0.6 + R() * 0.4)), r = 14 + R() * 30;
      const cy = top + r + R() * (H - top - r), col = cols[Math.floor(R() * cols.length)];
      wrap((o) => { x.fillStyle = col; x.beginPath(); for (let k = 0; k < 14; k++) { const t = k / 14 * Math.PI * 2, rr = r * (0.7 + R() * 0.5); x.lineTo(o + cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 0.9); } x.fill(); });
    }
    x.fillStyle = cols[5]; x.fillRect(0, H * 0.75, W, H * 0.25);   // 根元は詰まった暗い色
    // 縁のギザギザ(細い葉先)
    for (let i = 0; i < 900; i++) {
      const px = R() * W, d = x.getImageData(Math.floor(px), 0, 1, H).data; let y = 0; while (y < H && d[y * 4 + 3] < 128) y++;
      if (y >= H) continue; const l = 4 + R() * 12, col = cols[Math.floor(R() * cols.length)];
      wrap((o) => { x.strokeStyle = col; x.lineWidth = 2 + R() * 2; x.beginPath(); x.moveTo(o + px, y + 3); x.lineTo(o + px + (R() - 0.5) * 10, y - l); x.stroke(); });
    }
  } else {
    // 雑草: 細い三角の葉を無数に、高さをばらばらに
    x.fillStyle = cols[4]; x.fillRect(0, H * 0.7, W, H * 0.3);   // 根元は詰まっている
    for (let i = 0; i < 1400; i++) {
      const px = R() * W, h = H * (0.3 + 0.7 * Math.pow(R(), 0.7)), w = 5 + R() * 8, lean = (R() - 0.5) * 18, col = cols[Math.floor(R() * cols.length)];
      wrap((o) => { x.fillStyle = col; x.beginPath(); x.moveTo(o + px - w / 2, H); x.lineTo(o + px + w / 2, H); x.lineTo(o + px + lean, H - h); x.fill(); });
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (!tall) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }   // 細い葉が遠くで黒ずまないように
  return t;
}
// 踏切の警報機と遮断機(開いたまま)。道路の両側、それぞれ手前から来る車の左に 1 基ずつ。
// 黄黒しまの柱、×印、赤い灯 2 つ(表裏)、方向の表示、遮断機の箱、上げたままの遮断かん
function stripeTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function buildRailCrossings(data, g, native) {
  const Y = '#f2c21b', K = '#1b1b1b';
  const bands = stripeTex(4, 64, (x, w, h) => { x.fillStyle = Y; x.fillRect(0, 0, w, h); x.fillStyle = K; x.fillRect(0, 0, w, h / 2); });   // 横じま(1 回 = 0.5m)
  const diag = stripeTex(64, 64, (x, w, h) => { x.fillStyle = Y; x.fillRect(0, 0, w, h); x.fillStyle = K; for (let k = -2; k < 3; k++) { x.beginPath(); x.moveTo(k * 32, h); x.lineTo(k * 32 + 16, h); x.lineTo(k * 32 + 16 + h, 0); x.lineTo(k * 32 + h, 0); x.fill(); } });
  const arrows = stripeTex(128, 64, (x, w, h) => { x.fillStyle = '#151515'; x.fillRect(0, 0, w, h); x.fillStyle = '#b3241c'; const ar = (y, d) => { x.beginPath(); x.moveTo(64 - 34 * d, y); x.lineTo(64 + 14 * d, y - 9); x.lineTo(64 + 14 * d, y - 4); x.lineTo(64 + 34 * d, y - 4); x.lineTo(64 + 34 * d, y + 4); x.lineTo(64 + 14 * d, y + 4); x.lineTo(64 + 14 * d, y + 9); x.fill(); }; ar(20, 1); ar(44, -1); });
  const M = {
    pole: new THREE.MeshLambertMaterial({ map: bands }), diag: new THREE.MeshLambertMaterial({ map: diag }),
    black: new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), red: new THREE.MeshLambertMaterial({ color: 0x8e1a14, emissive: 0x2a0503 }),
    arrows: new THREE.MeshLambertMaterial({ map: arrows }), base: new THREE.MeshLambertMaterial({ color: 0x9a9a96 }), yellow: new THREE.MeshLambertMaterial({ color: 0xf2c21b }),
  };
  const add = (grp, geo, mat, x, y, z, rz = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(0, ry, rz); grp.add(m); return m; };
  const uvScale = (geo, su, sv) => { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return geo; };
  for (const cr of data.railCrossings || []) {
    const [cx, cz] = cr.c, [hx0, hz0] = cr.h;
    for (const sgn of [1, -1]) {
      const place = cr.d ? cr.d[sgn > 0 ? 0 : 1] : [3.2, 0.8]; if (!place) continue;   // [線路からの距離, 車道の端からの距離]。null = 置く場所がない
      const hx = hx0 * sgn, hz = hz0 * sgn, lx = hz, lz = -hx;   // h: 車の進む向き、l: その左
      const px = cx - hx * place[0] + lx * (cr.hw + place[1]), pz = cz - hz * place[0] + lz * (cr.hw + place[1]), y0 = native?.at(px, pz)?.y ?? 0;
      const grp = new THREE.Group();
      // 局所: x = 道路の中へ向く(車から見て右)、z = 来る車の方を向く、y = 上
      grp.matrix.makeBasis(new THREE.Vector3(-lx, 0, -lz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-hx, 0, -hz)).setPosition(px, y0, pz);
      grp.matrixAutoUpdate = false;
      add(grp, new THREE.BoxGeometry(0.5, 0.25, 0.5), M.base, 0, 0.12, 0);                              // 土台
      add(grp, uvScale(new THREE.CylinderGeometry(0.07, 0.07, 4.6, 10), 1, 9.2), M.pole, 0, 2.3, 0);      // 柱(黄黒の横じま)
      add(grp, new THREE.BoxGeometry(0.5, 0.06, 0.06), M.black, 0.12, 4.5, 0);                            // てっぺんの腕
      for (const a of [Math.PI / 4, -Math.PI / 4]) add(grp, uvScale(new THREE.BoxGeometry(1.3, 0.22, 0.04), 1.3 / 0.22 / 2, 1), M.diag, 0, 3.85, 0.1, a);   // ×印
      add(grp, new THREE.BoxGeometry(1.0, 0.07, 0.07), M.black, 0, 3.1, 0);                              // 灯の腕
      for (const side of [1, -1]) for (const lx2 of [-0.38, 0.38]) {                                    // 赤い灯(表と裏)
        add(grp, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20), M.black, lx2, 3.1, 0.08 * side).rotation.x = Math.PI / 2;
        add(grp, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16), M.red, lx2, 3.1, 0.11 * side).rotation.x = Math.PI / 2;
        const hood = add(grp, new THREE.CylinderGeometry(0.15, 0.15, 0.16, 16, 1, true, -Math.PI / 2, Math.PI), M.black, lx2, 3.1, 0.19 * side); hood.rotation.x = Math.PI / 2;   // ひさし
      }
      add(grp, new THREE.BoxGeometry(0.62, 0.32, 0.08), M.arrows, 0, 2.45, 0.1);                          // 方向の表示(黒地に赤い矢印)
      add(grp, uvScale(new THREE.BoxGeometry(0.45, 0.9, 0.4), 1.5, 3), M.diag, 0.2, 1.05, 0);              // 遮断機の箱(黄黒の斜めじま)
      // 遮断かん: 上げたまま(ほぼ真上、少し道路側へ傾ける)。黄黒しま、長さ 3.6m
      const arm = add(grp, uvScale(new THREE.BoxGeometry(0.09, 3.6, 0.07), 1, 7.2), M.pole, 0, 0, 0);
      arm.position.set(0.5 + Math.sin(0.12) * 1.8, 1.2 + Math.cos(0.12) * 1.8, 0.24); arm.rotation.z = -0.12;
      add(grp, new THREE.BoxGeometry(0.16, 0.16, 0.12), M.black, 0.45, 1.2, 0.24);                         // 根元の軸
      grp.traverse((m) => { if (m.isMesh) { m.updateMatrix(); m.matrixAutoUpdate = false; m.userData.noLift = true; } });
      grp.name = 'rail-crossing'; grp.userData.noLift = true; g.add(grp);
    }
  }
}
// 船(tools/shonan/make_boats.py)。k='fish': 小型漁船(白い船体、青い帯、操舵室、マスト)、k='yacht': 白いヨット(マストと白い帆2枚)
// 向き a は船首の向き。水面の高さに浮かべる
function buildBoats(data, g, native) {
  const mats = {
    white: new THREE.MeshLambertMaterial({ color: 0xf2f2ee }), blue: new THREE.MeshLambertMaterial({ color: 0x2a5d9a }),
    red: new THREE.MeshLambertMaterial({ color: 0x9c3a2e }), deck: new THREE.MeshLambertMaterial({ color: 0xb9b2a0 }),
    glass: new THREE.MeshLambertMaterial({ color: 0x2b3640 }), pole: new THREE.MeshLambertMaterial({ color: 0xd8d8d4 }),
    sail: new THREE.MeshLambertMaterial({ color: 0xfbfbf8, side: THREE.DoubleSide }),
  };
  // 船体: 上から見て船首がとがった形を押し出す(長さ L、幅 W、高さ H)。局所 z が船首
  const hullGeo = (L, W, H, bow) => {
    const s = new THREE.Shape(); const h = L / 2;
    s.moveTo(-W / 2, -h); s.lineTo(W / 2, -h); s.lineTo(W / 2, h - bow); s.quadraticCurveTo(W / 2, h - bow * 0.2, 0, h); s.quadraticCurveTo(-W / 2, h - bow * 0.2, -W / 2, h - bow); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false }); geo.rotateX(Math.PI / 2); geo.translate(0, H, 0);   // 形の y → 局所 -z になるので向きを直す
    return geo;
  };
  const add = (grp, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); grp.add(m); return m; };
  for (const b of data.boats || []) {
    const grp = new THREE.Group(), L = b.L, wl = (native?.at(b.x, b.z)?.y ?? -2) + 0.02;
    if (b.k === 'yacht') {
      const W = L * 0.32;
      add(grp, hullGeo(L, W, 0.9, L * 0.45), mats.white, 0, -0.35, 0);
      add(grp, new THREE.BoxGeometry(W * 0.55, 0.45, L * 0.3), mats.white, 0, 0.75, -L * 0.08);
      add(grp, new THREE.BoxGeometry(W * 0.56, 0.12, L * 0.31), mats.glass, 0, 0.8, -L * 0.08);
      const mh = L * 1.35; add(grp, new THREE.CylinderGeometry(0.07, 0.09, mh, 6), mats.pole, 0, 0.5 + mh / 2, L * 0.08);
      add(grp, new THREE.CylinderGeometry(0.05, 0.05, L * 0.42, 5), mats.pole, 0, 1.4, L * 0.08 - L * 0.21).rotation.x = Math.PI / 2;   // ブーム
      const tri = (p) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals(); return geo; };
      add(grp, tri([0, 1.5, L * 0.08, 0, 0.5 + mh * 0.97, L * 0.08, 0, 1.5, L * 0.08 - L * 0.4]), mats.sail, 0.03, 0, 0);          // 主帆
      add(grp, tri([0, 1.0, L * 0.47, 0, 0.5 + mh * 0.85, L * 0.08 + 0.1, 0, 1.2, L * 0.1 + 0.2]), mats.sail, -0.03, 0, 0);        // 前の帆
    } else {
      // 小型漁船: 全部白。操舵室は船尾寄り、前は長い甲板、船首は少し高い。窓だけ暗い色
      const W = L * 0.3;
      add(grp, hullGeo(L, W, 1.15, L * 0.38), mats.white, 0, -0.5, 0);
      add(grp, hullGeo(L * 0.5, W * 0.98, 0.35, L * 0.19), mats.white, 0, 0.6, L * 0.25);                                  // 船首の高い所
      add(grp, hullGeo(L * 0.95, W * 0.9, 0.05, L * 0.36), mats.deck, 0, 0.62, 0);                                         // 甲板
      add(grp, new THREE.BoxGeometry(W * 0.66, 1.55, L * 0.26), mats.white, 0, 1.4, -L * 0.2);                             // 操舵室
      add(grp, new THREE.BoxGeometry(W * 0.68, 0.42, L * 0.2), mats.glass, 0, 1.78, -L * 0.2);                             // 窓
      add(grp, new THREE.BoxGeometry(W * 0.74, 0.1, L * 0.3), mats.white, 0, 2.2, -L * 0.2);                               // 屋根
      add(grp, new THREE.CylinderGeometry(0.05, 0.06, 3.0, 5), mats.white, 0, 3.6, -L * 0.2);                              // マスト
      add(grp, new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), mats.white, 0, 4.4, -L * 0.2).rotation.z = Math.PI / 2;
      add(grp, new THREE.CylinderGeometry(0.04, 0.05, 2.2, 5), mats.white, 0, 1.6, L * 0.32);                              // 前の柱
    }
    grp.position.set(b.x, wl, b.z); grp.rotation.y = b.a;
    grp.updateMatrixWorld(true); grp.traverse((m) => { if (m.isMesh) { m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.noLift = true; } });
    grp.matrixAutoUpdate = false; grp.updateMatrix(); grp.name = 'boat-' + b.k; g.add(grp);
  }
}
// コンクリートの厚い柵(高さ h・厚さ w。上の角を少し落とす)。tools/shonan/add_barrier6134.py など
function buildBarriers(data, g, native) {
  const o = { p: [], n: [] };
  for (const b of data.barriers || []) {
    for (let i = 0; i + 1 < b.pts.length; i++) {
      const [x0, z0] = b.pts[i], [x1, z1] = b.pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
      const n = Math.max(1, Math.round(L / 4)), ang = Math.atan2(x1 - x0, z1 - z0);
      for (let k = 0; k < n; k++) {
        const cx = x0 + (x1 - x0) * (k + 0.5) / n, cz = z0 + (z1 - z0) * (k + 0.5) / n, y0 = Math.max(0, native?.at(cx, cz)?.y ?? 0);
        boxInto(o, cx, y0 + b.h * 0.4, cz, b.w, b.h * 0.8, L / n + 0.02, ang);                  // 下の太い所
        boxInto(o, cx, y0 + b.h * 0.9, cz, b.w * 0.6, b.h * 0.2, L / n + 0.02, ang);            // 上の細い所
      }
    }
  }
  if (!o.p.length) return;
  const m = solidMesh(o, new THREE.MeshLambertMaterial({ color: 0xb4b5b2 })); m.name = 'concrete-barrier'; m.userData.noLift = true; g.add(m);
}
// 線路ぎわの植え込み。もとは平たく塗った板(書き割り)で、実写風の画面に合わなかった(利用者の指示)。
// ほかのマップと同じ絵(tree-art.js)の低木とササを 1 株ずつ、低い所は草の株を、自車の近くだけ描く
const LINESIDE_SUN = new THREE.Vector3(-.47, .70, .53).normalize();   // real-looks.js の summer と同じ向き
async function plantLineside(data, g, native, railCheck = null) {
  const [{ loadArt, hash }, { treeGrove }, { grassTufts }] = await Promise.all([import('./tree-art.js?v=5'), import('./tree-grove.js?v=4'), import('./grass-tufts.js?v=2')]), art = await loadArt('picture/akagi/trees.webp?v=11');
  const shrubs = [], blades = [], ground = (x, z) => native?.at(x, z)?.y ?? 0, half = (x, z) => hash(x, z, 9) < .5 ? .5 : 0, rail = (x, z, r) => !!railCheck?.(x, z, r);
  for (const b of data.bushes || []) {
    const tall = b.h >= 2;
    for (let i = 0; i + 1 < b.pts.length; i++) {
      const [ax, az] = b.pts[i], [bx, bz] = b.pts[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L; if (L < .1) continue;
      const put = (d, off) => [ax + tx * d - tz * off, az + tz * d + tx * off];
      if (tall) for (let d = .3; d < L; d += .62) for (const row of [-1, 1]) {
        const q = hash(ax + d, az, 30 + row), [x, z] = put(d + (q - .5) * .5, row * (.22 + hash(ax + d, az, 40 + row) * .3)); if (rail(x, z, .35)) continue;
        const c = hash(x, z, 1), near = rail(x, z, 1), wave = .5 + .5 * Math.sin(x * .31 + z * .17) * Math.sin(x * .083 - 1.3);   // 高さにゆるい波。線路のすぐそばは低いササだけ
        const sasa = near || c > .74, h = sasa ? .75 + hash(x, z, 2) * .45 : 1.15 + wave * .55 + hash(x, z, 2) * .45;
        shrubs.push({ x, y: ground(x, z) - .08, z, h, kind: (sasa ? 14 + (hash(x, z, 3) < .5) : hash(x, z, 3) < .82 ? 12 : 13) + half(x, z), deep: .35 });
      }
      else for (let d = .1; d < L; d += .22) { const [x, z] = put(d, (hash(ax + d, az, 5) - .5) * .7); if (rail(x, z, .2)) continue; if (hash(x, z, 6) < .05) shrubs.push({ x, y: ground(x, z) - .06, z, h: .5 + hash(x, z, 2) * .3, kind: 14 + (hash(x, z, 3) < .5) + half(x, z), deep: .2 }); blades.push([x, ground(x, z) - .03, z, hash(x, z, 7) * 3.14, .4 + hash(x, z, 8) * .4, .3 + hash(x, z, 4) * .4]); }
    }
  }
  const list = [];
  if (shrubs.length) list.push(treeGrove({ art, trees: shrubs, sun: LINESIDE_SUN, name: 'lineside-shrubs', reach: 260, night: 110, cap: 1500, tone: .80, whole: false }));
  if (blades.length) list.push(grassTufts({ spots: blades, name: 'lineside-grass', reach: 90, night: 40, cap: 1400 }));
  for (const o of list) g.add(o.mesh); g.userData.lineside = list;
  document.body.dataset.lineside = [shrubs.length, blades.length].join();
}
function buildTrees(data, g, big = 1, nativeSurfaces = false) {
  const T = data.trees || []; if (!T.length) return;
  const mat = billboard(new THREE.MeshLambertMaterial({ map: makeTreeAtlas(), alphaTest: 0.5, side: THREE.DoubleSide }));
  const groups = TREE_KINDS.map(() => []);
  T.forEach(([x, z]) => { const R = seeded(Math.round(x * 31 + z * 17)); R(); groups[Math.floor(R() * TREE_KINDS.length)].push([x, z, R]); });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  groups.forEach((list, kind) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(treeGeometry(kind), mat, list.length);
    list.forEach(([x, z, R], i) => {
      const s = 0.8 + R() * 0.45;
      M.compose(P.set(x, TERRAIN ? TERRAIN.at(x, z) : 0, z), Q.setFromAxisAngle(Y, R() * Math.PI), S.set(10 * s * big, 10 * s * big * (big === 1 ? 0.8 : 1), 10 * s * big)); m.setMatrixAt(i, M);   // 街路樹は高さ 0.8 倍
      C.setHSL(0, 0, 0.88 + R() * 0.2); m.setColorAt(i, C);   // 木ごとに少し明るさを変える
    });
    m.frustumCulled = false; m.name = 'street-trees'; g.add(m);
  });
  // 木の並ぶ帯(植え込み)は芝生の色
  const gs = [];
  for (const [x, z, ang, len, wid] of data.strips || []) rect(x, z, ang, len, wid, 0.03, gs);
  if (!nativeSurfaces && gs.length) g.add(flatMesh(gs, GRASS));
  // 車道に挟まれた緑地帯(木なし・黄緑)
  const md = [];
  if (data.medianH) {   // TOKYO: 点群で決めた中央分離帯の種類と高さ(tools/tokyo_dsm/medians.py)。0 平ら(舗装)、1 一段高い(コンクリート)、2 植え込み(縁石 + 刈り込み)
    const flat = [], conc = { p: [], n: [] }, hedge = { p: [], n: [] };
    (data.medians || []).forEach(([x, z, ang, len, wid], i) => {
      const [k, h] = data.medianH[i] || [0, 0];
      if (k === 0) { rect(x, z, ang, len, wid, 0.035, flat); return; }
      const W = Math.max(0.6, wid - 0.2), L = Math.max(0.5, len - 0.6), cb = k === 2 ? 0.2 : h;
      boxInto(conc, x, cb / 2, z, W, cb, L, ang);
      if (k === 2) trimmedBox(hedge, x, z, ang, Math.max(0.3, L - 0.6), Math.max(0.4, W - 0.6), cb, cb + Math.max(0.2, h - cb));
    });
    if (flat.length) g.add(flatMesh(flat, 0x6e6e6c));
    if (conc.p.length) g.add(solidMesh(conc, new THREE.MeshLambertMaterial({ color: 0xb8b5ac })));
    if (hedge.p.length) g.add(solidMesh(hedge, new THREE.MeshLambertMaterial({ color: 0x3a5e2c })));
  } else {
    for (const [x, z, ang, len, wid] of data.medians || []) rect(x, z, ang, len, wid, 0.035, md);
    if (!nativeSurfaces && md.length) g.add(flatMesh(md, 0x6f8f3a));
  }
  if (big === 1) document.body.dataset.osmTrees = String(T.length);
}

// ---- 1階は窓ではなく出入口(ガラス戸と看板の帯) ----
// 壁の絵の上から、高さ 4.2m より下だけ描き替える。横方向の位置は uv.x × 絵の幅(m)。
function addStorefront(mat, tileW, bays = 4, floors = 4) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTileW = { value: tileW };
    sh.uniforms.uGrid = { value: new THREE.Vector2(bays, floors) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWY; varying float vWX; varying float vSF; varying float vLR; varying vec2 vTUV;\nuniform float uTileW;\nattribute float sf; attribute float lr;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y; vWX = uv.x * uTileW; vSF = sf; vLR = lr; vTUV = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWY; varying float vWX; varying float vSF; varying float vLR; varying vec2 vTUV;\nuniform vec2 uGrid;\nfloat sfGlass = 0.0;\nfloat litHash(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }')
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vWY < 4.2 && vSF > 0.5) {
          vec3 wallC = diffuseColor.rgb;
          #ifdef USE_COLOR
          wallC = vColor.rgb;
          #endif
          if (vWY < 0.35) diffuseColor.rgb = wallC * 0.55;                       // 足元の石
          else if (vWY > 3.35) diffuseColor.rgb = wallC * 0.78;                   // 看板の帯
          else {
            float bay = fract(vWX / 2.4);                                          // 2.4m ごとの扉・ガラス
            float edge = step(bay, 0.04) + step(0.96, bay);
            float transom = step(2.55, vWY) * step(vWY, 2.65);
            diffuseColor.rgb = mix(vec3(0.20, 0.25, 0.30), vec3(0.62, 0.64, 0.66), clamp(edge + transom, 0.0, 1.0));
            sfGlass = 1.0 - clamp(edge + transom, 0.0, 1.0);
          }
          if (vSF > 1.5 && vWY > 2.6 && vWY < 3.6) {                              // 赤い日よけ(百貨店)
            diffuseColor.rgb = vec3(0.78, 0.09, 0.12) * (0.9 + 0.1 * step(0.5, fract(vWX / 2.4)));
            sfGlass = 0.0;
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // 夜の窓: 全部ではなくまばらに。建物ごとの割合(2〜5割)で、窓1枚ずつ点ける・消すを決める
        float litSeed = floor(vLR), litRatio = vLR > 0.5 ? fract(vLR) : 0.35;
        if (vWY < 4.2 && vSF > 0.5) totalEmissiveRadiance = emissive * vec3(1.0, 0.86, 0.62) * sfGlass * step(litHash(vec2(floor(vWX / 2.4), litSeed + 7.0)), litRatio);   // 店の明かり
        else totalEmissiveRadiance *= step(litHash(floor(vTUV * uGrid) + vec2(litSeed * 0.731, litSeed * 1.37)), litRatio);`);
  };
}

// ---- 正面玄関(東京証券取引所): 白い枠に囲まれた黒い大きな開口、入口の上に旗のような看板 ----
function makeJpxSign() {
  // 白地に、上に赤い縦線4本、下に赤い半円(文字は入れない)
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#d7262e';
  for (let i = 0; i < 4; i++) {   // 少し傾いた平行四辺形の縦線
    const x = 62 + i * 36;
    g.beginPath(); g.moveTo(x, 70); g.lineTo(x + 22, 62); g.lineTo(x + 22, 170); g.lineTo(x, 178); g.closePath(); g.fill();
  }
  g.beginPath(); g.arc(W / 2, H - 40, 96, Math.PI, 0); g.closePath(); g.fill();   // 赤い半円(日の出)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildFront(f, g) {
  const tx = -f.nz, tz = f.nx;   // 壁に沿った横向き
  const quad = (w, y0, y1, out, mat) => {
    const cx = f.x + f.nx * out, cz = f.z + f.nz * out, hx = tx * w / 2, hz = tz * w / 2;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      cx - hx, y0, cz - hz, cx + hx, y0, cz + hz, cx + hx, y1, cz + hz,
      cx - hx, y0, cz - hz, cx + hx, y1, cz + hz, cx - hx, y1, cz - hz], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([f.nx, 0, f.nz, f.nx, 0, f.nz, f.nx, 0, f.nz, f.nx, 0, f.nz, f.nx, 0, f.nz, f.nx, 0, f.nz], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1], 2));
    const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; g.add(m);
  };
  const W = Math.min(f.w * 0.62, 14);
  // 白い枠の両側の袖壁(建物から 2.6m 張り出す)
  for (const sd of [-1, 1]) {
    // 本体の屋根(高さ 20m)より上は、枠の裏が見えないように奥へ 5m 続ける
    const put = (o, side, h, w, d0, d1) => boxInto(o, f.x + tx * side + f.nx * (d0 + d1) / 2, h / 2, f.z + tz * side + f.nz * (d0 + d1) / 2, w, h, d1 - d0, Math.atan2(f.nx, f.nz));
    const bx = { p: [], n: [] }; put(bx, sd * (W + 5) / 2, 27, 0.4, -5, 2.6);
    // 枠と、本体の横の壁のはし(横 9.4m / 10m)の間をふさぐ壁
    const [end, back] = sd < 0 ? [9.36, -.3] : [9.97, -.92], a = (W + 5) / 2 - .2; put(bx, sd * (a + end) / 2, 20.05, end - a, back - 1.6, back);
    g.add(solidMesh(bx, new THREE.MeshLambertMaterial({ color: 0xf2f1ee })));
  }
  const top = { p: [], n: [] }; boxInto(top, f.x - f.nx * 1.2, 27.2, f.z - f.nz * 1.2, W + 5.4, 0.6, 7.6, Math.atan2(f.nx, f.nz));
  g.add(solidMesh(top, new THREE.MeshLambertMaterial({ color: 0xf2f1ee })));
  quad(W + 5, 18, 27, -4.99, new THREE.MeshLambertMaterial({ color: 0xf2f1ee, side: THREE.DoubleSide }));   // 枠の裏(屋根の上)
  quad(W + 5, 0, 27, 2.6, new THREE.MeshLambertMaterial({ color: 0xf2f1ee, side: THREE.DoubleSide }));   // 白い枠
  quad(W, 0, 24, 2.7, new THREE.MeshLambertMaterial({ color: 0x15171a, side: THREE.DoubleSide }));       // 黒い開口
  quad(W * 0.78, 6.5, 6.5 + W * 0.78 * 1.45, 2.8, new THREE.MeshLambertMaterial({ map: makeJpxSign(), side: THREE.DoubleSide }));   // 看板(入口の上)
  quad(W * 0.5, 0, 4.5, 2.8, new THREE.MeshLambertMaterial({ color: 0x3a4148, side: THREE.DoubleSide }));   // 入口のガラス戸
}

// ---- ランドマーク(PLATEAU の本物の形) ----
// walls/roofs は三角形の頂点(x, y, z)の並び。窓の模様は面の向きから横方向と高さで貼る。
function buildLandmarks(lm, g, wallMats, roofMat, tokyoMat = null) {
  const TW = tokyoMat ? new Walls() : null, TF = tokyoMat ? new Walls() : null;
  const walls = STYLES.map(() => ({ p: [], n: [], c: [], u: [], f: [] }));
  const RP = [], RC = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3();
  lm.landmarks.forEach((L, i) => {
    if (L.own) return;   // 自分で描く建物(tokyo-ginza.js)
    const R = seeded(i * 977 + 5);
    let top = 0; for (let k = 1; k < L.walls.length; k += 3) top = Math.max(top, L.walls[k]);
    const style = L.style ?? (top > 80 ? [0, 2, 2, 4][Math.floor(R() * 4)] : [1, 3, 4, 0][Math.floor(R() * 4)]);
    const base = L.color ?? (style === 2 ? GLASS_COLORS[Math.floor(R() * GLASS_COLORS.length)] : WALL_COLORS[Math.floor(R() * WALL_COLORS.length)]);
    const col = new THREE.Color(base), S = STYLES[style], W = walls[style], w = L.walls;
    const rcol = TW && /丸の内駅舎/.test(L.label) ? new THREE.Color(0x4b4d51) : L.roofColor ? new THREE.Color(L.roofColor) : col.clone().multiplyScalar(0.72);
    const tris = [], temple = TW && /本願寺/.test(L.label);
    if (temple) addHonganji(g);
    for (let k = 0; k + 8 < w.length; k += 9) {
      A.set(w[k], w[k + 1], w[k + 2]); B.set(w[k + 3], w[k + 4], w[k + 5]); C.set(w[k + 6], w[k + 7], w[k + 8]);
      N.subVectors(B, A).cross(T.subVectors(C, A)); if (N.lengthSq() < 1e-8) continue; N.normalize();
      if (L.front) {   // 正面玄関の前に張り出した部分は消す(玄関の枠と看板を見せる)
        const f = L.front, mx = (A.x + B.x + C.x) / 3, mz = (A.z + B.z + C.z) / 3;
        const d = (mx - f.x) * f.nx + (mz - f.z) * f.nz, s = (mx - f.x) * -f.nz + (mz - f.z) * f.nx;
        if (d > -1.5 && d < 8 && Math.abs(s) < f.w / 2 + 1 && (A.y + B.y + C.y) / 3 < 30) continue;
      }
      if (temple) {
        const k = honganjiPart(A, B, C, N); if (k === 'temple') { tris.push([A.clone(), B.clone(), C.clone(), N.clone(), TEMPLE_STONE, 'temple']); continue; }
        const c = A._c || (A._c = new THREE.Color()); c.set(k === 'copper' ? COPPER : k === 'roof' ? 0x8f8a80 : TEMPLE_STONE); for (const P of [A, B, C]) { RP.push(P.x, P.y, P.z); RC.push(c.r, c.g, c.b); } continue;
      }
      if (Math.abs(N.y) > 0.5) {   // 傾いた面・水平な面は窓を貼らず屋根の色で
        for (const P of [A, B, C]) { RP.push(P.x, P.y, P.z); RC.push(rcol.r, rcol.g, rcol.b); }
        continue;
      }
      // 指定した辺に面した壁だけ別の色(例: コレド日本橋の永代通り側を水色)
      let fcol = col, WW = W, SS = S;
      if (L.faceColor) {
        const [[sx0, sz0], [sx1, sz1]] = L.faceColor.seg, sl = Math.hypot(sx1 - sx0, sz1 - sz0) || 1;
        const ux = (sx1 - sx0) / sl, uz = (sz1 - sz0) / sl, mx = (A.x + B.x + C.x) / 3 - sx0, mz = (A.z + B.z + C.z) / 3 - sz0;
        const along = mx * ux + mz * uz, side = mx * -uz + mz * ux;   // side: 辺から外向き(+)の距離
        if (along > -2 && along < sl + 2 && side > -15 && side < 30 && Math.abs(N.x * -uz + N.z * ux) > 0.7) { fcol = L._fc || (L._fc = new THREE.Color(L.faceColor.color)); WW = walls[L.faceColor.style ?? 0]; SS = STYLES[L.faceColor.style ?? 0]; }
      }
      if (TW && !L.front && !L.awning) { tris.push([A.clone(), B.clone(), C.clone(), N.clone(), fcol.getHex(), /丸の内駅舎/.test(L.label) ? 'station' : WW === W ? style : 'aqua']); continue; }
      // 横方向(面に沿った水平の向き)
      let hx = -N.z, hz = N.x; const hl = Math.hypot(hx, hz); if (hl < 1e-3) { hx = 1; hz = 0; } else { hx /= hl; hz /= hl; }
      for (const P of [A, B, C]) {
        WW.p.push(P.x, P.y, P.z); WW.n.push(N.x, N.y, N.z); WW.c.push(fcol.r, fcol.g, fcol.b);
        WW.u.push((P.x * hx + P.z * hz) / SS.tileW, P.y / SS.tileH); WW.f.push(L.awning ? 2 : 1);
      }
    }
    if (tris.length) landmarkWalls(TW, tris, top, i + 1, TF);
    const inFront = (k) => L.front && [0, 3, 6].some((q) => { const x = L.roofs[k - k % 9 + q] - L.front.x, z = L.roofs[k - k % 9 + q + 2] - L.front.z; return x * L.front.nx + z * L.front.nz > .3 && Math.abs(z * L.front.nx - x * L.front.nz) < L.front.w / 2 + 1; });   // 正面玄関の前に張り出した屋根は消す
    for (let k = 0; k < L.roofs.length; k += 3) { if (inFront(k)) continue; if (temple) { const y = L.roofs[k + 1]; RP.push(L.roofs[k], y, L.roofs[k + 2]); RC.push(.30, .285, .26); continue; } RP.push(L.roofs[k], L.roofs[k + 1], L.roofs[k + 2]); RC.push(rcol.r, rcol.g, rcol.b); }
  });
  if (TW) for (const m of [...TW.meshes(tokyoMat, 'plateau-landmarks'), ...TF.meshes(tokyoMat, 'plateau-detail')]) g.add(m);
  for (const L of lm.landmarks) if (L.front) buildFront(L.front, g);
  walls.forEach((o, i) => {
    if (!o.p.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    geo.setAttribute('sf', new THREE.Float32BufferAttribute(o.f, 1));
    const m = new THREE.Mesh(geo, wallMats[i]); m.matrixAutoUpdate = false; m.name = 'plateau-landmarks'; g.add(m);
  });
  if (!RP.length) return;
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(RC, 3));
  rg.computeVertexNormals();
  if (tokyoMat) {   // TOKYO: 屋上の細かい出っぱりは近くだけで描く
    const p = rg.attributes.position.array, sz = (i) => Math.hypot((p[i + 4] - p[i + 1]) * (p[i + 8] - p[i + 2]) - (p[i + 5] - p[i + 2]) * (p[i + 7] - p[i + 1]), (p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]), (p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) - (p[i + 4] - p[i + 1]) * (p[i + 6] - p[i])), pick = [[], []];
    for (let i = 0; i < p.length; i += 9) pick[sz(i) < 5 ? 1 : 0].push(i / 3);
    pick.forEach((list, k) => { const b = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color']) { const A = rg.attributes[n].array, o = new Float32Array(list.length * 9); list.forEach((v, j) => { for (let q = 0; q < 9; q++) o[j * 9 + q] = A[v * 3 + q]; }); b.setAttribute(n, new THREE.BufferAttribute(o, 3)); } const m = new THREE.Mesh(b, roofMat); m.matrixAutoUpdate = false; m.userData.noLift = true; m.name = k ? 'plateau-detail' : 'plateau-landmarks'; g.add(m); });
    return;
  }
  const rm = new THREE.Mesh(rg, roofMat); rm.matrixAutoUpdate = false; g.add(rm);
}

// ---- 当たり判定 ----
const pointIn = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const inPoly = (o, holes, x, z) => pointIn(o, x, z) && !(holes || []).some((h) => pointIn(h, x, z));
function makeBlocker(data, native = null) {
  const [X0, Z0, X1, Z1] = data.bounds, C = 25, grid = new Map();
  const items = [];
  const add = (o, h, kind) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of o) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
    const it = { o, h, kind, box: [a, b, c, d] }; items.push(it);
    for (let gx = Math.floor(a / C); gx <= Math.floor(c / C); gx++) for (let gz = Math.floor(b / C); gz <= Math.floor(d / C); gz++) {
      const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(it);
    }
  };
  data.buildings.forEach((b) => { if (!b.y0) add(b.p, b.holes, 'b'); });   // 道路の上にかかる建物(y0)は下をくぐれる
  if (!native) data.water.forEach((w) => add(w.o, w.h, 'w'));
  // 線で描かれた川: 線分ごとに幅つきで登録
  for (const rv of native ? [] : data.rivers || []) for (let i = 0; i + 1 < rv.pts.length; i++) {
    const [ax, az] = rv.pts[i], [bx, bz] = rv.pts[i + 1], h = rv.w / 2;
    add([[Math.min(ax, bx) - h, Math.min(az, bz) - h], [Math.max(ax, bx) + h, Math.max(az, bz) + h]], [ax, az, bx, bz, h], 'r');
  }
  // 線路の高架・ホーム: 道路の上(高架下をくぐる所)以外は通れない
  for (const v of data.railBlocks || []) add(v.o, v.h, 'w');   // 東京: れんがの高架の足元(道路の所だけ通れる)
  for (const v of data.viaducts || []) if (!v.concrete && !v.ceil) add(v.rings[0].map(([x, z]) => [x, z]), v.rings.slice(1).map((r) => r.map(([x, z]) => [x, z])), 'w');   // 高架: 道路の所だけ通れる
  (data.platforms || []).forEach((pf) => { if (pf.y > 0) add(pf.o, pf.h, 'w'); });
  for (const [x, z, a, w, d] of data.pillars ? [...data.pillars.piers, ...data.pillars.railPiers] : []) {   // TOKYO: 高架の柱にはぶつかる
    const tx = Math.sin(a) * d / 2, tz = Math.cos(a) * d / 2, nx = Math.cos(a) * w / 2, nz = -Math.sin(a) * w / 2; add([[x + tx + nx, z + tz + nz], [x + tx - nx, z + tz - nz], [x - tx - nx, z - tz - nz], [x - tx + nx, z - tz + nz]], [], 'b');
  }
  for (const s of data.sites || []) add(s.o, [], 'b');   // 工事中の敷地には入れない(街路樹・林は当たり判定なし)
  const area = data.area;
  // 道路(橋の上を走れるように): 1m 角の升目に印
  const RW = Math.ceil(X1 - X0), RH = Math.ceil(Z1 - Z0), road = native ? null : data._roadBits || new Uint8Array((RW * RH >> 3) + 1), mark = (k) => { road[k >> 3] |= 1 << (k & 7); };
  if (data.carriage) { const on = data._carriageMask ||= carriageMask(data, X0, Z0, RW, RH); for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) if (on(X0 + i + .5, Z0 + j + .5)) mark(j * RW + i); }
  for (const r of native || data._roadBits ? [] : data.carriage ? data.roads.filter((q) => q.bridge) : data.roads) {
    // 上下線が並んだ橋は、あいだのすき間(中央分離帯)まで床なので道路として印を付ける
    const half = r.bridge && r.pair ? r.pair.gap / 2 + roadWidth(r) / 2 + 0.5 : roadWidth(r) / 2 + 0.5;
    const p = r.bridge && r.pair ? offset(r.pts, r.pair.side * r.pair.gap / 2) : r.pts;
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.7);
      for (let k = 0; k <= n; k++) {
        const cx = x0 + (x1 - x0) * k / n - X0, cz = z0 + (z1 - z0) * k / n - Z0;
        for (let dz = -half; dz <= half; dz += 0.7) for (let dx = -half; dx <= half; dx += 0.7) {
          if (dx * dx + dz * dz > half * half) continue;
          const ix = Math.floor(cx + dx), iz = Math.floor(cz + dz);
          if (ix >= 0 && iz >= 0 && ix < RW && iz < RH) mark(iz * RW + ix);
        }
      }
    }
  }
  // 交差点の角も道路にする(角を曲がる時に引っ掛からないように)
  const JR = new Map();
  for (const r of native || data.carriage || data._roadBits ? [] : data.roads) for (const i of r.junctions) { const k = r.pts[i].join(','); JR.set(k, Math.max(JR.get(k) || 0, roadWidth(r) / 2 + 2.5)); }
  for (const [k, R] of JR) {
    const [jx, jz] = k.split(',').map(Number);
    for (let dz = -R; dz <= R; dz += 0.7) for (let dx = -R; dx <= R; dx += 0.7) {
      if (dx * dx + dz * dz > R * R) continue;
      const ix = Math.floor(jx + dx - X0), iz = Math.floor(jz + dz - Z0);
      if (ix >= 0 && iz >= 0 && ix < RW && iz < RH) mark(iz * RW + ix);
    }
  }
  const onRoad = native ? (x, z) => native.at(x, z)?.kind === 1 : (x, z) => { const ix = Math.floor(x - X0), iz = Math.floor(z - Z0); return ix >= 0 && iz >= 0 && ix < RW && iz < RH && (road[iz * RW + ix >> 3] >> (iz * RW + ix & 7) & 1) === 1; };
  const fn = (x, z, r = 0.3) => {
    if (x < X0 + r || x > X1 - r || z < Z0 + r || z > Z1 - r) return true;
    if (area && !pointIn(area, x, z)) return true;   // 走れる範囲(川や幹線道路で区切った多角形)の外
    if (native) { const hit = native.at(x, z); if (!hit || hit.kind === 3) return true; if (fn.refY != null && Math.abs(hit.y - fn.refY) > 1.2) return true; }   // 護岸(2m の段差)は越えられない
    if (TERRAIN && TERRAIN.inBox(x, z) && TERRAIN.slope(x, z) > 0.18) return true;   // 江の島: 急な坂には入れない(道路の上も)
    if (onRoad(x, z)) return false;                  // 車道の上は何があっても通れる(引っ掛かり防止)
    const list = grid.get(Math.floor(x / C) + ',' + Math.floor(z / C));
    if (!list) return false;
    const road_ = onRoad(x, z);
    for (const it of list) {
      const [a, b, c, d] = it.box;
      if (x < a - r || x > c + r || z < b - r || z > d + r) continue;
      if (it.kind === 'r') {
        if (road_) continue;
        const [ax, az, bx, bz, h] = it.h, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        if (Math.hypot(x - ax - dx * u, z - az - dz * u) < h) return true;
        continue;
      }
      if (it.kind === 'w') { if (!road_ && inPoly(it.o, it.h, x, z)) return true; continue; }
      if (inPoly(it.o, it.h, x, z) || [[r, 0], [-r, 0], [0, r], [0, -r]].some(([ox, oz]) => inPoly(it.o, it.h, x + ox, z + oz))) return true;
    }
    return false;
  };
  fn.onRoad = onRoad; fn.road = road;
  // 砂浜・砂地(砂煙を出す)
  const sg = new Map();
  for (const b of data.beaches || []) {
    let a = Infinity, bb = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of b.o) { a = Math.min(a, x); bb = Math.min(bb, z); c = Math.max(c, x); d = Math.max(d, z); }
    for (let gx = Math.floor(a / C); gx <= Math.floor(c / C); gx++) for (let gz = Math.floor(bb / C); gz <= Math.floor(d / C); gz++) {
      const k = gx + ',' + gz; if (!sg.has(k)) sg.set(k, []); sg.get(k).push(b);
    }
  }
  if (native) fn.setFrom = (x, z) => { const h = native.at(x, z); fn.refY = h ? h.y : null; };
  fn.isSand = native ? (x, z) => native.at(x, z)?.kind === 2 : (x, z) => !onRoad(x, z) && (sg.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some((b) => inPoly(b.o, b.h, x, z));
  fn.hitsBuilding = (x, z, r) => {
    const list = grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || [];
    return list.some((it) => it.kind === 'b' && x > it.box[0] - r && x < it.box[2] + r && z > it.box[1] - r && z < it.box[3] + r
      && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => inPoly(it.o, it.h, x + a, z + b)));
  };
  return fn;
}

// 現在の表示形状だけを地表メッシュへ変換するためのスナップショット。
// 元の GLB や OSM ファイルは使わない。道路の幅・白線も表示と同じ関数から取り出す。
export function snapshotCitySurfaceLayers(data) {
  const layers = [];
  const rings = (name, list, color, kind = 'land', y = 0) => {
    if (list.length) layers.push({ name, rings: list, color, kind, y });
  };
  const triangles = (name, positions, color, kind = 'land', y = 0) => {
    if (positions.length) layers.push({ name, positions, color, kind, y });
  };
  const [x0, z0, x1, z1] = data.bounds;
  rings('ground', [{ o: [[x0 - 300, z0 - 300], [x1, z0 - 300], [x1, z1 + 300], [x0 - 300, z1 + 300]], h: [] }], WALK);
  for (const [name, ws, depth] of [
    ['sea', data.water.filter((w) => w.sea), SEA_DEPTH],
    ['river', data.water.filter((w) => !w.sea && !w.moat), SEA_DEPTH],   // 水面はすべて同じ高さ(段差の帯を作らない)
    ['moat', data.water.filter((w) => w.moat), SEA_DEPTH],
  ]) rings(name, ws, WATER, 'water', -0.03);   // 水面は陸とほぼ同じ高さ(岸に段差・すき間を作らない)
  const river = [];
  for (const rv of data.rivers || []) {
    ribbon(rv.pts, rv.w, 0, river);
    for (let i = 1; i + 1 < rv.pts.length; i++) disc(rv.pts[i][0], rv.pts[i][1], rv.w / 2, 0, river);
  }
  triangles('river-lines', river, WATER, 'water', -0.03);
  // terrain は生成側でこの位置に挿入(既存の島の形を地表として使う)。
  layers.push({ name: 'terrain', color: GRASS, kind: 'land' });
  rings('woods', (data.woods || []).filter((w) => w.t), 0x5f7f45);   // 江の島の林の床(斜面に沿わせる)
  const lots = LOT_COLORS.map(() => []);
  for (const L of data.lots || []) {
    const cx = L.o.reduce((a, p) => a + p[0], 0) / L.o.length;
    const cz = L.o.reduce((a, p) => a + p[1], 0) / L.o.length;
    lots[L.c != null ? L.c : Math.floor(seeded(Math.round(cx * 7 + cz * 3))() * lots.length)].push(L);   // c: くっついた敷地は同じ色(unify_lot_colors.py)
  }
  lots.forEach((ls, i) => rings('lot-' + i, ls, LOT_COLORS[i]));
  rings('parks', data.parks || [], GRASS);
  rings('beaches', data.beaches || [], SAND, 'sand');
  rings('rocks', data.rocks || [], 0x9a9b98);
  rings('piers', data.piers || [], 0x9a9b98);
  rings('parking', data.parking || [], ASPHALT, 'road');
  rings('lawns', data.lawns || [], 0x82ab55);   // 少し色の違う平らな緑地(芝生広場など)。指定で塗るので岸壁・敷地より上
  const gs = [], md = [];
  for (const [x, z, ang, len, wid] of data.strips || []) rect(x, z, ang, len, wid, 0, gs);
  const roadLayers = new Map();
  const scratch = new THREE.Group();
  buildRoads(data, scratch, (p, color, name) => roadLayers.set(name, { p, color }));
  // 中央分離帯: 横断歩道と横断歩道の間(横断歩道の幅 4m + 少し)は緑地にしない(歩道にする)
  const onCw = (x, z, ln) => (data._crosswalks || []).some((c) => Math.abs((x - c.cx) * c.tx + (z - c.cz) * c.tz) < 2.3 + ln / 2 && Math.abs((x - c.cx) * c.nx + (z - c.cz) * c.nz) < c.W / 2 + 40);
  const cwg = [];   // 横断歩道が中央分離帯を横切る所はアスファルト
  for (const [x, z, ang, len, wid] of data.medians || []) rect(x, z, ang, len, wid, 0, onCw(x, z, len) ? cwg : md);
  scratch.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  // 元の高さの順を明示。水面以外の色は同じ地表を分けて割り当てる。
  for (const name of ['sidewalk', 'deck']) { const q = roadLayers.get(name); triangles(name, q.p, q.color, 'road'); }
  rings('medianPolys', data.medianPolys || [], 0x6f8f3a);   // 形で塗る緑地帯(長方形で塗れない所。tools/shonan/edit_gap3093.py)
  triangles('strips', gs, SIDEWALK_COLOR, 'road'); triangles('medians', md, 0x6f8f3a);   // 歩道の緑地帯はなくして、ただの歩道
  if (cwg.length) triangles('cwgap', cwg, ASPHALT, 'road');
  for (const name of ['curb', 'road', 'white', 'yellow']) {
    const q = roadLayers.get(name); triangles(name, q.p, q.color, 'road');
    if (name === 'road') rings('roadPatches', data.roadPatches || [], ASPHALT, 'road');   // 道路の段を埋める車道の面(指示の黒)。外側線は build_surfaces.py がこの形も含めた輪郭に引く
  }
  rings('aprons', data.aprons || [], ASPHALT, 'road');   // 駐車場の入口(歩道・縁石を切り下げる所)
  const pl = [];   // 駐車場のマスの線
  for (const [x, z, ang, len, wid] of data.parkLines || []) rect(x, z, ang, len, wid, 0, pl);
  triangles('parkLines', pl, roadLayers.get('white').color, 'road');
  return layers;
}

const TOKYO_CHUNKS = 'eb870deb';   // 地区ファイルの版(tools/tokyo_tidy/bake.py が書き換える)
export function decorateOsmCity(root, url, landmarkUrl, bridgeUrl, terrainUrl, surfaceUrl = null, startAt = null) {
  let panorama = null, updateSignals = null, range = null;
  let terrainMesh = null, onTerrain = null;
  root.traverse((o) => { if (o.isMesh) o.visible = false; });
  const styleTex = STYLES.map((s, i) => makeStyleTextures(s, i));
  const glow = [];
  const wallMats = STYLES.map((s, i) => { const m = new THREE.MeshLambertMaterial({ map: styleTex[i].map, vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: styleTex[i].emissiveMap, emissiveIntensity: 0 }); addStorefront(m, s.tileW, s.bays, s.floors); glow.push(m); return m; });
  const roofMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const city = new THREE.Group(); city.name = 'osm-city';
  (surfaceUrl ? root : root.parent || root).add(city);
  let blocked = () => false, night = false, cityBounds = null, tokyoData = null, mapData = null, lampCtl = null, foamMesh = null, enoden = null;
  window.__loading?.hold('city');   // 読み込み画面(index.html)は、街ができるまで消さない
  const t0 = performance.now(), times = {};
  const isTokyo = url.split('?')[0].endsWith('/nihonbashi-city.json'), baking = isTokyo && /[?&]bake=1/.test(location.search);   // baking: 地区ファイルを作る時(tools/tokyo_tidy/bake.py)
  let chunks = null;   // TOKYO: 近い地区だけを出し入れする係(tokyo-chunks.js)
  const T = (name, fn) => { const a = performance.now(), was = baking ? new Set(city.children) : null; fn(); if (was) for (const o of city.children) if (!was.has(o)) o.userData.from = name; times[name] = Math.round(performance.now() - a); };
  // 地区ファイルの材質の番号 → 材質
  const bakedMaterial = (townMat) => (d) => {
    if (d.k === 'tokyo-facade-9') return townMat; if (/^wall/.test(d.k)) return wallMats[+d.k.slice(4)]; if (d.k === 'tokyo-girder') return girderSkin();
    const o = { color: d.c, side: d.s, vertexColors: !!d.v, colorWrite: d.w !== 0 }; if (d.p) Object.assign(o, { polygonOffset: true, polygonOffsetFactor: d.p[0], polygonOffsetUnits: d.p[1] }); if (d.a !== undefined) Object.assign(o, { transparent: true, opacity: d.a });
    if (d.k === 'rail-deck-top') o.map = makeGravelTexture(); if (d.k === 'rail-deck-brick') o.map = makeBrickTexture();
    const m = d.t === 'B' ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o);
    if (d.k === 'tokyo-paving') paving(m); else if (d.k === 'tokyo-bare') bareGround(m); else if (/^tokyo-water4/.test(d.k)) cityWater(m, +d.k.slice(12)); else if (/^tokyo-bank/.test(d.k)) bankWall(m, d.k === 'tokyo-bank1'); return m;
  };
  async function openBaked(data, lm, tidy, index) {
    const { deep } = await import('./tokyo-holes.js?v=1'), [{ openTokyo }, { rangeTokyo }, { gridOf }, { buildGreen }, tall] = await Promise.all([import('./tokyo-chunks.js?v=4'), import('./tokyo-range.js?v=18'), import('./tokyo-seen.js?v=9'), import('./tokyo-green.js?v=9'), gunzip('tall', index.files.tall).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b))]);
    if (data._palace) T('palace', () => buildPalace(data._palace, city)); T('nihonbashi', () => { buildNihonbashi(city); buildChuo(city); }); if (data._yaesu) T('yaesu', () => buildYaesu(data._yaesu, city));
    const townMat = facadeMaterial(); townMat.userData.glow = .85; glow.push(townMat); townMat.userData.night.value = night ? 1 : 0;
    if (lm) { const ginza = planGinza(lm); if (planBoj(lm)) T('boj', () => buildBoj(city)); if (ginza) T('ginza', () => buildGinza(ginza, city)); for (const L of lm.landmarks) if (L.front) buildFront(L.front, city); addHonganji(city); for (const L of lm.landmarks) for (const r of L.fp) data.buildings.push({ p: r, holes: [] }); }
    T('makeBlocker', () => { blocked = makeBlocker(data); });
    buildGreen(tidy, city, new THREE.Vector3(-.50, .62, .60).normalize()).then((n) => { document.body.dataset.osmTrees = String(n); }).catch((e) => console.warn('[osm-city] 街路樹', e));
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of data.area) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } cityBounds = [a - 80, b - 80, c + 80, d + 80]; tokyoData = data;
    city.traverse(deep);   // その場で作った物(皇居の堀など)も、水面は地面のあとに描く
    let live = null; T('range', () => { live = rangeTokyo(city, data, tall); }); const t1 = performance.now(), part = openTokyo(city, 'map/tk', index, gridOf(data.bounds), bakedMaterial(townMat));
    await part.start(live, ...(startAt || [398, -685])); chunks = part; range = live; live.sight.dig(city.children.filter((o) => /^shutoko-(trench|tunnel|cover)/.test(o.name))); times.chunks = Math.round(performance.now() - t1); window.__chunks = part;
    terrainMesh = [part.support]; if (onTerrain) onTerrain(terrainMesh);
    if (data.water.some((w) => w.sea)) { panorama = makeMountainPanorama(); city.add(panorama); panorama.userData.setNight(night); }
    document.body.dataset.osmBuildings = String(data.buildings.length); document.body.dataset.osmRoads = String(data.roads.length); times.total = Math.round(performance.now() - t0); document.body.dataset.osmLoadMs = JSON.stringify(times); console.info('[osm-city] load ms', times); window.__loading?.done('city');
  }
  const gunzip = (name, v) => fetch(`map/tk/${name}.gz?v=${v}`).then((r) => { if (!r.ok) throw new Error(name); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))); });
  const whole = () => Promise.all([fetch(url).then((r) => r.json()), landmarkUrl ? fetch(landmarkUrl).then((r) => r.json()).catch(() => null) : null, bridgeUrl ? fetch(bridgeUrl).then((r) => r.json()).catch(() => null) : null, terrainUrl ? fetch(terrainUrl).then((r) => r.json()).catch(() => null) : null]);
  const ready = (isTokyo && !baking && globalThis.DecompressionStream && globalThis.Worker ? fetch(`map/tk/index.json?v=${TOKYO_CHUNKS}`).then((r) => r.json()).then(async (index) => { const [d, road] = await Promise.all([gunzip('data', index.files.data).then((r) => r.json()), gunzip('road', index.files.road).then((r) => r.arrayBuffer())]); d.city._roadBits = new Uint8Array(road); return [d.city, d.landmarks, null, null, index, d.tidy]; }).catch((e) => { console.warn('[osm-city] 地区ファイルなし', e); return whole(); }) : whole()).then(async ([data, lm, br, tr, index = null, small = null]) => {
    let green = null;
    if (isTokyo) {
      const [{ prepareTokyo, drawTokyoSpan }, walls, street, tidy, plan, palace] = await Promise.all([
        import('./tokyo-markings.js?v=20261228-1'),
        index ? null : fetch(url.split('?')[0].replace('nihonbashi-city.json','nihonbashi-rail-walls.json?v=1'))
          .then(r => r.ok ? r.json() : null).catch(() => null),
        Promise.all([import('./tokyo-street.js?v=7'),
          fetch(url.split('?')[0].replace('nihonbashi-city.json','nihonbashi-street.json?v=2')).then(r => r.json())])
          .catch(e => { console.warn('Tokyo street lights',e); return null; }),
        small || fetch(url.split('?')[0].replace('nihonbashi-city.json','nihonbashi-tidy.json?v=24')).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(url.split('?')[0].replace('nihonbashi-city.json','nihonbashi-signals.json?v=7')).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(url.split('?')[0].replace('nihonbashi-city.json','nihonbashi-palace.json?v=2')).then(r => r.ok ? r.json() : null).catch(() => null)   // 右折矢印・路面の矢印・足した停止線
      ]);
      green = tidy;
      if (tidy) { data._clear = plan?.clear; data._palace = palace; data._yaesu = planYaesu(data); }
      if (tidy && street) T('tidy', () => { applyTidy(data, tidy, street); data.zebras = []; planNihonbashi(data); clearGinza(data); data._nihonbashi = true; });   // ゼブラゾーンは使わない(右折レーンや分離帯につながらず、道の真ん中に浮いて見えた)
      if (street) T('street', () => { lampCtl = street[0].buildStreet(street[1], city, plan); });
      if (walls && walls.tracks === data.rails.length) {
        data.railBlocks = tidy ? tidy.railBlocks : walls.blocks;
        data._railSolid = new Set(walls.solid.map(i => data.rails[i]));
      }
      if (!index) T('tokyoMarkings', () => { data._tokyo = { ...prepareTokyo(data, makeCarriageTest(data), street?.[1].markings), drawTokyoSpan }; });
    }
    TERRAIN = tr ? makeTerrain(tr) : null;
    times.fetch = Math.round(performance.now() - t0);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));   // 文字を先に描かせる
    if (index) {   // TOKYO: 先に組み立てておいた街を、近い地区だけ読む
      try { await openBaked(data, lm, green, index); return; } catch (e) { console.warn('[osm-city] 地区ファイル', e); throw e; }
    }
    const [X0, Z0, X1, Z1] = data.bounds;
    const coast = surfaceUrl ? await import('./shonan-summer.js?v=mid1') : null;
    if (coast) buildRoads(data, city, () => {});
    const plan = coast?.coastPlan(data, roadWidth);
    const native = surfaceUrl ? await loadNativeSurfaces(surfaceUrl, city, coast.partition.bind(null, plan)) : null;
    if (native) updateSignals = coast.installCoast(plan, native, city);
    if (surfaceUrl) foamMesh = await loadFoam(surfaceUrl.replace('shonan-surfaces.json', 'shonan-foam.json'), city).catch(() => null);
    foamMesh?.userData.setNight(night);
    const wallData = surfaceUrl ? await loadWalls(surfaceUrl.replace('shonan-surfaces.json', 'shonan-walls.json'), city, w => coast.lowerCurbs(w, plan), coast.trimShore).catch(() => null) : null;
    if (native && data.enoden) enoden = buildEnoden(data.enoden, city, native, (x, z) => native.at(x, z)?.kind === 1);   // 江ノ電(歩道・道路の脇には低い柵)
    if (surfaceUrl) lampCtl = await loadLamps(surfaceUrl.replace('shonan-surfaces.json', 'shonan-lamps.json'), city, native, lights => coast.clearEntrances(plan, lights)).catch((e) => { console.warn('街灯', e); return null; });
    lampCtl?.setNight(night);   // 読み込む前に夜になっていた時
    if (!native) {
      // 地面: 東の端に海がある湘南は、東側を範囲の端で切る(その先は何も描かない)
      const gEast = data.water.some((w) => w.sea) ? X1 : X1 + 300;
      const ground = []; ribbon([[X0 - 300, (Z0 + Z1) / 2], [gEast, (Z0 + Z1) / 2]], Z1 - Z0 + 600, -0.3, ground);
      const gm = flatMesh(ground, WALK);   // 地面は他の面より奥に描く(遠くで水面や公園が地面に負けないように)
      gm.material.polygonOffsetFactor = 4; gm.material.polygonOffsetUnits = 4; gm.userData.noLift = true;
      city.add(gm);
      city.add(polyFill(data.pillars ? data.parks.filter((p) => !inCourt(...p.o[0])) : data.parks, 0.02, data.pillars ? 0x55632f : GRASS));
      gm.renderOrder = -1.4;   // 空(-2)のあと、水の穴(-1.8 / -1.6)のあと
      T('buildLots', () => buildLots(data, city));
      T('buildWater', () => buildWater(data, city)); if (data._palace) T('palace', () => buildPalace(data._palace, city)); if (data._nihonbashi) T('nihonbashi', () => { buildNihonbashi(city); buildChuo(city); }); if (data._yaesu) T('yaesu', () => buildYaesu(data._yaesu, city));   // 皇居の二重橋・伏見櫓
      if (data.beaches && data.beaches.length) { const m = polyFill(data.beaches, 0.026, SAND); if (data.pillars) bareGround(m.material); city.add(m); }   // 砂浜
      if (data.rocks && data.rocks.length) city.add(polyFill(data.rocks, 0.027, 0x9a9b98));   // 岩場(黒っぽいグレー)
      if (data.piers && data.piers.length) city.add(polyFill(data.piers, 0.028, data.woods && data.woods.length ? 0x9a9b98 : WALK));   // TOKYO は地面と同じグレー   // 堤防・突堤(グレー)
      if (data.parking && data.parking.length) city.add(polyFill(data.parking, 0.03, ASPHALT));   // 駐車場(アスファルトの面)
      (data.paintPolys || []).forEach((q, i) => {   // TOKYO: 指定で塗った所(アスファルト・濃い草地・砂利の広場。tools/tokyo_dsm/apply_paint.py)。あとのものほど上
        const m = polyFill([{ o: q.o, h: q.h || [] }], 0.04, { grass: 0x5d6e38, gravel: 0xa4a49c }[q.k] ?? ASPHALT);
        m.material.polygonOffset = true; m.material.polygonOffsetFactor = -1; m.material.polygonOffsetUnits = -4 - 2 * i; city.add(m);
      });
    } else {
      terrainMesh = native.support;
      // 水辺の壁(立体の岸)は作らない: 地表は1枚の平らな面だけ
      document.body.dataset.shonanSurfaceMode = 'native-partition';
      document.body.dataset.shonanSurfaceStats = JSON.stringify(native.stats);
    }
    if (!(data.woods && data.woods.length) && !data.pillars) T('buildForests', () => buildForests(data, city));   // 湘南は林を木の絵で
    // 湘南: 街路樹はなし(中央分離帯の緑地は低い植え込み。道路の後で作る)。TOKYO は街路樹
    if (!native) T('buildTrees', () => buildTrees(data, city, 1, false));
    if (!native) T('buildRoads', () => buildRoads(data, city));
    if (data.pwalk && !native) T('buildPWalk', () => { terrainMesh = buildPWalk(data, city); });   // TOKYO: 段差のある歩道(車が乗り上げられる支えの面を走る面に足す)
    if (native) T('buildHedges', () => buildHedges(data, city, native, enoden?.onRail));
    if (native && data.bushes) plantLineside(data, city, native, enoden?.onRail).catch((e) => console.warn('[osm-city] lineside', e));
    if (native && data.railCrossings) T('buildRailCrossings', () => buildRailCrossings(data, city, native));
    if (native && data.boats) T('buildBoats', () => buildBoats(data, city, native));
    if (native && data.barriers) T('buildBarriers', () => buildBarriers(data, city, native));   // 横断歩道の位置がわかってから(植え込みを途切れさせる)
    T('buildElevated', () => buildElevated(data, city));
    if (br) T('buildBridges', () => buildBridges(br, city, data.area));
    // 首都高の橋脚は下道の判定ができる buildHighways で生成する
    T('buildArches', () => buildArches(data, city));
    const shopMat = shopWindowMat(); glow.push(shopMat);
    const tidy = data.pillars, townMat = tidy ? facadeMaterial() : null;   // TOKYO: 壁の窓・ガラス・入口を計算で描く(tokyo-facade.js)
    if (townMat) { townMat.userData.glow = .85; glow.push(townMat); townMat.userData.night.value = night ? 1 : 0; }
    if (tidy) T('buildBuildings', () => buildTokyoBuildings(data, city, townMat, roofMat));
    else T('buildBuildings', () => buildBuildings(data, city, wallMats, roofMat, { shopMat, smallColors: surfaceUrl ? SHONAN_SMALL_COLORS : TOKYO_SMALL_COLORS, groundAt: native ? (x, z) => Math.min(0, native.at(x, z)?.y ?? 0) : null }));
    if (lm) {
      const ginza = townMat ? planGinza(lm) : null, boj = townMat && planBoj(lm); T('buildLandmarks', () => buildLandmarks(lm, city, wallMats, roofMat, townMat)); if (boj) T('boj', () => buildBoj(city)); if (ginza) T('ginza', () => buildGinza(ginza, city));
      // 当たり判定は足元の形で
      for (const L of lm.landmarks) for (const r of L.fp) data.buildings.push({ p: r, holes: [] });
      document.body.dataset.osmLandmarks = String(lm.landmarks.length);
    }
    T('makeBlocker', () => { blocked = makeBlocker(data, native); });
    if (data.highways) T('buildHighways', () => buildHighways(data, city, blocked.onRoad));
    T('buildRailways', () => buildRailways(data, city, blocked.onRoad));
    if (data.pillars) T('buildPillars', () => buildPillars(data.pillars, city, Math.max(RIVER_DEPTH, MOAT_DEPTH, SEA_DEPTH) + .35));
    if (native) {   // 湘南: 国道134号の松林だけ、藪と黒松にする
      const { coastWoods, plantThicket, thicketBeside, leafyHedges } = await import('./shonan-thicket.js?v=14');
      const coastal = coastWoods(data.woods);
      plan.beside = thicketBeside(coastal, pointIn);
      const planting = { seeded, inPoly, pointIn, onRoad: blocked.onRoad, blocked, onRail: enoden?.onRail, ground: (x, z) => TERRAIN?.at(x, z) ?? 0, trees: makeTreeAtlas };
      city.add(polyFill([...coastal], 0.03, 0x496531));
      T('plantThicket', () => plantThicket(coastal, city, planting));
      // ほかの林: 赤城山と同じ木を 1 本ずつ(長い板の森の絵は使わない)
      const groves = new Set(data.woods.filter((w) => !coastal.has(w)));
      city.add(polyFill([...groves].filter((w) => !w.t), 0.03, 0x4f6a37));
      T('plantGroves', () => plantThicket(groves, city, planting, 'grove'));
      T('leafyHedges', () => leafyHedges(city, seeded));
    } else if (tidy) {   // TOKYO: 街路樹・公園の木・植え込み・柵
      city.add(polyFill(data.woods, 0.03, 0x5d6b3c)); const { buildGreen, buildBeds } = await import('./tokyo-green.js?v=9'); T('buildBeds', () => buildBeds(tidy, city));
      buildGreen(tidy, city, new THREE.Vector3(-.50, .62, .60).normalize()).then((n) => { document.body.dataset.osmTrees = String(n); }).catch((e) => console.warn('[osm-city] 街路樹', e));
    } else T('buildWoods', () => buildWoods(data, city, blocked.onRoad, blocked, enoden?.onRail));
    if (native) {   // 湘南: 車道かどうかは中心線から(歩道を車道と見なさない)
      // Keep native land and facade materials on their standard Lambert shaders.
      const carriage = makeCarriageTest(data);
      T('buildFences', () => buildFences(data, city, carriage, 0.2, 1, enoden?.onRail, plan, native));
      T('buildSeaFences', () => buildSeaFences(wallData, city, native, carriage, enoden?.onRail, plan));
    } else if (!tidy) T('buildFences', () => buildFences(data, city, blocked.onRoad));
    T('buildSites', () => buildSites(data, city, townMat));
    document.body.dataset.osmBuildings = String(data.buildings.length);
    document.body.dataset.osmRoads = String(data.roads.length);
    // 地図に使う範囲: 走れる範囲(area)の外枠 + 少し
    if (data.area) {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const [x, z] of data.area) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
      cityBounds = [a - 80, b - 80, c + 80, d + 80];
    } else cityBounds = data.bounds;
    if (tidy) tokyoData = data; else if (surfaceUrl) mapData = data;
    if (TERRAIN) {
      T('terrain', () => { liftToTerrain(city); if (!native) terrainMesh = buildTerrainMesh(city); });
    }
    if (terrainMesh && onTerrain) onTerrain(terrainMesh);
    if (native) { const { rangeCity } = await import('./shonan-range.js?v=6'); T('range', () => { range = rangeCity(city); }); }   // 見える範囲だけ描く
    if (baking) { const { bakeTokyo } = await import('./tokyo-bake.js?v=3'); window.__bake = Object.assign(bakeTokyo(city, data, wallMats), { road: blocked.road }); window.__loading?.done('city'); return; }
    if (tidy) { const { rangeTokyo } = await import('./tokyo-range.js?v=18'); T('range', () => { range = rangeTokyo(city, data); }); }
    if (data.water.some((w) => w.sea)) { panorama = makeMountainPanorama(); city.add(panorama); panorama.userData.setNight(night); }   // 湘南: 遠くの山並み
    times.total = Math.round(performance.now() - t0);
    document.body.dataset.osmLoadMs = JSON.stringify(times);
    console.info('[osm-city] load ms', times);
    window.__loading?.done('city');
  }).catch((e) => { console.warn('[osm-city]', e); window.__loading?.fail('読み込みに失敗しました。<br><small>' + e.message + '</small>'); if (surfaceUrl) throw e; });
  return {
    ready,
    isBlocked: (x, z, R) => blocked(x, z, R) || !!(enoden && enoden.blocked(x, z, R)),
    updateEnoden: (dt, x, z) => enoden?.update(dt, x, z),
    // 湘南: 段差の判定の基準にする高さ(ぶつかる前に居た所の地面)
    setBlockFrom: (x, z) => blocked.setFrom?.(x, z),
    signal: (phase) => lampCtl?.state?.(phase),   // TOKYO: いまの信号(0 青 1 黄 2 赤)
    surfaceKind: (x, z) => (blocked.onRoad && blocked.onRoad(x, z) ? 1 : blocked.isSand && blocked.isSand(x, z) ? 2 : 0),
    isSand: (x, z) => !!(blocked.isSand && blocked.isSand(x, z)),
    roads: () => tokyoData?.roads,   // TOKYO の道(自動運転)
    drawOverview: (f, W, H) => tokyoData || mapData ? drawTokyoMap(tokyoData || mapData, f, W, H) : null,   // TOKYO・湘南の地図(Q)
    bounds: () => cityBounds,      // 地図(Q)用。読み込み前は null
    onTerrain(fn) { onTerrain = fn; if (terrainMesh) fn(terrainMesh); },   // 江の島の地形(走る面)ができたら呼ぶ
    shadowCasters: (focus, radius) => range?.casters(focus, radius) || [],
    update(dt, camera, mirror, all) { if (camera && !mirror) chunks?.update(camera.position); if (camera) range?.update(camera, mirror, all, night); if (camera && !mirror) for (const o of city.userData.lineside || []) o.update(camera.position, night); updateSignals?.(dt, camera); lampCtl?.update?.(dt, camera); updateWaterTime(performance.now() / 1000); if (panorama && camera) { panorama.visible = camera.position.y < 120;   // 高い所から見下ろす時(地図・遠くへ引いた時)は山並みを出さない
      panorama.position.set(camera.position.x, 0, camera.position.z); panorama.updateMatrixWorld(); } },
    setNight(on) { if (on === night) return; night = on; if (city.userData.coastDay) city.userData.coastDay.value = on ? 0 : 1; glow.forEach((m) => { m.emissiveIntensity = on ? 0.85 : 0; if (m.userData.night) m.userData.night.value = on ? 1 : 0; }); lampCtl?.setNight(on); panorama?.userData.setNight(on); foamMesh?.userData.setNight(on); setSeaNight(on); },   // 湘南: 街灯も夜だけ点ける
  };
}

// ---- ほかの地図(富士など)でも湘南と同じ 2D の木を使う。list: [x, y, z, 大きさ(m)] ----
export function treeBillboards(list, name = 'trees') {
  const mat = billboard(new THREE.MeshLambertMaterial({ map: makeTreeAtlas(), alphaTest: 0.5, side: THREE.DoubleSide }));
  const groups = TREE_KINDS.map(() => []), out = [];
  list.forEach((t, i) => groups[(Math.round(t[0] * 31 + t[2] * 17) % TREE_KINDS.length + TREE_KINDS.length) % TREE_KINDS.length].push(t));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
  groups.forEach((g, kind) => {
    if (!g.length) return;
    const m = new THREE.InstancedMesh(treeGeometry(kind), mat, g.length), R = seeded(77 + kind);
    g.forEach(([x, y, z, s], i) => { M.compose(P.set(x, y, z), Q, S.set(s, s, s)); m.setMatrixAt(i, M); C.setHSL(0, 0, 0.85 + R() * 0.2); m.setColorAt(i, C); });
    m.frustumCulled = false; m.name = name; out.push(m);
  });
  return out;
}
