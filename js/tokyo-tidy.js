// TOKYO: 整えた道路・横断歩道・停止線・柱(map/nihonbashi-tidy.json、tools/tokyo_tidy/build.py で作る)を、地図データへ入れる
import * as THREE from '../lib/three.module.js';

export function applyTidy(data, tidy, street) {
  if (tidy.fill) tidy.pwalk = tidy.pwalk.concat(tidy.fill);   // 橋の車道と歩道のすき間をふさぐ歩道
  for (const r of data.roads) if (r.bridge) r.flat = true;   // 橋の手すりは、歩道の外側に付ける(tidy.rails)
  Object.assign(data, { carriage: tidy.carriage, pwalk: tidy.pwalk, walkTop: tidy.walkTop, railBlocks: tidy.railBlocks, pillars: tidy });
  for (const [i, [pts, junctions]] of Object.entries(tidy.roadPts || {})) Object.assign(data.roads[i], { pts, junctions });   // 中心線の細かい折れをならした道
  const gone = new Set(tidy.drop);
  data.roads.forEach((r, i) => { r.ed = tidy.edges?.[i]; r.quiet = tidy.quiet?.[i]; });
  data.roads = data.roads.filter((r, i) => !gone.has(i));
  data.buildings.forEach((b, i) => { b.front = tidy.fronts?.[i]; });
  street[1].markings = { crosswalks: tidy.crosswalks, stoplines: tidy.stoplines, manual: 1e9 };   // 位置も長さも確かめ済み
  for (const k of ['lamps', 'car', 'ped']) if (tidy[k]) street[1][k] = tidy[k];
  if (tidy.lines) data.lines = tidy.lines;
  if (tidy.trees) { data.trees = []; data.strips = []; data.streetTrees = tidy.trees; }
  if (tidy.medians) { data.medians = tidy.medians; data.medianH = tidy.medianH; }
}

// 車道の面(三角形)
export function carriageFaces(data, out, y = .04) {
  const v2 = ([x, z]) => new THREE.Vector2(x, z);
  for (const { o, h } of data.carriage) {
    const V = [...o, ...h.flat()]; let t; try { t = THREE.ShapeUtils.triangulateShape(o.map(v2), h.map((r) => r.map(v2))); } catch { continue; }
    for (const f of t) for (const k of f) out.push(V[k][0], y, V[k][1]);
  }
}

// 車道かどうか: 1m 角の升目(1 升 1 ビット)。横の線ごとに多角形の中を塗る。grow: まわりへ広げる幅 m
export function carriageMask(data, X0, Z0, W, H) {
  const bits = new Uint8Array((W * H >> 3) + 1), set = (i) => { bits[i >> 3] |= 1 << (i & 7); };
  for (const { o, h } of data.carriage) {
    const rings = [o, ...h]; let a = Infinity, b = -Infinity; for (const [, z] of o) { a = Math.min(a, z); b = Math.max(b, z); }
    for (let j = Math.max(0, Math.floor(a - Z0)); j <= Math.min(H - 1, Math.ceil(b - Z0)); j++) {
      const z = Z0 + j + .5, xs = [];
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [x0, z0] = r[k], [x1, z1] = r[i]; if ((z0 > z) !== (z1 > z)) xs.push(x0 + (x1 - x0) * (z - z0) / (z1 - z0)); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil(xs[k] - X0 - .5)); i <= Math.min(W - 1, Math.floor(xs[k + 1] - X0 - .5)); i++) set(j * W + i);
    }
  }
  return (x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); if (i < 0 || j < 0 || i >= W || j >= H) return false; const k = j * W + i; return (bits[k >> 3] >> (k & 7) & 1) === 1; };
}

