// 嵐が丘の実写風(real-looks.js の moor)で使う部品。
//   cover(): 荒野の地面の色(枯れ草・苔・ヒース・枯れシダのむら、風で波打つ草)と、古びた舗装
//   createMoorGrass(): 近くだけに生やす草の株。風でなびく
//   windTree(): 風下へ曲がった、葉のない木
// 模様はどれも地図の 1 周(東西 4200 m・南北 2400 m)で元に戻るので、継ぎ目は見えない。
import * as THREE from '../lib/three.module.js';

const PERIOD = [4200, 2400];
export const WIND = new THREE.Vector2(.28, .96);           // 風の吹いていく向き(x, z)。道(東西)をほぼ横切るので、走っていて木の曲がりが横から見える
export const windTime = { value: 0 };                      // 風の時計(秒)

// ---- むらの元になる絵: 4 つの違う模様。端と端がつながる ----
const N = 256, noise = new Uint8Array(N * N * 4);
{
  let s = 19470401; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(N * N); let total = 0;
    for (const [cells, weight] of [[4, 1], [8, .62], [16, .42], [32, .30], [64, .20], [128, .12]]) {
      const g = Float32Array.from({ length: cells * cells }, rnd), k = N / cells; total += weight;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / k, v = y / k, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const at = (p, q) => g[(p % cells) + (q % cells) * cells];
        sum[x + y * N] += weight * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      }
    }
    for (let i = 0; i < sum.length; i++) noise[i * 4 + c] = Math.round(255 * Math.min(1, Math.max(0, (sum[i] / total - .5) * 1.9 + .5)));
  }
}
const noiseMap = new THREE.DataTexture(noise, N, N, THREE.RGBAFormat);
noiseMap.wrapS = noiseMap.wrapT = THREE.RepeatWrapping; noiseMap.magFilter = THREE.LinearFilter; noiseMap.minFilter = THREE.LinearMipmapLinearFilter;
noiseMap.generateMipmaps = true; noiseMap.needsUpdate = true;
// 模様の重ね方: [u の x, u の z, v の x, v の z] が 1 周に何回か。整数なので 1 周でつながり、ななめに回してあるので格子に見えない
const LAYER = { broad: [4, 2, -3, 3], patch: [33, 14, -24, 19], clump: [312, 134, -234, 178], blades: [1290, -455, 800, 735] };
const sample = (x, z, n, c) => {
  const X = x / PERIOD[0], Z = z / PERIOD[1], u = X * n[0] + Z * n[1], v = X * n[2] + Z * n[3];
  return noise[((Math.floor((v - Math.floor(v)) * N) % N) * N + Math.floor((u - Math.floor(u)) * N) % N) * 4 + c] / 255;
};
// 上から見た草: 風下へ寝た細い葉を一面に描いた絵(1 辺およそ 2.7 m)。端はつながる
function bladeMap() {
  const n = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const c = canvas.getContext('2d');
  let s = 1801; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  c.fillStyle = '#3a3a3a'; c.fillRect(0, 0, n, n); c.lineCap = 'round';
  for (let k = 0; k < 9000; k++) {
    const x = rnd() * n, y = rnd() * n, a = 1.05 + (rnd() - .5) * 1.5, l = 16 + rnd() * 44, bend = (rnd() - .5) * 16, v = Math.round(30 + 225 * Math.pow(k / 9000, .8) * (.45 + rnd() * .55));
    c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = .8 + rnd() * 1.9;
    for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) {
      if (x + ox < -70 || x + ox > n + 70 || y + oy < -70 || y + oy > n + 70) continue;
      const X = x + ox, Y = y + oy; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + Math.cos(a) * l * .5 - Math.sin(a) * bend, Y + Math.sin(a) * l * .5 + Math.cos(a) * bend, X + Math.cos(a) * l, Y + Math.sin(a) * l); c.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4; return map;
}
let blades = null;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// 荒野の色(明るさはリニア)。JS(草の株)と GLSL(地面)で同じ式を使う
const STRAW = [.252, .200, .118], OLIVE = [.112, .108, .054], MOSS = [.104, .092, .050], HEATHER = [.070, .048, .042], BRACKEN = [.128, .078, .044];
const GREEN = [.158, .134, .074], PURPLE = [.150, .088, .072];
// 青々した緑は使わない(利用者の指示)。もとの緑の所は、枯れかけた草の色
// 原型の大きな色の区切り(わら色・枯れ草・ヒースの茶)。原型と同じ波を、1 周でつながる回数にした物。[緑, ヒース]
const fields = (x, z) => { const X = x / PERIOD[0] * 6.283185, Z = z / PERIOD[1] * 6.283185; return [smooth(.28, .72, .5 + .5 * Math.sin(X * 7 + Math.sin(Z * 5) * 1.6)), smooth(.35, .75, Math.sin(X * 4 - Z * 3 + 1.3)) * .75]; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export function coverAt(x, z, away) {
  const b = [0, 1, 2].map((c) => sample(x, z, LAYER.broad, c)), m = [0, 1, 2].map((c) => sample(x, z, LAYER.patch, c));
  const [lush, purple] = fields(x, z);
  let col = mix(mix(mix(STRAW, OLIVE, smooth(.36, .66, b[0] * .5 + m[0] * .5) * .55), GREEN, lush), PURPLE, purple);
  const heath = smooth(.55, .66, b[1] * .55 + m[1] * .45) * smooth(9, 24, away), fern = smooth(.60, .70, b[2] * .5 + m[2] * .5) * smooth(8, 18, away);
  col = mix(mix(col, BRACKEN, fern * .85), HEATHER, heath * .92);
  return { col: mix(col, MOSS, (1 - smooth(5, 15, away)) * .55), heath, fern };
}
const g4 = (a) => 'vec4(' + a.map((n) => n + '.').join(',') + ')';
const g3 = (a) => 'vec3(' + a.map((n) => n.toFixed(4)).join(',') + ')';

// 材質に、荒野の色を重ねる。kind: 'ground' = 地面、'verge' = 路肩、'road' = 舗装、'line' = 白線
export function cover(material, kind) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey?.() || '';
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    shader.uniforms.moorNoise = { value: noiseMap }; shader.uniforms.moorBlades = { value: blades ||= bladeMap() }; shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n varying vec3 vMoor; ${kind === 'ground' ? 'varying vec3 vSlope;' : 'attribute vec2 lane; varying vec2 vLane;'}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vMoor = (modelMatrix * vec4(transformed, 1.)).xyz; ${kind === 'ground' ? 'vSlope = normal;' : 'vLane = lane;'}`);
    const common = `
      varying vec3 vMoor; uniform sampler2D moorNoise, moorBlades; uniform float windTime; ${kind === 'ground' ? 'varying vec3 vSlope;' : 'varying vec2 vLane;'}
      vec2 moorAt(vec4 n){ vec2 p = vMoor.xz / vec2(${PERIOD[0]}., ${PERIOD[1]}.); return vec2(dot(p, n.xy), dot(p, n.zw)); }
      vec4 moorTex(vec4 n){ return texture2D(moorNoise, moorAt(n)); }
      vec3 moorland(float away){
        vec4 b = moorTex(${g4(LAYER.broad)}), m = moorTex(${g4(LAYER.patch)}), s = moorTex(${g4(LAYER.clump)}); float grass = texture2D(moorBlades, moorAt(${g4(LAYER.blades)})).r;
        vec3 c = mix(${g3(STRAW)}, ${g3(OLIVE)}, smoothstep(.36, .66, b.r * .5 + m.r * .5 + (s.r - .5) * .22) * .55);
        vec2 f = vMoor.xz / vec2(${PERIOD[0]}., ${PERIOD[1]}.) * 6.283185; float ragged = (m.g - .5) * .5 + (s.b - .5) * .3;   // 原型の色の区切り。ふちは草むららしく入り組ませる
        c = mix(c, ${g3(GREEN)}, smoothstep(.28, .72, .5 + .5 * sin(f.x * 7. + sin(f.y * 5.) * 1.6) + ragged * .5));
        c = mix(c, ${g3(PURPLE)}, smoothstep(.35, .75, sin(f.x * 4. - f.y * 3. + 1.3) + ragged) * .75);
        float heath = smoothstep(.55, .66, b.g * .55 + m.g * .45 + (s.g - .5) * .16) * smoothstep(9., 24., away);
        float fern = smoothstep(.60, .70, b.b * .5 + m.b * .5 + (s.b - .5) * .18) * smoothstep(8., 18., away);
        c = mix(mix(c, ${g3(BRACKEN)}, fern * .85), ${g3(HEATHER)}, heath * .92);
        c = mix(c, ${g3(MOSS)}, (1. - smoothstep(5., 15., away)) * .55);
        // 株の影と、草の細かい明暗
        c *= mix(.58, 1.30, smoothstep(.20, .76, s.a)) * mix(.26, 1.95, grass * grass * .7 + grass * .3) * mix(.86, 1.14, m.a);
        // 風: なびいた草の裏が白っぽく光り、帯になって走っていく
        vec2 w = vMoor.xz / vec2(${PERIOD[0]}., ${PERIOD[1]}.);
        float gust = texture2D(moorNoise, w * vec2(39., 22.) - vec2(${(WIND.x * .125).toFixed(4)}, ${(WIND.y * .125).toFixed(4)}) * windTime).b;
        c *= 1. + (smoothstep(.48, .78, gust) * .42 - .08) * (1. - heath * .75);
        return c;
      }`;
    const body = { ground: `diffuseColor.rgb = moorland(vMistDistance);
        diffuseColor.rgb *= clamp(1. + dot(vSlope.xz / max(vSlope.y, .2), vec2(.77, .64)) * 7.5, .50, 1.50);   // ゆるい丘の起伏: 光の来る側の斜面を明るく、反対側を暗く`,
      verge: `
        vec4 e = moorTex(vec4(720., 308., -540., 411.)), q = moorTex(vec4(136., 58., -102., 78.));
        float off = abs(vLane.x) - 4.32;
        vec3 mud = mix(vec3(.105, .088, .066), vec3(.20, .185, .155), e.r) * mix(.7, 1.2, e.g);   // 舗装のふちの泥と砂利
        diffuseColor.rgb = mix(mud, moorland(abs(vLane.x)), smoothstep(.05, .75, off - (q.g * .9 + e.b * .5 - .45)));`,
      road: `
        vec4 e = moorTex(vec4(608., 260., -456., 347.)), q = moorTex(vec4(96., 41., -72., 55.)), r = moorTex(vec4(2080., 892., -1560., 1189.));
        float x = abs(vLane.x), track = exp(-pow((x - 1.35) / .34, 2.)) + exp(-pow((x - 3.05) / .34, 2.));
        vec3 c = vec3(.112, .114, .113) * mix(.74, 1.26, q.r * .5 + e.r * .5) * mix(.72, 1.28, r.r);
        c *= 1. - track * .20;                                                                 // タイヤの通り跡
        float patchy = smoothstep(.62, .64, q.g) * smoothstep(.40, .42, e.a);  c *= 1. - patchy * .22;   // 継ぎはぎ
        float damp = smoothstep(.60, .74, q.b * .7 + e.b * .3); c *= 1. - damp * .30;              // 乾ききらない所
        float rim = smoothstep(3.55, 4.32, x + (e.g - .5) * 1.1); c = mix(c, vec3(.120, .104, .078) * mix(.7, 1.25, r.g), rim * .85);   // ふちに寄せた泥
        diffuseColor.rgb = c;`,
      line: `
        vec4 e = moorTex(vec4(1680., 720., -1260., 960.)), q = moorTex(vec4(240., 103., -180., 137.));
        if (abs(vLane.x) < 1. && fract(vLane.y) > .40) discard;                                  // 中央線は破線
        if (e.r * .62 + q.g * .38 > .74) discard;                                                // かすれ
        diffuseColor.rgb = vec3(.46, .46, .43) * mix(.62, 1.1, e.b);` }[kind];
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + common).replace('#include <color_fragment>', '#include <color_fragment>\n' + body);
  };
  material.customProgramCacheKey = () => key + '-moorland-' + kind;
  return material;
}

