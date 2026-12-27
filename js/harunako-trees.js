// 榛名湖の木とササ(利用者の絵と割合)。木の位置と高さは今のまま、樹種と絵だけを入れ替える。
// ます: 0-2 ミズナラ(幹の太い巨木の絵は使わない: 利用者の指示), 3-5 イタヤカエデ, 6-7 サワグルミ, 8-9 ハルニレ, 10 コナラ, 11 クリ, 12 シラカンバ, 13 低木, 14-15 ミヤコザサ
import * as THREE from '../lib/three.module.js';
import { loadArt, assignSpecies, unlike, tally, hash, lump, artMesh } from './tree-art.js?v=4';

const REACH = { day: 90, night: 50 };   // ササを描く距離 m
const bareMap = (url) => new THREE.ImageLoader().loadAsync(url).then((im) => { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0); const p = c.getImageData(0, 0, im.width, im.height).data, x0 = -1225.28, z0 = -2159.91, S = 1.6; return (x, z) => { const i = Math.floor((x - x0) / S), j = Math.floor((z - z0) / S); return i >= 0 && j >= 0 && i < im.width && j < im.height && p[(j * im.width + i) * 4] > 90; }; });

export async function lakeTrees(course, sun, data) {
  const [art, bare] = await Promise.all([loadArt('picture/harunako/trees.webp?v=2'), bareMap('map/harunako-bare.png?v=1')]);
  const { scenery, route, tangents, roadHalf, lakes } = course, H = course.groundHeightAt, step = THREE.MathUtils.smoothstep;
  for (const o of scenery.children.filter((q) => q.name === 'akagi-trees')) { scenery.remove(o); o.dispose?.(); }

  const grid = (list, C) => { const g = new Map(), key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C); for (const p of list) { const k = key(p.x, p.z); if (!g.has(k)) g.set(k, []); g.get(k).push(p); } return (x, z) => { const o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) o.push(...(g.get(key(x + a * C, z + b * C)) || [])); return o; }; };
  const roadNear = grid(route.map((p, i) => ({ x: p.x, z: p.z, i })), 24), toRoad = (x, z) => { let d = 99; for (const p of roadNear(x, z)) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); return d - roadHalf; };
  const inside = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [u, v] = pts[j]; if ((b > z) !== (v > z) && x < (u - a) * (z - b) / (v - b) + a) c = !c; } return c; };
  const water = Math.min(...lakes.map((l) => l.y)), inLake = (x, z) => H(x, z) < water + .15 || lakes.some((l) => inside(l.pts, x, z));
  const homes = []; for (const B of data.bldgs || []) for (const p of B.parts) { if (p.c) homes.push({ x: p.c[0], z: p.c[1], a: p.a, L: p.L / 2, W: p.W / 2 }); else if (p.poly) { const X = p.poly.map((q) => q[0]), Z = p.poly.map((q) => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z); homes.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, a: 0, L: (x1 - x0) / 2, W: (z1 - z0) / 2 }); } }
  const homeNear = grid(homes, 60), atHome = (x, z, m) => homeNear(x, z).some((h) => { const dx = x - h.x, dz = z - h.z, s = Math.sin(h.a), c = Math.cos(h.a); return Math.min(Math.max(Math.abs(dx * c - dz * s) - h.L, Math.abs(dx * s + dz * c) - h.W), Math.max(Math.abs(dx * s + dz * c) - h.L, Math.abs(dx * c - dz * s) - h.W)) < m; });

  // ---- 樹種 ---- 谷・平地寄りにサワグルミとハルニレ、斜面と林のふちにカエデ、日当たりのよい建物・道のまわりにその他。ミズナラが骨格
  const trees = course.treePts.map(([x, y, z, h]) => {
    let ring = 0; for (let a = 0; a < 6; a++) ring += H(x + Math.cos(a * 1.047) * 28, z + Math.sin(a * 1.047) * 28) / 6;
    const y0 = H(x, z), slope = Math.hypot(H(x + 6, z) - y0, H(x, z + 6) - y0) / 6; return { x, y, z, h, slope, hollow: ring - y0, up: y0 - water, d: toRoad(x, z), town: homeNear(x, z).length };
  });
  assignSpecies(trees, [
    { name: 'ミズナラ', share: .40, cells: [[2, .44], [0, .32], [1, .24]] },
    { name: 'イタヤカエデ', share: .25, cells: [[3, .34], [4, .33], [5, .33]], fit: (t) => .5 + step(t.slope, .08, .35) + .5 * (1 - step(t.d, 5, 12)) },
    { name: 'サワグルミ', share: .125, cells: [[6, .5], [7, .5]], fit: (t) => .05 + 1.5 * step(t.hollow, .2, 3) + .5 * (1 - step(t.up, 2, 9)) },
    { name: 'ハルニレ', share: .125, cells: [[8, .5], [9, .5]], fit: (t) => .10 + (1 - step(t.slope, .05, .22)) * (1.3 - step(t.up, 4, 20)) },
    { name: 'コナラ・クリ・シラカンバ', share: .10, cells: [[10, .34], [11, .30], [12, .36]], fit: (t) => .15 + Math.min(1, t.town * .4) + .3 * (1 - step(t.d, 3, 8)) },
  ]);
  unlike(trees, { cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], twins: [[2, 10]], away: (t) => t.d, edge: 16, apart: 32 });   // 幹が見える道ぎわでは、同じ絵を並べない(2 と 10 は色ちがいの同じ形)
  for (const t of trees) { const b = art.box[Math.floor(t.kind)]; t.size = t.h / b[3]; t.w = .92 + hash(t.x, t.z, 18) * .16; t.tone = .84 + hash(t.x, t.z, 5) * .22; t.deep = step(t.d, 4, 14) * .55; }
  const wood = artMesh(art, sun, trees.length, 'akagi-trees'); trees.forEach((t, i) => wood.set(i, t, t.size)); wood.done(); scenery.add(wood.mesh);

  // ---- ミヤコザサ(と、まばらな低木) ---- 林の中(木の足元)と、林のそばの道わきの斜面に敷く
  const treeNear = grid(trees, 9), cars = grid((data.parkCarsExact || []).map(([x, z]) => ({ x, z })), 8), spots = [], floor = [], used = new Map();
  // 群落: 1.2m おきに、道のふちから 15m までを切れ目なく。ところどころ(むら)で途切れる。ふちは低くなる
  for (let i = 0; i < route.length; i++) for (const side of [-1, 1]) for (let row = 0; row < 11; row++) for (let k = 0; k < 2; k++) {
    const p = route[i], n = tangents[i], o = roadHalf + 2.5 + row * 1.2 + (hash(i, side * 7 + row, 70 + k) - .5) * .9, f = (k + hash(i, side * 9 + row, 80 + k)) * 1.5; spots.push([p.x + n.x * side * o - n.z * f, p.z + n.z * side * o + n.x * f]);
  }
  for (const t of trees) if (t.d > 13) for (let k = 0; k < 5; k++) { const a = hash(t.x, t.z, 50 + k) * 6.283, r = .7 + hash(t.x, t.z, 60 + k) * 3; spots.push([t.x + Math.cos(a) * r, t.z + Math.sin(a) * r]); }
  for (const [x, z] of spots) {
    const patch = lump(x, z, 9, 3) * .65 + lump(x, z, 24, 4) * .35 - .27; if (patch < 0) continue;
    const k = Math.floor(x / 1.05) * 100003 + Math.floor(z / 1.05); if (used.has(k)) continue; const d = toRoad(x, z); if (d < 2.3 || bare(x, z) || inLake(x, z) || course.onDeck?.(x, z)) continue;   // onDeck: 斜面から切り出した脇道の上
    let tree = 99; for (const t of treeNear(x, z)) tree = Math.min(tree, Math.hypot(t.x - x, t.z - z)); if (tree > 8.8) continue;   // 林の中と、林のすぐそばの斜面だけ
    const y = H(x, z), gx = (H(x + 1.2, z) - H(x - 1.2, z)) / 2.4, gz = (H(x, z + 1.2) - H(x, z - 1.2)) / 2.4; if (Math.hypot(gx, gz) > .8) continue;
    if (atHome(x, z, 1.2) || cars(x, z).some((c) => Math.hypot(c.x - x, c.z - z) < 3)) continue;
    used.set(k, 1); const a = hash(x, z, 1), b = hash(x, z, 2), shrub = a < .018, kind = shrub ? 13 : a < .5 ? 14 : 15, low = Math.min(step(patch, 0, .10), 1 - step(tree, 5, 8) * .6), h = shrub ? 1.1 + b * .7 : (.64 + b * .38) * (.55 + .45 * low);
    floor.push({ x, y: y - .10, z, gx, gz, h, kind: kind + (hash(x, z, 3) < .5 ? .5 : 0), size: h / art.box[kind][3], w: shrub ? 1 : 1.35, tone: .54 + lump(x, z, 5, 6) * .20 + hash(x, z, 4) * .12, deep: 0 });
  }
  const grass = artMesh(art, sun, Math.min(7000, floor.length), 'harunako-sasa'); scenery.add(grass.mesh); grass.mesh.material.customProgramCacheKey = () => 'tree-art-floor';
  document.body.dataset.lakeSpecies = JSON.stringify({ ...tally(trees), 木: trees.length, ササ: floor.length });
  let at = null, was = null;
  return { update(camera, night) {
    wood.shape.value = grass.shape.value = night ? .35 : 1; const p = camera.position, R = night ? REACH.night : REACH.day; if (at && was === night && Math.hypot(p.x - at.x, p.z - at.z) < 8) return;
    at = { x: p.x, z: p.z }; was = night; const pick = []; for (const t of floor) { const dx = t.x - p.x, dz = t.z - p.z; if (Math.abs(dx) < R && Math.abs(dz) < R) { const d = Math.hypot(dx, dz); if (d < R) pick.push([d, t]); } }
    pick.sort((a, b) => a[0] - b[0]); const n = Math.min(pick.length, 7000); for (let i = 0; i < n; i++) grass.set(i, pick[i][1], pick[i][1].size * Math.min(1, .1 + (R - pick[i][0]) / 22)); grass.mesh.count = n; grass.done();
  } };
}