// 柱とはり。colour は頂点の色。角を少し落とした柱に見えるよう、上に受けの張り出しを付ける
export function buildPillars(tidy, g, depth) {
  const TILE = 360, tiles = new Map();
  const put = (x, z, y0, y1, ang, w, d, c, w1 = w) => {   // w: 下の幅(道の横向き)、w1: 上の幅
    const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); if (!tiles.has(k)) tiles.set(k, { p: [], n: [], c: [] }); const o = tiles.get(k);
    const tx = Math.sin(ang), tz = Math.cos(ang), nx = tz, nz = -tx, at = (s, t, y, ww) => [x + nx * s * ww / 2 + tx * t * d / 2, y, z + nz * s * ww / 2 + tz * t * d / 2];
    const face = (a, b, e, f, n, m) => { for (const v of [a, b, e, a, e, f]) { o.p.push(...v); o.n.push(...n); const k = c * m * (v[1] < 1 ? .8 : 1); o.c.push(k, k * .99, k * .96); } };
    for (const s of [-1, 1]) { face(at(s, -1, y0, w), at(s, 1, y0, w), at(s, 1, y1, w1), at(s, -1, y1, w1), [nx * s, 0, nz * s], 1); face(at(-1, s, y0, w), at(1, s, y0, w), at(1, s, y1, w1), at(-1, s, y1, w1), [tx * s, 0, tz * s], .96); }
    face(at(-1, -1, y0, w), at(1, -1, y0, w), at(1, 1, y0, w), at(-1, 1, y0, w), [0, -1, 0], .45); face(at(-1, -1, y1, w1), at(1, -1, y1, w1), at(1, 1, y1, w1), at(-1, 1, y1, w1), [0, 1, 0], 1);
  };
  for (const [x, z, a, w, d, top] of tidy.piers) put(x, z, -depth, top, a, w, d, .50);
  for (const [x, z, a, w, d, lo, hi] of tidy.beams) { const m = (lo + hi) / 2; put(x, z, lo, m, a, Math.max(1.5, w - 2.4), d, .52, w); put(x, z, m, hi, a, w, d, .52); }
  for (const [x, z, a, w, d, top] of tidy.railPiers) { put(x, z, -.3, top - .5, a, w, d, .47); put(x, z, top - .5, top, a, w, d + .1, .47, w * 2.4); }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const o of tiles.values()) {
    const b = new THREE.BufferGeometry(); for (const [k, v] of [['position', o.p], ['normal', o.n], ['color', o.c]]) b.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
    const m = new THREE.Mesh(b, mat); m.name = 'tokyo-pillars'; m.matrixAutoUpdate = false; m.userData.noLift = true; m.renderOrder = -1.7; g.add(m);
  }
}