// ---- 草の株 ----
// 1 株ごとに見えはじめる距離(reach)が違い、遠いほどまばら。画面で数点の大きさのうちから、長い距離をかけて少しずつ伸びる(生える様子を見せない)
const NEAR = 34, REACH = 135, CHUNK = 20, SIZE = 22;   // CHUNK × CHUNK 株 = 約 22 m 四方を 1 かたまりとして、一度だけ計算して覚えておく
export function createMoorGrass(scene, course) {
  const { roadsideAt, seam } = course, span = seam.offset.x, zSpan = course.zWrap.period;
  // 絵: 細い葉の束。風下(右)へ寝ている
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const c = canvas.getContext('2d');
  let s = 7; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < 170; k++) {   // 根元はまとまり、先は開く(株)
    const fan = (rnd() + rnd() - 1), x = 112 + fan * 66, h = (46 + Math.pow(rnd(), 1.5) * 200) * (1 - Math.abs(fan) * .45), lean = fan * 66 + 6 + rnd() * 26 + h * .12, v = Math.round(120 + rnd() * 135);
    c.fillStyle = `rgb(${v},${v},${Math.round(v * .94)})`; const w = .9 + rnd() * 1.1;
    c.beginPath(); c.moveTo(x - w, 256); c.quadraticCurveTo(x + lean * .2 - w, 256 - h * .62, x + lean, 256 - h); c.quadraticCurveTo(x + lean * .2 + w, 256 - h * .62, x + w, 256); c.fill();
  }
  // 小さく写る時に細い葉が消えないよう、縮小した絵ごとに「葉の面積」を元と同じにそろえる
  const levels = []; let n = 256, img = c.getImageData(0, 0, n, n).data, area = 0; for (let i = 3; i < img.length; i += 4) if (img[i] > 87) area++; area /= n * n;
  let rgb = new Float32Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) rgb[(x + y * n) * 4 + k] = img[(x + (n - 1 - y) * n) * 4 + k] * (k < 3 ? img[(x + (n - 1 - y) * n) * 4 + 3] / 255 : 1);
  for (;;) {
    const sorted = []; for (let i = 3; i < rgb.length; i += 4) sorted.push(rgb[i]); sorted.sort((p, q) => q - p);
    const cut = Math.max(4, sorted[Math.min(sorted.length - 1, Math.floor(area * .62 * sorted.length))]), lift = n === 256 ? 1 : 87 / cut, out = new Uint8Array(n * n * 4);
    for (let i = 0; i < out.length; i += 4) { const A = Math.max(1, rgb[i + 3]) / 255; for (let k = 0; k < 3; k++) out[i + k] = rgb[i + 3] < 2 ? 150 : Math.min(255, rgb[i + k] / A); out[i + 3] = Math.min(255, rgb[i + 3] * lift); }
    levels.push({ data: out, width: n, height: n }); if (n === 1) break;
    const h = n / 2, half = new Float32Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < 4; k++) half[(x + y * h) * 4 + k] = (rgb[(x * 2 + y * 2 * n) * 4 + k] + rgb[(x * 2 + 1 + y * 2 * n) * 4 + k] + rgb[(x * 2 + (y * 2 + 1) * n) * 4 + k] + rgb[(x * 2 + 1 + (y * 2 + 1) * n) * 4 + k]) / 4;
    rgb = half; n = h;
  }
  const map = new THREE.DataTexture(levels[0].data, 256, 256, THREE.RGBAFormat); map.mipmaps = levels; map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
  const pos = [], uv = [];
  for (const a of [.35, 1.92]) { const x = Math.cos(a) * .5, z = Math.sin(a) * .5; pos.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 0, -z, x, 1, z, -x, 1, -z); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const day = { value: 1 }, eye = { value: new THREE.Vector3() }, material = new THREE.MeshLambertMaterial({ name: 'MoorGrassBlade', map, alphaTest: .34, side: THREE.DoubleSide });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.windTime = windTime; sh.uniforms.eye = eye; sh.uniforms.day = day;   // この材質には cameraPosition が渡らないので、自分で渡す
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n uniform float windTime; uniform vec3 eye; uniform float day; attribute float reach; varying float vEven;').replace('#include <project_vertex>', `
      vec4 at = modelMatrix * instanceMatrix * vec4(transformed, 1.); vec3 root = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
      float tall = at.y - root.y, run = dot(root.xz, vec2(${WIND.x}, ${WIND.y}));
      float push = .30 + .26 * sin(windTime * 2.1 - run * .20 + sin(root.x * .13) * 1.7) + .10 * sin(windTime * 6.7 + root.x * 2.3 + root.z * 1.7);
      at.xz += vec2(${WIND.x}, ${WIND.y}) * push * tall; at.y -= abs(push) * tall * .22;
      at.y = mix(at.y, root.y - .05, smoothstep(reach * .45, reach, distance(root.xz, eye.xz)) * step(.001, tall));   // 自分の距離から、近づくにつれて少しずつ伸びる
      // 日の当たらない向きの板が岩のように黒く見えないよう、画面処理(real-film.js)で暗くなる分を先に戻す
      vec3 plate = normalize(mat3(instanceMatrix) * vec3(-position.z, 0., position.x)); plate *= dot(plate, eye - root) < 0. ? -1. : 1.;
      vEven = mix(.42, mix(1., .99 / (.48 + .62 * max(0., dot(plate, vec3(.631, .570, .529)))), .68), day);   // 夜は地面と同じくらいに
      vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vEven;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vEven;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal + vec3(0., 0., .16) );\nvec3 geometryNormal = normal;');
  };
  const most = 9000, mesh = new THREE.InstancedMesh(geometry, material, most); mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'MoorGrassTufts';
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3); mesh.raycast = () => {}; scene.add(mesh);
  const far = new THREE.InstancedBufferAttribute(new Float32Array(most), 1); geometry.setAttribute('reach', far);
  const cx = Math.round(span / SIZE), cz = Math.round(zSpan / SIZE), sx = span / cx, sz = zSpan / cz, turnOf = (v, n) => ((v % n) + n) % n;   // 1 周でちょうど割り切れる大きさ
  const hash = (a, b, k) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const kept = new Map(), W = 10;
  function plant(I, J, i0, j0) {   // I, J: 1 周の中の番号。i0, j0: いまの場所の番号
    const out = [];
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const a = I * CHUNK + i, b = J * CHUNK + j, u = (i + hash(a, b, 1)) * sx / CHUNK, v = (j + hash(a, b, 2)) * sz / CHUNK, x = i0 * sx + u, z = j0 * sz + v;
      const { gap, y } = roadsideAt(x, z); if (gap < 4.9 + hash(a, b, 3) * .9) continue;
      const thick = smooth(.30, .62, sample(x, z, LAYER.clump, 3)); if (hash(a, b, 4) > .34 + thick * .66) continue;
      const { col, heath, fern } = coverAt(x, z, gap), near = smooth(5, 10, gap), wide = (1.0 + hash(a, b, 5) * 1.0) * (1 + heath * .3), light = 2.3 + hash(a, b, 8) * .8, turn = (hash(a, b, 7) - .5) * 1.1;
      const tall = (.30 + hash(a, b, 6) * .46 * (.4 + thick)) * (.55 + near * .55) * (1 - heath * .42) * (1 + fern * .25), reach = Math.min(REACH, NEAR / Math.pow(Math.max(.02, hash(a, b, 9)), .60));
      out.push(u, y - .04, v, tall, Math.cos(turn) * wide, Math.sin(turn) * wide, col[0] * light, col[1] * light, col[2] * light, reach);
    }
    return new Float32Array(out);
  }
  const M = mesh.instanceMatrix.array, C = mesh.instanceColor.array, look = new THREE.Vector3(), was = new THREE.Vector3(1e9, 0, 0), faced = new THREE.Vector3(); let short = true, first = true;
  const order = []; { const n = Math.ceil((REACH + SIZE * 1.5) / SIZE); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) * SIZE < REACH + SIZE * 1.4) order.push([i, j, Math.hypot(i, j)]); order.sort((p, q) => p[2] - q[2]); }   // 近い所から
  function lay(px, pz) {
    const ci = Math.floor(px / sx), cj = Math.floor(pz / sz); let n = 0, made = 0; short = false;
    for (const [i, j] of order) {
      const i0 = ci + i, j0 = cj + j, ox = i0 * sx, oz = j0 * sz, dx = ox + sx / 2 - px, dz = oz + sz / 2 - pz, d = Math.hypot(dx, dz);
      if (d > 40 && dx * look.x + dz * look.z < .28 * d) continue;   // 後ろと真横は描かない
      const I = turnOf(i0, cx), J = turnOf(j0, cz), key = I * 4096 + J; let q = kept.get(key);
      if (!q) { if (!first && made >= 2) { short = true; continue; } made++; q = plant(I, J, i0, j0); kept.set(key, q); }   // 1 コマに 2 かたまりまで
      for (let k = 0; k < q.length && n < most; k += W) {
        const x = ox + q[k], z = oz + q[k + 2], r = q[k + 9], ex = x - px, ez = z - pz; if (ex * ex + ez * ez > (r + 5) * (r + 5)) continue;
        const o = n * 16, cs = q[k + 4], sn = q[k + 5];
        M[o] = cs; M[o + 2] = -sn; M[o + 5] = q[k + 3]; M[o + 8] = sn; M[o + 10] = cs; M[o + 12] = x; M[o + 13] = q[k + 1]; M[o + 14] = z; M[o + 15] = 1;
        C[n * 3] = q[k + 6]; C[n * 3 + 1] = q[k + 7]; C[n * 3 + 2] = q[k + 8]; far.array[n] = r; n++;
      }
    }
    first = false; if (kept.size > 1600) { let drop = 500; for (const key of kept.keys()) { if (!drop--) break; kept.delete(key); } }
    mesh.count = n; for (const at of [mesh.instanceMatrix, mesh.instanceColor, far]) { at.updateRange.count = n * at.itemSize; at.needsUpdate = true; }
  }
  return { mesh, update(dt, camera, hidden, night = false) {
    day.value = night ? 0 : 1; windTime.value = (windTime.value + dt) % 36000; mesh.visible = !hidden; eye.value.copy(camera.position); if (hidden) return;
    camera.getWorldDirection(look); look.y = 0; look.normalize();
    const p = camera.position; if (!short && (p.x - was.x) ** 2 + (p.z - was.z) ** 2 < 16 && look.dot(faced) > .965) return;
    was.copy(p); faced.copy(look); lay(p.x, p.z);
  } };
}

