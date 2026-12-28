// 樹種ごとの木の絵(4 × 4 ます。tools/trees/pack.py で作る)と、樹種の割り当て。赤城山・榛名湖で使う
import * as THREE from '../lib/three.module.js';

// 絵を読みこむ。返す: { map, box }。box[k]: ますの中で絵のある範囲 [左, 右, 下, 上](0〜1)
export const loadArt = (url) => new THREE.TextureLoader().loadAsync(url).then((map) => {
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const N = 128, S = N * 4, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true }), box = []; c.drawImage(map.image, 0, 0, S, S); const p = c.getImageData(0, 0, S, S).data;
  for (let k = 0; k < 16; k++) {
    let x0 = N, x1 = 0, y0 = N; const ox = (k % 4) * N, oy = (k >> 2) * N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (p[((oy + y) * S + ox + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
    box[k] = [Math.max(0, (x0 - 1) / N), Math.min(1, (x1 + 2) / N), 0, Math.min(1, 1 - (y0 - 1) / N)];
  }
  return { map, box };
});

export const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
export const lump = (x, z, s, k) => { const i = Math.floor(x / s), j = Math.floor(z / s), a = x / s - i, b = z / s - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v; };

// 樹種の割り当て。species: [{ name, share(全体の割合), cells: [[ます, 重み], ...], fit(t) → その場所の合いやすさ 0〜 }]
// 場所に合う所へ寄せながら、全体の割合は share どおりにする。数本ずつまとまって混ざる。kindOf がもう決まっている木は触らない
export function assignSpecies(list, species) {
  const todo = list.filter((t) => !t.kindOf), fits = todo.map((t) => species.map((s) => Math.max(1e-4, s.fit ? s.fit(t) : 1))), luck = todo.map((t) => species.map((s, k) => 1.5 * lump(t.x, t.z, 15, 20 + k) - Math.log(-Math.log(hash(t.x, t.z, 40 + k) * .9998 + .0001)) * .30)), push = species.map((s) => Math.log(s.share)), pick = new Int8Array(todo.length);
  for (let pass = 0; pass < 40; pass++) {
    const n = species.map(() => 0);
    todo.forEach((t, i) => { let b = -1e9, w = 0; for (let k = 0; k < species.length; k++) { const v = push[k] + Math.log(fits[i][k]) + luck[i][k]; if (v > b) { b = v; w = k; } } pick[i] = w; n[w]++; });
    species.forEach((s, k) => { push[k] += Math.max(-1, Math.min(1, Math.log(s.share * todo.length / Math.max(1, n[k])))) * .5; });
  }
  todo.forEach((t, i) => { const s = species[pick[i]]; t.kindOf = s.name; let r = hash(t.x, t.z, 13) * s.cells.reduce((a, [, w]) => a + w, 0); for (const [c, w] of s.cells) { t.kind = c; if ((r -= w) <= 0) break; } });
  for (const t of todo) if (hash(t.x, t.z, 8) < .5) t.kind += .5;   // 小数 .5 = 左右逆
}
export const tally = (list) => { const n = {}; for (const t of list) n[t.kindOf] = (n[t.kindOf] || 0) + 1; return n; };

// 絵のますを選ぶ頂点の計算(attribute vec3 look、uniform vec4 box[16] を使う)。leafAt: 板の上の位置(横 -.5〜.5、縦 0〜1)
export const CELL_GLSL = 'float cell = floor(look.x); vec4 fit = box[int(cell)]; vec2 on = vec2(mix(fit.x, fit.y, uv.x), mix(fit.z, fit.w, uv.y)); bool flip = fract(look.x) > .25; vMapUv = vec2(mod(cell, 4.) + mix(.004, .996, on.x), 3. - floor(cell / 4.) + mix(.002, .996, on.y)) * .25;';

// 木や草をまとめて描く板。set(i, t, s): i 番目に t { x, y, z, w, kind, tone, deep, gx, gz } を大きさ s で置く。deep: 森の奥ほど下が暗い(0〜1)。gx, gz: 地面の傾き(根元を地面に沿わせる)。stem: 枝より下の幹だけを伸ばす長さ m(枝葉の大きさは変えず、持ち上がる)
const KNEE = .13;   // 根元から枝分かれまで(絵の高さに対する割合)
export function artMesh(art, sun, size, name) {
  const shape = { value: 1 }, m = new THREE.MeshLambertMaterial({ map: art.map, alphaTest: .5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { texels: { value: art.texels || 2048 }, sun: { value: sun }, shape, box: { value: art.box.map((b) => new THREE.Vector4(...b)) } });
    sh.vertexShader = 'attribute vec3 look; uniform vec4 box[16]; uniform vec3 sun; varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n' + CELL_GLSL)
      .replace('#include <project_vertex>', `
        vec2 leafAt = vec2((on.x - .5) * (flip ? -1. : 1.), on.y); vec4 foot = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float size = length(instanceMatrix[1].xyz), wide = length(instanceMatrix[0].xyz);
        vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]) + vec3(1e-5, 0., 0.));
        vec4 mvPosition = viewMatrix * vec4(foot.xyz + right * leafAt.x * wide + vec3(0., leafAt.y * size + (uv.y > .01 ? instanceMatrix[1].w : 0.) + dot(right.xz, instanceMatrix[2].xy) * leafAt.x * wide, 0.), 1.);
        gl_Position = projectionMatrix * mvPosition; vTone = look.y; vDeep = look.z; vPart = vec2(leafAt.x * 2., leafAt.y);
        vec3 back = normalize(vec3(viewMatrix[0][2], 0., viewMatrix[2][2]) + vec3(0., 0., 1e-5)); vSun = vec3(dot(right, sun), sun.y, dot(back, sun));`);
    sh.fragmentShader = 'varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart; uniform float shape, texels;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 a = dFdx(vMapUv) * texels, b = dFdy(vMapUv) * texels; diffuseColor.a *= 1. + .20 * max(0., .5 * log2(max(dot(a, a), dot(b, b)))); }
        if (diffuseColor.a < .5) discard;
        vec2 q = vec2(vPart.x * 1.05, (vPart.y - .58) * 2.3); float rr = min(dot(q, q), 1.); vec3 round = vec3(q * inversesqrt(max(dot(q, q), 1.)), sqrt(1. - rr));
        diffuseColor.rgb *= vTone * mix(1., mix(.50, 1.10, smoothstep(-.55, 1., dot(round, vSun))), shape) * mix(1., mix(.16, 1., smoothstep(.34, .90, vPart.y)), vDeep);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;');
  };
  m.customProgramCacheKey = () => 'tree-art'; m.userData.art = true;
  const quad = new THREE.BufferGeometry(), looks = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, KNEE, 0, -.5, KNEE, 0, .5, 1, 0, -.5, 1, 0], 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, KNEE, 0, KNEE, 1, 1, 0, 1], 2)); quad.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3)); quad.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]); quad.setAttribute('look', looks);
  const mesh = new THREE.InstancedMesh(quad, m, size), M = mesh.instanceMatrix.array; mesh.name = name; mesh.frustumCulled = false;
  mesh.computeBoundingBox = () => { mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-900, 0, -900), new THREE.Vector3(900, 400, 900)); }; mesh.computeBoundingSphere = () => { mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); };
  const set = (i, t, s) => { const o = i * 16; M.fill(0, o, o + 16); M[o] = s * t.w; M[o + 5] = M[o + 10] = s; M[o + 7] = t.stem ? t.stem * Math.min(1, s / t.size) : 0; M[o + 8] = t.gx || 0; M[o + 9] = t.gz || 0; M[o + 12] = t.x; M[o + 13] = t.y; M[o + 14] = t.z; M[o + 15] = 1; looks.setXYZ(i, t.kind, t.tone, t.deep); };
  return { mesh, shape, set, done: () => { mesh.instanceMatrix.needsUpdate = looks.needsUpdate = true; } };
}