// 歩道の敷石: 60 × 30cm の石を半分ずつずらして並べ、1 枚ごとに少し色を変える。遠くではならす
export function paving(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 stoneAt;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nstoneAt = (modelMatrix * vec4(transformed, 1.)).xz;');
    sh.fragmentShader = 'varying vec2 stoneAt;\nfloat stone(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = stoneAt / vec2(.6, .3); q.x += .5 * mod(floor(q.y), 2.); vec2 w = fwidth(q), e = abs(fract(q) - .5), c = floor(q); float near = 1. - smoothstep(.15, .7, max(w.x, w.y));
        float patch_ = stone(floor(stoneAt / 14.)), joint = max(smoothstep(.5 - .015 - w.x, .5, e.x), smoothstep(.5 - .03 - w.y, .5, e.y));
        diffuseColor.rgb *= 1. + (patch_ - .5) * .14; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, .97, .90), step(.72, patch_)); diffuseColor.rgb *= 1. + near * ((stone(c) - .5) * .16 - joint * .22); }`);
  };
  m.customProgramCacheKey = () => 'tokyo-paving';
}

// 市場の跡地: 残ったコンクリートの床・はがした跡の土・建物の柱の列の跡
export function bareGround(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 bareAt;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nbareAt = (modelMatrix * vec4(transformed, 1.)).xz;');
    sh.fragmentShader = `varying vec2 bareAt; float br(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(br(i), br(i + vec2(1., 0.)), f.x), mix(br(i + vec2(0., 1.)), br(i + 1.), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = mat2(.71, .70, -.70, .71) * bareAt; float w = length(fwidth(p)), near = 1. - smoothstep(.4, 2.5, w), lump = bn(p / 34.) * .6 + bn(p / 9.) * .3 + bn(p / 2.3) * .1 * near;
        vec3 slab = vec3(.275, .265, .245) * (.86 + .24 * br(floor(p / vec2(9., 6.)))), soil = vec3(.195, .155, .112) * (.8 + .4 * bn(p / 3.)), dark = vec3(.12, .116, .112);
        vec2 e = abs(fract(p / vec2(9., 6.)) - .5) * vec2(9., 6.); slab *= 1. - .30 * near * smoothstep(.12 + w, 0., min(4.5 - e.x, 3. - e.y));
        float rows = step(.62, br(floor(p / 60.))) * step(.5, fract(p.y / 5.)) * step(.35, bn(p / vec2(3., 1.2)));
        diffuseColor.rgb = mix(soil, slab, smoothstep(.44, .52, lump)); diffuseColor.rgb = mix(diffuseColor.rgb, dark, max(rows * .55, smoothstep(.70, .76, bn(p / 46. + 9.)) * .75)); }`);
  };
  m.customProgramCacheKey = () => 'tokyo-bare';
}

const NOISE = `float wn(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float wv(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wn(i), wn(i + vec2(1., 0.)), f.x), mix(wn(i + vec2(0., 1.)), wn(i + 1.), f.x), f.y); }\n`;
// 川・堀の水面: 真上からは深い色、遠くは空の色。岸の影と橋の影は、ぼかして焼き付けた絵(tools/tokyo_tidy/waterlook.py)。さざ波でゆらぐ。夜は暗く
let bank = null;
export function cityWater(m, still = 0) {
  if (!bank) { bank = new THREE.TextureLoader().load('picture/tokyo/water.webp?v=7'); bank.flipY = false; bank.generateMipmaps = false; bank.minFilter = THREE.LinearFilter; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.bank = { value: bank };
    sh.uniforms.flow = { get value() { return performance.now() / 1000 % 4000; } };
    sh.vertexShader = 'varying vec3 waterAt;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nwaterAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'varying vec3 waterAt; uniform float flow; uniform sampler2D bank;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = waterAt.xz; float d = length(vViewPosition), near = 1. - smoothstep(60., 260., d), t = flow; vec3 eye = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
        float a = wv(p * vec2(.55, .9) + vec2(t * .35, t * .12)) + .5 * wv(p * vec2(1.7, 1.2) - vec2(t * .5, -t * .3)), streak = wv(p * vec2(.018, .05) + t * .01), fres = pow(1. - clamp(dot(eye, up), 0., 1.), 3.2);
        float shine = clamp(fres * 1.05 + (a - .75) * mix(.07, .17, near) * ${still ? '.45' : '1.'} + (streak - .5) * .16, 0., 1.); diffuseColor.rgb = mix(${still ? 'vec3(.030, .062, .064)' : 'vec3(.040, .078, .086)'}, texture2D(bank, (p + vec2(a - .75, .75 - a) * 1.2 * near - vec2(-2154.64, -2994.92)) / vec2(4308., 5988.)).rgb * .5 + (wn(gl_FragCoord.xy * .37) - .5) * .012, shine); diffuseColor.r = min(diffuseColor.r, max(diffuseColor.b * .55, diffuseColor.b - .12)); }`);   // 青みを残す: 映像処理が、青い所を水と見なす
  };
  m.customProgramCacheKey = () => 'tokyo-water4' + still;
}
// 石垣(堀)・護岸(川)の壁。moat: 大小の石を積んだ壁
export function bankWall(m, moat) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 bankAt;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nbankAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'varying vec3 bankAt;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 dx = dFdx(bankAt), dy = dFdy(bankAt), n = normalize(cross(dx, dy) + 1e-6); vec2 q = vec2(dot(bankAt, normalize(vec3(n.z, 0., -n.x) + 1e-5)), bankAt.y); float near = 1. - smoothstep(.05, .35, length(fwidth(q)));
        ${moat ? 'vec2 s = q / vec2(1.15, .62); s.x += .5 * mod(floor(s.y), 2.) + .25 * wn(vec2(floor(s.y), 3.)); vec2 e = abs(fract(s) - .5); float gap = max(smoothstep(.44, .5, e.x), smoothstep(.40, .5, e.y)); diffuseColor.rgb *= (.72 + .5 * wn(floor(s))) * (1. - gap * .55 * near);' : 'float seam = smoothstep(.485, .5, abs(fract(q.x / 6.) - .5)); diffuseColor.rgb *= (.85 + .28 * wv(q * vec2(.5, .25))) * (1. - seam * .4 * near);'}
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.52, .58, .46), smoothstep(${moat ? '-1.6, -2.9' : '-3.4, -4.8'}, bankAt.y)); }`);
  };
  m.customProgramCacheKey = () => 'tokyo-bank' + (moat ? 1 : 0);
}
