// 富士スピードウェイ: 森の木(樹種ごとの絵)・下草・ガードレールの根元の草と、芝・森・舗装のさかい目のぼかし。木の位置と本数は変えない。
import * as T from '../lib/three.module.js';
import { loadArt, hash } from './tree-art.js?v=5';
import { treeGrove } from './tree-grove.js?v=3';
import { grassTufts } from './grass-tufts.js?v=2';

// 絵(赤城山と共用)のます: コナラ・ミズナラ、カエデ、クリ、サワグルミ
const WOODS = [[0, 14], [1, 12], [4, 16], [7, 11], [8, 10], [10, 9], [3, 6], [6, 10], [5, 6], [11, 6]], SUM = WOODS.reduce((s, w) => s + w[1], 0);

export async function fujiTrees(course, sun) {
  const art = await loadArt('picture/akagi/trees.webp?v=11'), ground = course.groundHeightAt, half = (k) => k < .5 ? .5 : 0;
  // となり(15 m まで)と同じ絵にしない
  const spots = new Map(), at = (x, z) => Math.floor(x / 15) * 65536 + Math.floor(z / 15);
  const trees = course.trees.map(([x, z, size]) => {
    const used = new Set(), i = Math.floor(x / 15), j = Math.floor(z / 15);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of spots.get((i + a) * 65536 + j + b) || []) if (Math.hypot(o[0] - x, o[1] - z) < 15) used.add(o[2]);
    let kind = 0; for (let n = 0; n < 9; n++) { let r = hash(x, z, 30 + n) * SUM; for (const [c, w] of WOODS) { kind = c; if ((r -= w) < 0) break; } if (!used.has(kind)) break; }
    const k = at(x, z); if (!spots.has(k)) spots.set(k, []); spots.get(k).push([x, z, kind]);
    return { x, y: ground(x, z) - .3, z, h: size * (.86 + hash(x, z, 2) * .26), kind: kind + half(hash(x, z, 3)), deep: .45 + .45 * hash(x, z, 4) };
  });
  // 下草: 木のまわり(森の色の所だけ)に、低木とササ
  const wild = forestTest(course.landcover), low = [];
  for (const t of trees) for (let n = 0; n < 2; n++) {
    const a = hash(t.x, t.z, 40 + n) * 6.28, d = 2 + hash(t.x, t.z, 50 + n) * 5.5, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (!wild(x, z)) continue;
    const sasa = hash(x, z, 6) < .45; low.push({ x, y: ground(x, z) - .12, z, h: sasa ? .7 + hash(x, z, 7) * .6 : 1.1 + hash(x, z, 7) * 1.7, kind: (sasa ? 14 : 12) + Math.floor(hash(x, z, 8) * 2) + half(hash(x, z, 9)) });
  }
  // ガードレールの根元の草
  const foot = [];
  for (const line of course.fences || []) for (let k = 0; k + 1 < line.length; k++) {
    const [a, b] = [line[k], line[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < l; d += .7) {
      const q = d + hash(a[0], d, 11) * .7, x = a[0] + (b[0] - a[0]) * q / l, z = a[1] + (b[1] - a[1]) * q / l; if (hash(x, z, 12) < .35) continue;
      const o = (hash(x, z, 13) - .5) * .5, u = x - (b[1] - a[1]) / l * o, v = z + (b[0] - a[0]) / l * o; if (!wild.green(u, v)) continue;
foot.push([u, ground(u, v) - .04, v, hash(u, v, 15) * 3.14, .45 + hash(u, v, 16) * .5, .16 + hash(u, v, 14) * .24]);
    }
  }
  const groves = [treeGrove({ art, trees, sun, name: 'fuji-trees', reach: 900, night: 420, cap: 2100 }), treeGrove({ art, trees: low, sun, name: 'fuji-undergrowth', reach: 260, night: 90, cap: 1300, tone: .9, whole: false }), grassTufts({ spots: foot, name: 'fuji-fence-grass', reach: 95, night: 0, cap: 1200 })];
  for (const g of groves) course.scenery.add(g.mesh);
  softEdges(course.ground.material);
  document.body.dataset.fujiTrees = [trees.length, low.length, foot.length].join();
  return { update({ position }, dark) { for (const g of groves) g.update(position, dark); } };
}

// 塗り分け図から: そこが森か / green: 芝か森か
function forestTest({ image, x0, z0, W, H, px } = {}) {
  if (!image) { const f = () => true; f.green = f; return f; }
  const w = W >> 1, h = H >> 1, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0, w, h);
  const p = c.getImageData(0, 0, w, h).data, pick = (x, z) => { const i = Math.floor((x - x0) / px / 2), j = Math.floor((z - z0) / px / 2); return i < 0 || j < 0 || i >= w || j >= h ? -1 : (j * w + i) * 4; };
  const f = (x, z) => { const k = pick(x, z); return k >= 0 && p[k] < 90 && p[k + 1] - p[k] > 45; };
  f.green = (x, z) => { const k = pick(x, z); return k >= 0 && p[k + 1] - p[k] > 30; };
  return f;
}

// 色のさかい目: 芝と森はふらふらと混ぜ、芝と舗装は草のふち程度(20 cm ほど)に乱す。むらは 1 枚の絵から取る(計算で作ると重い)
function softEdges(m) {
  const N = 128, bytes = new Uint8Array(N * N * 4); let q = 77; for (let i = 0; i < bytes.length; i++) bytes[i] = (q = Math.imul(q, 1664525) + 1013904223 | 0) >>> 24;
  const grain = new T.DataTexture(bytes, N, N); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapNearestFilter; grain.generateMipmaps = true; grain.needsUpdate = true;
  const [w, h] = m.userData.span;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.grain = { value: grain };
    sh.vertexShader = 'varying vec2 land;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nland = position.xz;');
    sh.fragmentShader = `varying vec2 land; uniform sampler2D grain;
      float leafy(vec3 c){ return smoothstep(.03, .10, c.g - max(c.r, c.b)); }
    ` + sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec2 perM = vec2(${1 / w}, ${-1 / h}); vec4 big = texture2D(grain, land * .0026) - .5, small = texture2D(grain, land * .055) - .5;
        vec3 here = texture2D(map, vMapUv + perM * (small.xy + small.wz * .4) * .8).rgb;
        if (leafy(here) > .5) {
          vec3 wide = texture2D(map, vMapUv + perM * (big.xy * 4.5 + small.xy * 2.)).rgb;
          if (wide.r < wide.g * .53) here = wide;   // 舗装の色は混ぜない
          float woods = 1. - smoothstep(.08, .20, here.r);
          here = mix(here, vec3(.074, .088, .034) * (1. + 1.1 * small.z + .8 * big.w), woods * .74) * (1. + big.z * .24);   // 森の中の地面: 落ち葉の混じった暗い草
        }
        diffuseColor.rgb *= here;
      #endif`);
  };
  m.customProgramCacheKey = () => 'fuji-soft-edges'; m.needsUpdate = true;
}