// ---- 風で曲がった木 ---- 幹は上ほど風下へ寝て、枝はみな風下へ流れる。葉はない
const BEND = .42;   // 風下への曲がりの強さ(利用者の指示: 木の傾きは最大 30 度)
export function windTree(random, strong) {
  const positions = [], bold = [], twigs = [], wind = new THREE.Vector3(WIND.x, 0, WIND.y), up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3(), other = new THREE.Vector3(), point = new THREE.Vector3();
  const tube = (from, to, r0, r1, sides, indices) => {
    const dir = to.clone().sub(from).normalize(); side.set(dir.y, -dir.x, 0); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); other.crossVectors(dir, side).normalize();
    const base = positions.length / 3;
    for (const [centre, r] of [[from, r0], [to, r1]]) for (let k = 0; k < sides; k++) { const a = k / sides * Math.PI * 2; point.copy(centre).addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r); positions.push(point.x, point.y, point.z); }
    for (let k = 0; k < sides; k++) { const a = base + k, b = base + (k + 1) % sides; indices.push(a, b, a + sides, b, b + sides, a + sides); }
  };
  const jitter = (k) => new THREE.Vector3(random() - .5, random() - .5, random() - .5).multiplyScalar(k);
  const grow = (from, dir, length, radius, depth) => {
    const bits = depth > 3 ? 3 : depth > 1 ? 2 : 1, sides = depth > 3 ? 6 : depth > 1 ? 4 : 3; let at = from, way = dir, r = radius; const tip = Math.max(radius * .60, .010);
    for (let i = 0; i < bits; i++) {   // 進むほど風下へ曲がる
      way = way.clone().addScaledVector(wind, (.10 + .16 * strong) * BEND / bits * (6 - depth) * .55).add(jitter(.34)).normalize();
      const to = at.clone().addScaledVector(way, length / bits), next = radius + (tip - radius) * (i + 1) / bits; tube(at, to, r, next, sides, depth > 1 ? bold : twigs); at = to; r = next;
      if (depth > 1 && i < bits - 1 && random() < .75) sprout(at, way, length * .62, r * .55, depth - 2);
    }
    if (depth === 0) return;
    const many = depth >= 5 ? 2 : random() < .45 ? 3 : 2; for (let i = 0; i < many; i++) sprout(at, way, length * (.66 + random() * .18), tip, depth - 1);
  };
  const sprout = (at, way, length, radius, depth) => {
    if (depth < 0) return; const axis = jitter(1).cross(way).normalize();
    grow(at, way.clone().applyAxisAngle(axis, .35 + random() * .65).addScaledVector(wind, (.20 + .34 * strong) * BEND).addScaledVector(up, .13).normalize(), length, Math.max(radius, .011), depth);
  };
  grow(new THREE.Vector3(0, -.2, 0), up.clone().addScaledVector(wind, .10 + .20 * strong).add(jitter(.12)).normalize(), 2.3 + random() * .7, .24 + random() * .07, 5);
  // 木全体の傾き(根元から、枝ぶりの真ん中と、てっぺんまで)を 30 度までに収める。置く時に背を 0.85 倍まで縮めるので、ここでは 26 度まで
  const lean = (k) => positions[k] * wind.x + positions[k + 2] * wind.z; let high = 0, u = 0, y = 0;
  for (let k = 0; k < positions.length; k += 3) if (positions[k + 1] > positions[high + 1]) high = k;
  for (let k = 0; k < positions.length; k += 3) if (positions[k + 1] > positions[high + 1] * .45) { u += lean(k); y += positions[k + 1]; }
  const over = Math.max(u / y, lean(high) / positions[high + 1]) - Math.tan((16 + 8 * strong) * Math.PI / 180);
  if (over > 0) for (let k = 0; k < positions.length; k += 3) { const back = Math.max(0, positions[k + 1]) * over; positions[k] -= wind.x * back; positions[k + 2] -= wind.z * back; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(bold.concat(twigs)); geometry.computeVertexNormals();
  const far = new THREE.BufferGeometry(); far.setAttribute('position', geometry.attributes.position); far.setAttribute('normal', geometry.attributes.normal); far.setIndex(bold);   // 遠く用: 細い小枝なし
  return [geometry, far];
}
export function windBark() {
  const material = new THREE.MeshLambertMaterial({ color: 0x4b463d });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.windTime = windTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n uniform float windTime; varying float vHigh;').replace('#include <project_vertex>', `
      vec4 at = modelMatrix * instanceMatrix * vec4(transformed, 1.); float high = max(position.y, 0.), seed = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .53; vHigh = high;
      at.xz += vec2(${WIND.x}, ${WIND.y}) * high * high * (.0035 + .0040 * sin(windTime * 1.9 + seed) + .0012 * sin(windTime * 7.3 + seed + position.x * 3.));
      vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vHigh;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(.085, .090, .052), mix(vec3(.082, .074, .062), vec3(.060, .050, .044), smoothstep(1.5, 4., vHigh)), smoothstep(.1, 1.3, vHigh));');   // 根元は苔
  };
  return material;
}
