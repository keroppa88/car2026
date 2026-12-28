// 樹種ごとの木の絵(tree-art.js)を、自車に近い分だけ描く。どのマップでも使う(稚内・湘南・富士)
import { artMesh, hash } from './tree-art.js?v=6';

// trees: [{ x, y, z, h(高さ m), kind(ます。小数 .5 = 左右逆), deep(森の奥ほど下が暗い 0〜1), stem(幹を伸ばす m) }]。reach / night: 描く距離 m
// 開発ツール(U)を開いている間は、距離に関係なく全部の木を出す。whole: false = 下草(木ではないので近くだけのまま)
export const showAll = () => !!globalThis.__devTool?.on;
export function treeGrove({ art, trees, sun, name, reach = 260, night = 130, cap = 2500, tone = 1, whole = true, sees = null, fade = 14, every = 6, sure = 45 }) {
  for (const t of trees) { t.size = t.h / art.box[Math.floor(t.kind)][3]; t.w ??= .92 + hash(t.x, t.z, 18) * .16; t.tone = tone * (.86 + hash(t.x, t.z, 5) * .20); t.deep ??= 0; }
  const wood = artMesh(art, sun, whole ? trees.length : Math.min(cap, trees.length), name), CELL = 80, grid = new Map(); wood.mesh.count = 0;
  for (const t of trees) { const k = Math.floor(t.x / CELL) * 65536 + Math.floor(t.z / CELL); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
  let ax = 1e9, az = 1e9, was = null, open = false; const { instanceMatrix, geometry } = wood.mesh, looks = geometry.getAttribute('look');
  return { mesh: wood.mesh, update({ x, z }, dark = false) {
    const all = whole && showAll(); if (was === dark && open === all && (all || Math.hypot(x - ax, z - az) < every)) return; open = all; ax = x; az = z; was = dark; wood.shape.value = dark ? .35 : 1;
    const R = all ? 1e6 : dark ? night : reach, pick = [];
    if (all) for (const t of trees) pick.push([Math.hypot(t.x - x, t.z - z), t]);
    else for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) for (const t of grid.get(i * 65536 + j) || []) { const d = Math.hypot(t.x - x, t.z - z); if (d < R && !(sees && d > sure && !sees(t.x, t.z, t.y + t.h, 4))) pick.push([d, t]); }
    pick.sort((a, b) => a[0] - b[0]);   // 手前から描く(隠れた所を塗らない)
    const n = Math.min(pick.length, all ? trees.length : cap); for (let i = 0; i < n; i++) wood.set(i, pick[i][1], pick[i][1].size * Math.min(1, .25 + (R - pick[i][0]) / fade));   // 遠いふちでは小さく生える(fade m かけて)
    wood.mesh.count = n; wood.mesh.visible = n > 0; instanceMatrix.updateRange.count = n * 16; looks.updateRange.count = n * 3; wood.done();   // 使う分だけ送る
  } };
}