// 幹が見える道ぎわ(道のふちから edge m まで)で、同じ絵の木を並べない。道に近い木から順に見て、apart m 以内に同じ絵があれば、
// 道から離れた所の木と絵を取りかえる(全体の割合は変わらない)。twins: 色ちがいの同じ形の組 / thick: 道のすぐわき(6m まで)には使わない絵
export function unlike(list, { cells, twins = [], away, edge, apart, thick = [] }) {
  const cell = (t) => Math.floor(t.kind), group = (c) => twins.find((g) => g.includes(c)) ?? [c], spots = new Map(), at = (x, z) => Math.floor(x / apart) + ',' + Math.floor(z / apart);
  const near = list.filter((t) => away(t) < edge).sort((a, b) => away(a) - away(b)), far = list.filter((t) => away(t) >= edge);
  for (const t of near) {
    const room = cells.map(() => apart);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of spots.get(at(t.x + i * apart, t.z + j * apart)) ?? []) { const r = Math.hypot(o.x - t.x, o.z - t.z); for (const c of group(cell(o))) { const k = cells.indexOf(c); room[k] = Math.min(room[k], r); } }
    if (away(t) < 6) for (const c of thick) room[cells.indexOf(c)] = -1;
    const most = Math.max(...room), free = new Set(cells.filter((c, k) => room[k] >= most - .5));
    if (!free.has(cell(t))) {
      let best = null, reach = 1e9; for (const o of far) if (free.has(cell(o))) { const d = (o.x - t.x) ** 2 + (o.z - t.z) ** 2; if (d < reach) { reach = d; best = o; } }
      if (best) { [t.kind, best.kind] = [best.kind, t.kind]; [t.kindOf, best.kindOf] = [best.kindOf, t.kindOf]; }
    }
    const key = at(t.x, t.z); if (!spots.has(key)) spots.set(key, []); spots.get(key).push(t);
  }
}
