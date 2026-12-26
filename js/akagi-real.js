// 赤城山の実写風(real-looks.js の touge)で使う部品。道・ガードレール・木の位置や形は akagi-map.js のまま、表面と描く範囲だけを変える。
//   地面・道・斜面・ガードレールの表面 / 木(従来の 2D の木。近い所だけ、手前から順に 1 回で描く)/ 道の両端の先 / 地面の区画分け(見える所だけ描く)
// 絵は tools/akagi/make_real_textures.py で作る。
import * as THREE from '../lib/three.module.js';

const DAY_RANGE = 430, NIGHT_RANGE = 170;       // 木を描く距離 m(昼, 夜)
const TREE_SIZE = 1.0;                           // 木の大きさ(もとの高さに対して)
const BELT = 36;                                // 木を生やすのは道のふちからこの距離まで m。その先は山肌の模様に任せる(利用者の指示)
const TILE = 36;                                // 地面の 1 区画(6m 升目の数)

// 木の絵(tools/akagi/trees/make_trees.py)。4 × 4 ます: 0-2 ミズナラ, 3-5 ブナ, 6-7 シラカンバ, 8 ダケカンバ, 9 カエデ, 10 コナラ, 11 クリ, 12 リョウブ, 13 ツツジ, 14-15 ササ
let art = null;
const BOX = [];   // ますの中で絵のある範囲 [左, 右, 下, 上](0〜1)。板をその大きさにして、何もない所を塗らない
export const treeArt = new THREE.TextureLoader().loadAsync('picture/akagi/trees.webp?v=2').then((t) => {
  const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N * 4; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(t.image, 0, 0, N * 4, N * 4); const p = c.getImageData(0, 0, N * 4, N * 4).data;
  for (let k = 0; k < 16; k++) { let x0 = N, x1 = 0, y0 = N, y1 = 0; const ox = (k % 4) * N, oy = (k >> 2) * N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (p[((oy + y) * N * 4 + ox + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } BOX[k] = [Math.max(0, (x0 - 1) / N), Math.min(1, (x1 + 2) / N), 0, Math.min(1, 1 - (y0 - 1) / N)]; }
  art = t;
});

// 樹種の割り当て(利用者の指示の比率): ミズナラ・ブナ 約 80%、その他 20%、シラカンバはコンクリート壁の上に 3 群れだけ。木の位置と高さは変えない
function plantSpecies(course, all, hash) {
  const { route, tangents, roadHalf } = course, step = THREE.MathUtils.smoothstep, H = course.groundHeightAt, turn = (k) => hash(k.x, k.z, 8) < .5 ? .5 : 0;
  const lump = (x, z, s) => { const i = Math.floor(x / s), j = Math.floor(z / s), a = x / s - i, b = z / s - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j, 3) * (1 - u) + hash(i + 1, j, 3) * u) * (1 - v) + (hash(i, j + 1, 3) * (1 - u) + hash(i + 1, j + 1, 3) * u) * v; };
  const cells = new Map(), C = 24, key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
  for (const t of all) { const k = key(t.x, t.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  const around = (x, z) => { const l = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) l.push(...(cells.get(key(x + a * C, z + b * C)) || [])); return l; };
  // ---- シラカンバの群れ ---- コンクリート壁の上に 3 か所だけ、10〜20 本ずつ(利用者の指示: 群れる木。色が違って目立つので、道のすぐわきには多く置かない)
  const used = [], WALLS = 3, walls = [];
  for (let i = 12; i < route.length - 12; i += 4) for (const side of [-1, 1]) {
    const p = route[i], n = tangents[i], at = (d) => [p.x + n.x * side * (roadHalf + d), p.z + n.z * side * (roadHalf + d)]; let wall = 0, top = 0;
    for (let d = 3; d < 14; d += 1) { const rise = H(...at(d + 1)) - H(...at(d)); if (rise > 1.5) { wall += rise; top = d + 1; } }
    if (wall > 3 && wall < 11) { const [x, z] = at(top + 6); walls.push({ x, z, foot: p.y + wall * .6, s: hash(i, side, 4) }); }
  }
  walls.sort((a, b) => b.s - a.s);
  for (const s of walls) {
    if (used.length >= WALLS) break; if (used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 500)) continue;   // コースの中で離して
    const want = 12 + Math.floor(hash(s.x, s.z, 6) * 9), near = around(s.x, s.z).filter((t) => !t.kindOf && t.y > s.foot).map((t) => [Math.hypot(t.x - s.x, t.z - s.z), t]).filter(([d]) => d < 20).sort((a, b) => a[0] - b[0]).slice(0, want); if (near.length < 12) continue;
    used.push(s); for (const [, t] of near) { t.kindOf = 'シラカンバ'; t.kind = 6 + (hash(t.x, t.z, 2) < .5 ? 1 : 0) + turn(t); }
  }
  // ---- その他: 場所の合う木から順に、全体の 20% ----
  const rest = [];
  for (const t of all) {
    if (t.kindOf) continue; const alt = t.y + course.baseHeight, y = H(t.x, t.z), gx = (H(t.x + 6, t.z) - y) / 6, gz = (H(t.x, t.z + 6) - y) / 6, l = Math.hypot(gx, gz) + 1e-3, south = -gz / l, west = gx / l; t.north = -south * step(l, .05, .25);   // x = 東, z = 南。下る向きが斜面の向き
    const warm = (1 - step(alt, 1060, 1170)) * (.35 + .65 * Math.max(0, south, west)), high = step(alt, 1285, 1345), edge = 1 - t.deep, w = [[warm * 1.3, hash(t.x, t.z, 9) < .5 ? 'コナラ' : 'クリ'], [high * .75, 'ダケカンバ'], [.10 + edge * .55, 'カエデ']], at = hash(t.x, t.z, 10) * (w[0][0] + w[1][0] + w[2][0]), sum = w[0][0] + w[1][0] + w[2][0];
    rest.push([hash(t.x, t.z, 11) / sum, t, at < w[0][0] ? w[0][1] : at < w[0][0] + w[1][0] ? w[1][1] : w[2][1]]);
  }
  rest.sort((a, b) => a[0] - b[0]); const CELL = { ダケカンバ: 8, カエデ: 9, コナラ: 10, クリ: 11 };
  rest.forEach(([, t, name], i) => {
    if (i < all.length * .20) { t.kindOf = name; t.kind = CELL[name] + turn(t); return; }
    const alt = t.y + course.baseHeight, beech = .30 + .42 * step(alt, 1120, 1390) + .16 * (t.north || 0), k = lump(t.x, t.z, 13) * .62 + hash(t.x, t.z, 12) * .38;   // 数本ずつ混ざる
    t.kindOf = k < beech ? 'ブナ' : 'ミズナラ'; t.kind = (k < beech ? 3 : 0) + Math.floor(hash(t.x, t.z, 13) * 2.999) + turn(t);
  });
  const count = {}; for (const t of all) count[t.kindOf] = (count[t.kindOf] || 0) + 1; document.body.dataset.akagiSpecies = JSON.stringify({ ...count, 群れ: used.map((u) => [Math.round(u.x), Math.round(u.z)]) });
}

export function dressAkagi(course, scene, sun) {
  const { route, routeS, tangents, ground, group, scenery, roadHalf } = course, n = route.length;
  const loader = new THREE.TextureLoader();
  const pattern = (name) => { const t = loader.load('picture/akagi/' + name + '.png?v=1'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const mapA = { value: pattern('ground-a') }, mapB = { value: pattern('ground-b') };   // a: 樹冠, 木ごとの色, 下草 / b: 舗装, コンクリート, 大きなむら

  // ---- 表面 ----
  const GLSL = `
    varying vec3 vAt; varying vec3 vUp; varying vec3 vExtra; uniform sampler2D akA, akB;
    vec3 akForest(vec2 w, float d, float fold, float away){   // away: 道からの距離
      float stand = texture2D(akB, w / 330.).b, k = smoothstep(80., 170., d) * max(smoothstep(34., 52., away), smoothstep(320., 430., d)); vec3 floorC = vec3(0.), woods = vec3(0.);
      if (k < 1.) {   // 近く
        float n2 = texture2D(akB, w.yx / 41.).b, blade = texture2D(akA, w / 5.1).b;
        floorC = mix(vec3(.0045, .0065, .0035), vec3(.006, .010, .0045), n2 * .6 + stand * .4) * mix(.55, 1.40, mix(blade, .5, smoothstep(40., 120., d)));   // 近く: 落ち着いた下草だけ(まだら模様は出さない)
      }
      if (k > 0.) {   // 遠く: 上から見た森。丸い樹冠が並ぶ
        vec3 a = texture2D(akA, w / 118.).rgb; float big = texture2D(akA, vec2(w.x * .82 - w.y * .57, w.x * .57 + w.y * .82) / 330.).r;
        woods = mix(vec3(.014, .028, .010), vec3(.066, .100, .027), clamp(a.r * .72 + big * .46 - .08, 0., 1.15)) * mix(vec3(.80, .90, .86), vec3(1.26, 1.12, 1.02), a.g * .6 + stand * .4) * fold;
      }
      return mix(floorC, woods, k);
    }`;
  const BODY = {
    // 頂点の色から、草地・森・コンクリートの斜面・塗った舗装を見分ける
    ground: `
      vec3 k0 = diffuseColor.rgb; vec2 w = vAt.xz; float d = length(vViewPosition);
      float gray = 1. - smoothstep(1.10, 1.30, k0.g / max(k0.r, 1e-4)), wall = gray * step(.095, k0.r), paved = gray * (1. - step(.095, k0.r)), lawn = smoothstep(.075, .16, k0.r) * (1. - gray);   // 道ぎわの草地。すぐ奥は森の日陰
      float m2 = texture2D(akB, w / 23.).b;
#ifdef BANK
      // コンクリートの割合。vBank.w: 壁の上端の線までの横の距離 m(下が +)。上のさかい目はぼかし、根元も、草の帯からぼかしてつなぐ。草だけ・壁だけの所では、もう片方の計算を省く
      vec2 u = vec2(vExtra.y, vAt.y + vExtra.z * .6); float up = (vExtra.z - 1.2) * 2.2, r1 = 0.; wall = 0.;
      if (vBank.w > -.7 && up > 0.) {
        r1 = texture2D(akB, u / 2.3).g; wall = 1.;
        if (vBank.w < .7) wall = smoothstep(-.34, .34, vBank.w + (texture2D(akB, u / 5.7).b - .5) * .4 + (r1 - .5) * .3);
        if (up < 1.4) { float blades = .06 + .34 * texture2D(akB, vec2(u.x / 3.1, .37)).g + .30 * texture2D(akB, vec2(u.x / .83, up * .10)).r; wall *= smoothstep(0., blades + .55, up); }
      }
      if (wall > .995) lawn = 0.;
      vec3 c = vec3(0.); if (wall < .995) c = akForest(w, d, vExtra.x, vExtra.z);
#else
      vec3 c = akForest(w, d, vExtra.x, vExtra.z);
#endif
      if (lawn > 0.) {
        // 葉が立って見える草: 目の方向へずらしながら、葉の先の高さから根元へ 4 段しらべ、いちばん高い葉で明暗を決める(先は明るく、根元は暗い)
        vec3 V = (vec4(vViewPosition, 0.) * viewMatrix).xyz; vec2 lean = V.xz / max(abs(V.y), .001); lean *= min(1., 3.2 / max(length(lean), .001));
        // 1 画素が葉より大きくなる距離では、自然にぼかす(走るとちらつくため)。foot: 1 画素の地面での大きさ m
        float foot = max(length(dFdx(w)), length(dFdy(w))), close = 1. - smoothstep(.022, .085, foot), tall = 0.;
        if (close > 0.) for (int i = 0; i < 4; i++) {
          float h = 1. - float(i) * .25; vec2 q = w + lean * h * .20;                                       // 草たけ 20cm
          float top = texture2D(akB, q / 3.6).r * .50 + texture2D(akB, q.yx / 6.1).g * .62; tall = max(tall, h * smoothstep(-.13, .13, top - h));   // 葉のふちは、くっきり切らずになだらかに
        }
        float tuft = texture2D(akB, w / 5.3).g * .5 + texture2D(akA, w / 8.3).b * .5, dry = texture2D(akB, w.yx / 9.7).b;   // 株ごとの明暗と、枯れ葉まじり
        vec3 g = mix(vec3(.034, .062, .014), vec3(.074, .098, .026), smoothstep(.25, .80, m2)); g = mix(g, vec3(.128, .116, .050), smoothstep(.52, .84, dry) * .55);
        g *= mix(mix(.50, 1.45, tuft), mix(.24, 1.80, tall) * mix(.72, 1.24, tuft), close); c = mix(c, g, lawn);
      }
#ifdef BANK
      // ザラザラの濃いグレーのコンクリート。模様は道のりと高さで貼る(面の向きで切り替えないので、タイルのような継ぎ目が出ない)
      if (wall > 0.) {
        float r2 = texture2D(akB, u.yx / 7.9).g, streak = texture2D(akB, vec2(u.x / 9., u.y / 160.)).b, blot = texture2D(akB, u / 37.).b;
        c = mix(c, vec3(.040, .040, .039) * mix(.40, 1.60, r1 * .65 + r2 * .35) * mix(.84, 1.12, streak) * mix(.74, 1.22, blot), wall);
      }
#endif
      if (paved > 0.) c = mix(c, vec3(.088, .089, .089) * mix(.72, 1.25, texture2D(akB, w / 2.1).r) * mix(.8, 1.18, m2), paved);
      diffuseColor.rgb = c;`,
    // vExtra.x: 道の中心からの横の位置, vExtra.y: 道のり
    road: `
      vec2 w = vAt.xz; float d = length(vViewPosition), x = abs(vExtra.x), H = ${roadHalf.toFixed(2)};
      float big = texture2D(akB, w / 27.).b, mid = texture2D(akB, w.yx / 6.3).b, grit = mix(texture2D(akB, w / 1.7).r, .5, smoothstep(18., 60., d)), far = texture2D(akB, vec2(vExtra.x / 9., vExtra.y / 46.)).b;
      vec3 c = vec3(.074, .076, .079) * mix(.70, 1.28, grit) * mix(.80, 1.20, big * .5 + far * .5) * mix(.90, 1.10, mid);
      float lane = abs(x - H * .5), tk = (lane - .74) / .27, track = exp(-tk * tk); c *= 1. - .17 * track;                          // タイヤの通り跡
      float crack = 1. - smoothstep(.0, .012 + d * .0006, abs(texture2D(akB, w / 5.9).b - .5)); c *= 1. - .42 * crack * smoothstep(.58, .70, big) * (1. - smoothstep(30., 70., d));   // ところどころ細いひび
      float rim = smoothstep(H - .05, H + .95, x + (mid - .5) * .7); c = mix(c, mix(vec3(.066, .052, .032), vec3(.050, .062, .024), big) * mix(.5, 1.5, texture2D(akA, w / 3.1).b), rim * .62);   // 路肩にたまった落ち葉と土
      diffuseColor.rgb = c;`,
    lot: `
      vec2 w = vAt.xz; float d = length(vViewPosition), big = texture2D(akB, w / 33.).b, mid = texture2D(akB, w.yx / 7.7).b, grit = mix(texture2D(akB, w / 1.9).r, .5, smoothstep(18., 60., d));
      vec3 c = vec3(.128, .127, .122) * mix(.72, 1.26, grit) * mix(.76, 1.20, big) * mix(.88, 1.10, mid);
      c *= 1. - .34 * smoothstep(.70, .84, mid * .5 + big * .5) ;
      diffuseColor.rgb = c;`,
    line: `
      vec2 w = vAt.xz; float d = length(vViewPosition), wear = texture2D(akB, w / 3.7).b * .55 + texture2D(akB, w / 1.1).r * .45;
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(.72, .98, texture2D(akB, w / 2.3).r), vec3(.095), smoothstep(.60, .74, wear) * .8 * (1. - smoothstep(60., 160., d)));`,
    // vExtra.x: 板の下 0 → 上 1(ない所は .5)。2 本の折り目のある波形の板に見せる
    rail: `
      float t = vExtra.x, wave = t < 0. ? 1. : .70 + .30 * cos((t - .5) * 12.566), dirt = texture2D(akB, vec2(dot(vAt.xz, vec2(.71)) / 6., vAt.y / 2.)).b;
      diffuseColor.rgb = vec3(.62, .63, .61) * wave * mix(.66, 1.04, dirt); if (t >= 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .15, .09), smoothstep(.66, .82, dirt) * .45 * (1. - t));`,
  };
  const dressed = new Map();
  const dress = (source, kind) => {
    const id = source.uuid + kind; if (dressed.has(id)) return dressed.get(id);
    const m = source.clone(), before = source.onBeforeCompile, key = source.customProgramCacheKey.call(source);
    m.onBeforeCompile = (sh, r) => {
      before.call(source, sh, r); sh.uniforms.akA = mapA; sh.uniforms.akB = mapB;
      if (kind === 'bank') sh.uniforms.akSun = { value: sun };
      sh.vertexShader = 'attribute vec3 extra; varying vec3 vAt, vUp, vExtra;\n' + (kind === 'bank' ? 'attribute vec4 bank; varying vec4 vBank;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 akW = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          akW = instanceMatrix * akW;
        #endif
        vAt = (modelMatrix * akW).xyz; vUp = normal; vExtra = extra; ${kind === 'bank' ? 'vBank = bank;' : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (kind === 'bank' ? '#define BANK\nvarying vec4 vBank; uniform vec3 akSun;\n' : '') + GLSL).replace('#include <dithering_fragment>', '#include <dithering_fragment>' + (kind === 'bank' ? '\n gl_FragColor.a = .05 + .8 * max(0., dot(normalize(vBank.xyz), akSun));   // なめらかな日当たりを画面処理へ渡す' : '')).replace('#include <alphamap_fragment>', '{' + BODY[kind === 'bank' ? 'ground' : kind] + '}\n#include <alphamap_fragment>')
        .replace('#include <normal_fragment_begin>', `float faceDirection = 1.; vec3 normal = normalize(${kind === 'rail' ? 'vec3(0.)' : kind === 'bank' ? '(viewMatrix * vec4(normalize(vBank.xyz), 0.)).xyz * .35' : 'normalize(vNormal) * sign(vUp.y + .001) * .35'} + (viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 geometryNormal = normal;`);   // 明暗は画面処理(real-film.js)が付けるので、ここではゆるく
    };
    m.customProgramCacheKey = () => key + '-akagi-' + kind; dressed.set(id, m); return m;
  };
  const extra = (g, fill) => { if (g.getAttribute('extra')) return; const c = g.getAttribute('position').count, a = new Float32Array(c * 3); for (let i = 0; i < c; i++) fill(a, i); g.setAttribute('extra', new THREE.BufferAttribute(a, 3)); };
  const flat = (x) => (a, i) => { a[i * 3] = x; };

  // ---- 山の谷と尾根の明暗(谷は暗く、尾根は明るく)を、6m 升目の地面の点ごとに ----
  const gg = ground.geometry, P = gg.getAttribute('position'), W = course.groundCols, D = P.count / W;
  {
    const h = new Float32Array(P.count); for (let i = 0; i < h.length; i++) h[i] = course.dRoad[i] < 45 ? NaN : P.getY(i);
    for (let i = 0; i < h.length; i++) if (Number.isNaN(h[i])) h[i] = P.getY(i) + (course.dRoad[i] < 26 ? 6 : 0);   // 道のまわりは 6m 下げてあるので戻す
    const blur = (src, r) => { let a = src; for (const [step, len, lines, next] of [[1, W, D, W], [W, D, W, 1]]) { const b = new Float32Array(a.length); for (let q = 0; q < lines; q++) { let sum = 0, m = 0; const o = q * next; for (let k = 0; k < r && k < len; k++) { sum += a[o + k * step]; m++; } for (let k = 0; k < len; k++) { if (k + r < len) { sum += a[o + (k + r) * step]; m++; } if (k - r - 1 >= 0) { sum -= a[o + (k - r - 1) * step]; m--; } b[o + k * step] = sum / m; } } a = b; } return a; };
    const near = blur(h, 5), wide = blur(blur(h, 14), 14);
    extra(gg, (a, i) => { const f = (h[i] - near[i]) * .045 + (near[i] - wide[i]) * .020; a[i * 3] = Math.max(.42, Math.min(1.32, 1 + (f < 0 ? f * 1.5 : f * .7))); a[i * 3 + 2] = course.dRoad[i]; });
  }
  const soil = dress(ground.material, 'ground');
  // ---- 地面を区画に分ける(頂点は共有。画面の外の区画は描かない) ----
  const land = new THREE.Group(); land.name = 'AkagiGround';
  {
    const idx = gg.getIndex().array, tiles = new Map(), attributes = Object.entries(gg.attributes);
    for (let t = 0; t < idx.length; t += 3) { const k = Math.floor((idx[t] % W) / TILE) + Math.floor(Math.floor(idx[t] / W) / TILE) * 64; let l = tiles.get(k); if (!l) tiles.set(k, l = []); l.push(idx[t], idx[t + 1], idx[t + 2]); }
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const l of tiles.values()) {
      const g = new THREE.BufferGeometry(); for (const [name, a] of attributes) g.setAttribute(name, a); g.setIndex(l);
      box.makeEmpty(); for (const i of l) box.expandByPoint(v.fromBufferAttribute(P, i)); g.boundingBox = box.clone(); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, soil); m.name = 'AkagiGround'; m.renderOrder = .5; land.add(m);
    }
  }
  scene.remove(ground); scene.add(land);

  extendEnds(course);

  // ---- 道・路肩・線 / 道わきの地面 / 駐車場 / ガードレール ----
  const lanes = (g, name) => {   // 道の帯(道の 1 点に 2 頂点)なら、横の位置と道のりを持たせる
    if (g.userData.band) return true; const p = g.getAttribute('position'); if (p.count !== n * 2) return false;
    extra(g, (a, i) => { const r = i >> 1, q = route[r], t = tangents[r]; a[i * 3] = (p.getX(i) - q.x) * t.x + (p.getZ(i) - q.z) * t.z; a[i * 3 + 1] = routeS[r]; }); return true;
  };
  const surface = (o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.isInstancedMesh && o.name !== 'GunmaGuardrail') return;
    const name = o.material.name;
    if (name === 'GunmaRoad' || name === 'GunmaShoulder') { const band = lanes(o.geometry); if (!band) extra(o.geometry, flat(0)); o.material = dress(o.material, band ? 'road' : 'lot'); }
    else if (name === 'GunmaCenterLine' || name === 'GunmaEdgeLine') { extra(o.geometry, flat(0)); o.material = dress(o.material, 'line'); }
    else if (name === 'GunmaGrass' && o.geometry.getAttribute('bank')) o.material = dress(o.material, 'bank');
    else if (name === 'GunmaGrass') { extra(o.geometry, flat(1)); o.material = dress(o.material, 'ground'); }
    else if (name === 'GunmaGuardrail' && o.material.visible !== false) { const h = [0, 0, 1, 0, 1, 1]; extra(o.geometry, o.isInstancedMesh ? flat(-1) : (a, i) => { a[i * 3] = h[i % 6]; }); o.material = dress(o.material, 'rail'); o.material.emissive.setHex(0x0c0c0c); }
    else if (o.name === 'AkagiFarGround') { extra(o.geometry, (a, i) => { a[i * 3] = 1; a[i * 3 + 2] = 999; }); o.material = dress(o.material, 'ground'); o.renderOrder = .6; }
  };
  smoothBanks(course);
  group.traverse(surface); scenery.traverse(surface);
  scenery.traverse((o) => { if (o.name === 'akagi-roadside') o.renderOrder = .4; });

  scenery.traverse((o) => { if (o.name === 'akagi-grass-tufts') o.material.color.setRGB(.50, .52, .40); });   // 草の株の色を、地面に合わせて落ち着かせる

  // ---- 駐車場の部品は、近い時だけ ----
  const parts = []; { const s = new THREE.Sphere(); for (const o of scenery.children) if (/^akagi-(parking-fence|toilet|himeyuri|shinsaka|vending)/.test(o.name) && o.name !== 'akagi-parking-fence-wall') { new THREE.Box3().setFromObject(o).getBoundingSphere(s); if (o.name === 'akagi-parking-fence-posts') { s.center.set(-1540, 5, 1795); s.radius = 90; } parts.push([o, s.center.x, s.center.z, s.radius]); } }

  // ---- 木 ---- 位置・高さ・本数は今のまま。近い木だけを選び、手前から順に並べて 1 回で描く
  for (const o of course.treesOn) { scenery.remove(o); o.dispose?.(); }
  const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  const exact = new Set(course.treesExact.map(([x, z]) => x + ',' + z));   // 座標で決めた木は、いつも残す
  const all = course.treePts.concat(course.treeFill).filter(([x, , z, , d]) => (d ?? 0) < BELT || exact.has(x + ',' + z)).map(([x, y, z, h, d, wide]) => ({ x, y, z, h: h * TREE_SIZE, w: wide ? Math.max(.62, Math.min(1, wide / (h * TREE_SIZE * .92))) : 1, deep: THREE.MathUtils.smoothstep(d ?? 0, 2.5, 8) }));   // deep: 森の奥(0 = 道ぎわ, 1 = 奥)
  // 絵の種類の選び方と明るさのばらつきも、もとの treeBillboards(osm-city.js)と同じ
  for (const t of all) t.tone = .85 + hash(t.x, t.z, 5) * .2;
  plantSpecies(course, all, hash);
  for (const [x, y, z, h, w, kind, d, gx, gz] of course.undergrowth) all.push({ x, y, z, h, w: w / h, gx, gz, shrub: true, kind: 12 + kind + (kind === 2 && hash(x, z, 7) < .5 ? 1 : 0) + (hash(x, z, 8) < .5 ? .5 : 0), tone: (kind === 2 ? .50 : .62) + hash(x, z, 5) * .22, deep: THREE.MathUtils.smoothstep(d, 1.5, 7) * .85 });
  const leafMap = art; leafMap.colorSpace = THREE.SRGBColorSpace; leafMap.anisotropy = 4;
  const shape = { value: 1 };
  const leaf = new THREE.MeshLambertMaterial({ map: leafMap, alphaTest: .5, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (sh) => {
    sh.uniforms.sun = { value: sun }; sh.uniforms.shape = shape; sh.uniforms.box = { value: BOX.map((b) => new THREE.Vector4(...b)) };
    sh.vertexShader = 'attribute vec3 look; uniform vec4 box[16]; uniform vec3 sun; varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n float cell = floor(look.x); vec4 fit = box[int(cell)]; vec2 on = vec2(mix(fit.x, fit.y, uv.x), mix(fit.z, fit.w, uv.y)); bool flip = fract(look.x) > .25; float side = on.x; vMapUv = vec2(mod(cell, 4.) + mix(.006, .994, side), 3. - floor(cell / 4.) + mix(.002, .994, on.y)) * .25;   // 4 × 4 ます。小数 .5 は左右逆')
      .replace('#include <project_vertex>', `
        vec2 leafAt = vec2((on.x - .5) * (flip ? -1. : 1.), on.y); vec4 foot = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float size = length(instanceMatrix[1].xyz), wide = length(instanceMatrix[0].xyz);
        vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]) + vec3(1e-5, 0., 0.));
        vec4 mvPosition = viewMatrix * vec4(foot.xyz + right * leafAt.x * wide + vec3(0., leafAt.y * size + dot(right.xz, instanceMatrix[2].xy) * leafAt.x * wide, 0.), 1.);
        gl_Position = projectionMatrix * mvPosition; vTone = look.y; vDeep = look.z; vPart = vec2(leafAt.x * 2., leafAt.y);
        vec3 back = normalize(vec3(viewMatrix[0][2], 0., viewMatrix[2][2]) + vec3(0., 0., 1e-5)); vSun = vec3(dot(right, sun), sun.y, dot(back, sun));   // 太陽の向き(木の絵から見て 右, 上, 手前)`);
    sh.fragmentShader = 'varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart; uniform float shape;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 a = dFdx(vMapUv) * 2048., b = dFdy(vMapUv) * 2048.; diffuseColor.a *= 1. + .20 * max(0., .5 * log2(max(dot(a, a), dot(b, b)))); }   // 遠くで縮んだ時に、細い枝や葉が消えてスカスカにならないように
        if (diffuseColor.a < .5) discard;   // 葉のない所は、明暗を計算する前に終わる
        // 2D の絵に立体の明暗を付ける: 樹冠を丸い形とみなして、太陽の側を明るく、反対側・下・内側を暗く
        vec2 q = vec2(vPart.x * 1.05, (vPart.y - .58) * 2.3); float rr = min(dot(q, q), 1.); vec3 round = vec3(q * inversesqrt(max(dot(q, q), 1.)), sqrt(1. - rr));
        float face = dot(round, vSun);
        // 葉のかたまりごとの明暗: 絵をぼかしたもので、太陽の側に葉がない所(ふち)を明るく、かたまりの陰を暗く
        vec4 soft = texture2D(map, vMapUv + normalize(vSun.xy + 1e-4) * vec2(.055 / 4.), 4.); float open = 1. - soft.a, clump = dot(diffuseColor.rgb - soft.rgb, vec3(.8));
        float shade = mix(.46, 1.12, smoothstep(-.55, 1., face)) * (1. + open * .10) * (1. + clamp(clump * 2.2, -.30, .35));
        diffuseColor.rgb *= vTone * mix(1., shade, shape);
        // 森の奥は、昼でも下のほうが暗い
        diffuseColor.rgb *= mix(1., mix(.10, 1., smoothstep(.34, .90, vPart.y)), vDeep);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;');   // 裏表で明るさを変えない
  };
  leaf.customProgramCacheKey = () => 'akagi-leaf';
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const looks = new THREE.InstancedBufferAttribute(new Float32Array(all.length * 3), 3).setUsage(THREE.DynamicDrawUsage); quad.setAttribute('look', looks);
  const trees = new THREE.InstancedMesh(quad, leaf, all.length); trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trees.computeBoundingBox = () => { trees.boundingBox = new THREE.Box3(new THREE.Vector3(-900, 0, -900), new THREE.Vector3(900, 400, 900)); }; trees.computeBoundingSphere = () => { trees.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); };   // 影を落とす物を集める時の大きさ(中身は動く)
  trees.name = 'akagi-trees'; trees.frustumCulled = false; scenery.add(trees);
  const last = new THREE.Vector3(1e9, 0, 0), M = trees.instanceMatrix.array; let lastRange = 0;
  const relay = (x, z) => {
    const R = lastRange, pick = [];
    for (const t of all) { const d = Math.hypot(t.x - x, t.z - z); if (d < (t.shrub ? R * .32 : R)) { t.d = d; pick.push(t); } }
    pick.sort((a, b) => a.d - b.d);
    pick.forEach((t, i) => { const s = (t.shrub ? t.h * Math.min(1, .15 + (R * .32 - t.d) / 25) : t.h * 1.07 * Math.min(1, .15 + (R - t.d) / 50)), o = i * 16; M.fill(0, o, o + 16); M[o] = s * t.w; M[o + 5] = M[o + 10] = s; M[o + 8] = t.gx || 0; M[o + 9] = t.gz || 0; M[o + 12] = t.x; M[o + 13] = t.y; M[o + 14] = t.z; M[o + 15] = 1; looks.setXYZ(i, t.kind, t.tone, t.deep); });   // 遠くの端では小さく(急に出ない)
    trees.count = pick.length; trees.instanceMatrix.needsUpdate = looks.needsUpdate = true;
  };

  // 道わきの霧など、すける物が重なっても、斜面から画面処理へ渡す日当たり(不透明度)を書き換えない
  let clear = false; const keepAlpha = () => scene.traverse((o) => { const m = o.name === 'MoorGroundFog' && o.material; if (!m) return; clear = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.needsUpdate = true; });
  let night = false;
  // ---- 長い草 ---- 従来の 2D の草の株(akagi-grass-tufts)と同じ絵を長くした物。道のふちから 1.5m より奥の森の足元に(利用者の指示)。40m 四方ごとに、近くだけ描く
  const meadow = [];
  if (course.longGrass.length) { let tuft = null; scenery.traverse((o) => { if (!tuft && o.name === 'akagi-grass-tufts') tuft = o; });
    const cells = new Map(); for (const g of course.longGrass) { const k = Math.floor(g[0] / 40) + ',' + Math.floor(g[2] / 40); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(g); }
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Z = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), blade = tuft.material.clone(); blade.onBeforeCompile = tuft.material.onBeforeCompile; blade.customProgramCacheKey = tuft.material.customProgramCacheKey; blade.color.setRGB(.40, .44, .28);
    for (const list of cells.values()) {
      const m = new THREE.InstancedMesh(tuft.geometry, blade, list.length); let x = 0, z = 0;
      list.forEach(([a, y, b, h, d], i) => { const w = h * (1.1 + hash(a, b, 2) * .7), shade = (1 - .78 * THREE.MathUtils.smoothstep(d, 4, 11)) * (.82 + hash(a, b, 3) * .30), dry = hash(a, b, 4); m.setMatrixAt(i, M4.compose(V.set(a, y, b), Q.setFromAxisAngle(Y, hash(a, b, 1) * 3.14), Z.set(w, h, w))); m.setColorAt(i, C.setRGB(shade * (1 + dry * .18), shade, shade * (1 - dry * .12))); x += a; z += b; });
      m.name = 'akagi-long-grass'; m.computeBoundingSphere(); m.visible = false; scenery.add(m); meadow.push([m, x / list.length, z / list.length]);
    } }

  // 昼に黒く沈まないよう自分で少し光る物(駐車場の金網・看板)は、夜は光らせない(利用者の指示: 夜に金網が発色して見える)。ガードレールはそのまま
  const glows = new Map(); for (const root of new Set([course.group, scenery])) root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.emissive?.getHex() && m.name !== 'GunmaGuardrail') glows.set(m, m.emissiveIntensity ?? 1); });
  document.body.dataset.akagiTrees = all.length;
  return {
    trees, land,
    update(camera, isNight) {
      if (!clear) { keepAlpha(); clear = true; }
      const p = camera.position, R = isNight ? NIGHT_RANGE : DAY_RANGE; if (night !== isNight || !lastRange) for (const [m, k] of glows) m.emissiveIntensity = isNight ? 0 : k; night = isNight; shape.value = night ? .35 : 1;
      if (Math.hypot(p.x - last.x, p.z - last.z) > 10 || lastRange !== R) { last.copy(p); lastRange = R; relay(p.x, p.z); }
      for (const [m, x, z] of meadow) m.visible = Math.hypot(x - p.x, z - p.z) < (night ? 70 : 125);
      for (const [o, x, z, r] of parts) o.visible = Math.hypot(x - p.x, z - p.z) - r < (night ? 130 : 320);
    },
  };
}

// 道の両端(ふもとの直線の終わり・観光案内所側の終わり)の先: 道が草の前で切れて見えないよう、同じ道・ガードレール・土手を 150m 先まで続ける。見た目だけ(走る所は変えない)
function extendEnds(course) {
  const { route, group, scenery, roadHalf: R } = course, n = route.length, EDGE = R + .9, RAIL = R + 1.25, STEP = 3, N = 50;
  const look = {}; for (const root of [group, scenery]) root.traverse((o) => { if (o.isMesh && o.material?.name && o.material.visible !== false) look[o.material.name] ||= o.material; });
  const soil = new THREE.MeshLambertMaterial({ name: 'GunmaGrass', vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  for (const [e, q] of [[n - 1, n - 6], [0, 5]]) {
    const A = route[e], B = route[q], l = Math.hypot(A.x - B.x, A.z - B.z), fx = (A.x - B.x) / l, fz = (A.z - B.z) / l, slope = (A.y - B.y) / l, sx = fz, sz = -fx;
    const at = (k, o) => [A.x + fx * k * STEP + sx * o, A.z + fz * k * STEP + sz * o];
    // 道の高さ: 同じ傾きで続け、地面にもぐる所は地面の上へ
    const want = Array.from({ length: N + 1 }, (_, k) => k ? Math.max(A.y + slope * k * STEP, ...[-RAIL, -2.4, 0, 2.4, RAIL].map((o) => course.groundHeightAt(...at(k, o)) + .25)) : A.y), y = want.map((_, k) => { let s = 0, m = 0; for (let d = -4; d <= 4; d++) { s += k + d < 0 ? A.y + slope * (k + d) * STEP : want[Math.min(N, k + d)]; m++; } return Math.max(s / m, want[k]); }); y[0] = A.y;
    const ribbon = (offs, height, colour) => {
      const p = [], c = [], idx = [], w = offs.length;
      for (let k = 0; k <= N; k++) offs.forEach((o, i) => { const [x, z] = at(k, o); p.push(x, height(k, o, x, z), z); if (colour) c.push(...colour(o)); if (k < N && i + 1 < w) { const a = k * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const track = (g) => { const p = g.getAttribute('position'), a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = (p.getX(i) - A.x) * sx + (p.getZ(i) - A.z) * sz; a[i * 3 + 1] = course.routeS[e] + (e ? 1 : -1) * (i >> 1) * STEP; } g.setAttribute('extra', new THREE.BufferAttribute(a, 3)); g.userData.band = true; return g; };
    const add = (name, g, material, to = group) => { const m = new THREE.Mesh(g, material); m.name = name; to.add(m); };
    const flat = (lift) => (k) => y[k] + lift;
    add('GunmaRoad', track(ribbon([-R, R], flat(0))), look.GunmaRoad);
    for (const s of [-1, 1]) { const sort = (a, b) => [a * s, b * s].sort((u, v) => u - v);
      add('GunmaShoulder', track(ribbon(sort(R, EDGE), flat(-.01))), look.GunmaShoulder); add('GunmaEdgeLine', ribbon(sort(R - .25, R - .1), flat(.02)), look.GunmaEdgeLine);
      const v = [], P = (k, h) => { const [x, z] = at(k, RAIL * s); return [x, y[k] + h, z]; };
      for (let k = 0; k < N; k++) v.push(...P(k, .45), ...P(k + 1, .45), ...P(k + 1, .8), ...P(k, .45), ...P(k + 1, .8), ...P(k, .8));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); add('GunmaGuardrail', g, look.GunmaGuardrail, scenery);
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .8, .12), look.GunmaGuardrail, N / 2), M = new THREE.Matrix4(); for (let k = 0; k < N / 2; k++) { const [x, z] = at(k * 2 + 1, (RAIL + .08) * s); posts.setMatrixAt(k, M.makeTranslation(x, y[k * 2 + 1] + .4, z)); } posts.computeBoundingSphere(); posts.name = 'GunmaGuardrail'; scenery.add(posts);
    }
    add('GunmaCenterLine', ribbon([-.075, .075], flat(.02)), look.GunmaCenterLine);
    // 土手: 道のふちから、まわりの地面へ下りる
    const offs = [-34, -24, -16, -10, -EDGE - 1, -EDGE, EDGE, EDGE + 1, 10, 16, 24, 34], grass = [.17, .26, .08], wood = [.02, .035, .015];
    add('akagi-roadside', ribbon(offs, (k, o, x, z) => { const d = Math.abs(o) - EDGE, h = course.groundHeightAt(x, z); if (d <= 0) return y[k] - .06; const down = Math.max(h - .15, y[k] - .1 - .7 * d); return Math.abs(o) >= 34 ? Math.min(h, down) - .6 : down; }, (o) => (Math.abs(o) < 9 ? grass : wood)), soil, scenery);
  }
}

// 従来の 2D の木の絵(6 種)を元に: 幹だけの部分を 6 割に縮めて葉の茂みを低い所まで下げる(枝は足さない。木の高さは変えない)。
// 丸い輪郭は、ふちから飛び出す葉で崩す(利用者の指示)。元の絵(osm-city.js)とほかのマップは変えない
const CROWNS = [[.92, .06, .55, .27], [.80, .03, .62, .25], [.55, .03, .70, .22], [.95, .14, .55, .29], [.70, .05, .66, .30], [.85, .08, .58, .24]];   // [幅, 上, 下, 色あい]: osm-city.js の TREE_KINDS と同じ
function lowerCrowns(map) {
  const src = map.image, S = src.height, cv = document.createElement('canvas'); cv.width = src.width; cv.height = S; const c = cv.getContext('2d'); let s = 1226;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), between = (a, b) => a + (b - a) * rnd();
  c.lineCap = 'round';
  CROWNS.forEach((own, k) => {
    const from = [0, 1, 2, 5, 1, 5][k], mirror = k === 3 || k === 4 ? -1 : 1, [w, top, bot, hue] = CROWNS[from], sx = from * S;   // 箱形(3)ときのこ形(4)の木は使わず、形のよい木を左右逆にして使う(利用者の指摘)
    const ox = k * S, mid = ox + S / 2, cut = Math.round((bot + .03) * S), trunk = S - cut, down = trunk * .4;
    c.save(); c.beginPath(); c.rect(ox + 3, 0, S - 6, S); c.clip();
    const bell = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    // 葉 1 枚: 元の絵と同じ大きさ・色あい
    const leaf = (x, y, light) => { const r = S * between(.007, .015); c.fillStyle = `hsl(${Math.round((hue + between(-.022, .022)) * 360)},${Math.round(between(46, 68))}%,${Math.round((light + between(-.045, .045)) * 100)}%)`; c.beginPath(); c.ellipse(x, y, r, r * between(.5, .8), rnd() * 3.14, 0, 6.3); c.fill(); };
    const low = cut + down;
    // てっぺんは元の高さのまま。同じ葉の茂みを、下げた位置(奥、少し暗く)と元の位置(手前)に 2 枚重ねて、下へ長い樹冠にする
    const one = document.createElement('canvas'); one.width = S; one.height = cut; const o = one.getContext('2d'); if (mirror < 0) { o.translate(S, 0); o.scale(-1, 1); } o.drawImage(src, sx, 0, S, cut, 0, 0, S, cut); o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'destination-out'; for (let q = 0; q < 260; q++) { const e = rnd() < .5 ? 0 : S; o.beginPath(); o.ellipse(e + (e ? -1 : 1) * S * .055 * rnd() * rnd(), rnd() * cut, S * between(.012, .034), S * between(.008, .022), rnd() * 3.14, 0, 6.3); o.fill(); }   // 元の絵の左右のまっすぐな切れ目を、葉の形に欠けさせる
    const crown = (dy, wide = .94) => { c.save(); c.translate(mid, dy); c.scale(wide < 0 ? -1 : 1, 1); c.drawImage(one, 0, 0, S, cut, -S * Math.abs(wide) / 2, 0, S * Math.abs(wide), cut); c.restore(); };   // wide < 0: 左右逆
    c.drawImage(src, sx, cut, S, trunk, ox, low, S, trunk * .6);
    c.fillStyle = '#43352a'; c.fillRect(mid - S * .014, cut * .8, S * .028, low - cut * .8 + 2);
    c.filter = 'brightness(.50)'; crown(down, -.74); c.filter = 'brightness(.66)'; crown(down * .62, .84); c.filter = 'brightness(.84)'; crown(down * .30, -.90); c.filter = 'none'; crown(0);   // 下の段は左右逆・すこし細く(同じ形が 2 段に重なって見えない)
    // 丸い輪郭を、はみ出す葉で崩す
    const midY = S * (top + bot) / 2, ry = S * (bot - top) / 2, rx = S * w / 2 * .92;
    for (let q = 0; q < 70; q++) { const a = rnd() * 6.283, dy = Math.sin(a) > 0 ? down : 0, x = mid + Math.cos(a) * rx * between(.80, 1.0), y = midY + dy * rnd() + Math.sin(a) * ry * between(.80, 1.02) + (Math.sin(a) > .5 ? dy * .5 : 0); for (let m = between(3, 12); m > 0; m--) leaf(x + bell() * S * .032, y + bell() * S * .024, y < midY ? .32 : .21); }
    c.restore();
  });
  const out = new THREE.CanvasTexture(cv); out.colorSpace = THREE.SRGBColorSpace; out.anisotropy = 4; return out;
}

// 道わきの斜面の点ごとに、まわりとならした向き(xyz)と、壁の上端の線までの距離(w)、道のりを持たせる。面の形は変えない
function smoothBanks(course) {
  const { routeS, route, scenery } = course, all = []; scenery.traverse((o) => { if (o.isMesh && o.userData.bank) all.push(o); }); if (!all.length) return;
  const { row, n } = all[0].userData.bank, size = 2 * n * row, N = new Float32Array(size * 3), K = new Float32Array(size * 3), KA = new Float32Array(size), LINKS = 12, link = new Int32Array(size * LINKS), count = new Uint8Array(size), same = new Int32Array(size).fill(-1);
  const at = new Float32Array(size * 3).fill(NaN);
  for (const o of all) { const p = o.geometry.getAttribute('position').array, id = o.userData.bank.id; for (let i = 0; i < id.length; i++) { at[id[i] * 3] = p[i * 3]; at[id[i] * 3 + 1] = p[i * 3 + 1]; at[id[i] * 3 + 2] = p[i * 3 + 2]; } }
  for (let g = 0; g < size; g++) { const h = g - 1; same[g] = g % row && at[g * 3] === at[h * 3] && at[g * 3 + 1] === at[h * 3 + 1] && at[g * 3 + 2] === at[h * 3 + 2] ? same[h] : g; }   // 途中で止まった列は、同じ点が重なっている
  const join = (g, h) => { const s = g * LINKS, c = count[g]; for (let q = 0; q < c; q++) if (link[s + q] === h) return; if (c < LINKS) { link[s + c] = h; count[g]++; } };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = [0, 0, 0];
  for (const o of all) {
    if (o.userData.level !== 'fine') continue;
    const p = o.geometry.getAttribute('position'), k = o.geometry.getAttribute('color').array, { id, wall } = o.userData.bank;
    for (let t = 0; t < p.count; t += 3) {
      a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1).sub(a); c.fromBufferAttribute(p, t + 2).sub(a); b.cross(c); const area = b.length(); if (area < .02) continue; if (b.y < 0) b.negate();
      for (let q = 0; q < 3; q++) v[q] = same[id[t + q]];
      for (const g of v) { N[g * 3] += b.x; N[g * 3 + 1] += b.y; N[g * 3 + 2] += b.z; if (!wall[t]) { for (let q = 0; q < 3; q++) K[g * 3 + q] += k[t * 3 + q] * area; KA[g] += area; } for (const h of v) if (h !== g) join(g, h); }
    }
  }
  for (let g = 0; g < size; g++) { const l = Math.hypot(N[g * 3], N[g * 3 + 1], N[g * 3 + 2]) || 1; for (let q = 0; q < 3; q++) { N[g * 3 + q] /= l; if (KA[g]) K[g * 3 + q] /= KA[g]; } }
  for (let pass = 0; pass < 4; pass++) {   // 日当たりの向きだけ、となりの点とならす(タイル張りに見えないように)。コンクリートと草のさかい目は、下の「壁の上端の線」で決める
    const M = N.slice(); for (let g = 0; g < size; g++) { const m = count[g]; if (!m) continue; for (let q = 0; q < 3; q++) { let s = 0; for (let e = 0; e < m; e++) s += M[link[g * LINKS + e] * 3 + q]; N[g * 3 + q] = M[g * 3 + q] * .4 + s / m * .6; } }
  }
  // 草・茂み・森の色も、点ごとにならす(面ごとの四角い色分けを残さない)
  for (let pass = 0; pass < 2; pass++) { const M = K.slice(), H = KA.slice(); for (let g = 0; g < size; g++) { let m = 0, x = 0, y = 0, z = 0; for (let e = 0; e < count[g]; e++) { const h = link[g * LINKS + e]; if (H[h]) { m++; x += M[h * 3]; y += M[h * 3 + 1]; z += M[h * 3 + 2]; } } if (!m) continue; const w = H[g] ? .5 : 1; K[g * 3] = M[g * 3] * (1 - w) + x / m * w; K[g * 3 + 1] = M[g * 3 + 1] * (1 - w) + y / m * w; K[g * 3 + 2] = M[g * 3 + 2] * (1 - w) + z / m * w; KA[g] = 1; } }
  // 壁の上端の線: 道の点ごとに、コンクリートが道の端から何 m までかを出し、道に沿ってなめらかにする(3m ごとの列の階段を残さない)
  const off = (g) => { const f = g - g % row, r = Math.floor(g % (n * row) / row), d = (h) => Math.hypot(at[h * 3] - route[r].x, at[h * 3 + 2] - route[r].z); return d(g) - d(f); };
  let T = new Float32Array(2 * n).fill(.6);
  for (const o of all) if (o.userData.level === 'fine') { const { id, wall } = o.userData.bank; for (let i = 0; i < id.length; i++) if (wall[i]) { const s = Math.floor(id[i] / row), d = off(id[i]); if (d > T[s]) T[s] = d; } }
  for (let pass = 0; pass < 4; pass++) { const M = T.slice(); for (let s = 0; s < 2 * n; s++) { const i = s % n; T[s] = (M[i ? s - 1 : s] + M[s] * 2 + M[i < n - 1 ? s + 1 : s]) / 4; } }
  for (const o of all) {
    const { id, wall } = o.userData.bank, m = id.length, bank = new Float32Array(m * 4), extra = new Float32Array(m * 3), k = o.geometry.getAttribute('color').array;
    for (let i = 0; i < m; i++) { const g = same[id[i]], on = count[g]; bank[i * 4] = on ? N[g * 3] : 0; bank[i * 4 + 1] = on ? N[g * 3 + 1] : 1; bank[i * 4 + 2] = on ? N[g * 3 + 2] : 0; const s = Math.floor(id[i] / row), far = off(id[i]); bank[i * 4 + 3] = T[s] - far;
      if (KA[g]) { k[i * 3] = K[g * 3]; k[i * 3 + 1] = K[g * 3 + 1]; k[i * 3 + 2] = K[g * 3 + 2]; } else { k[i * 3] = .11; k[i * 3 + 1] = .17; k[i * 3 + 2] = .055; }
      if (T[s] > 1.2 && id[i] % row < 4) { k[i * 3] = .15; k[i * 3 + 1] = .205; k[i * 3 + 2] = .07; }   // 壁の根元の草の帯
      extra[i * 3] = 1; extra[i * 3 + 1] = routeS[s % n]; extra[i * 3 + 2] = Math.min(33, far); }   // 模様の横の位置 = 道のり、縦 = 高さと道の端からの距離
    o.geometry.setAttribute('bank', new THREE.BufferAttribute(bank, 4)); o.geometry.setAttribute('extra', new THREE.BufferAttribute(extra, 3)); delete o.userData.bank;
  }
  // すき間をふさいだ面のうち、コンクリートの下に当たる所
  scenery.traverse((o) => { const W = o.isMesh && o.geometry.userData.stone; if (!W) return; const g = o.geometry, p = g.getAttribute('position'), r = g.getAttribute('normal'), m = p.count, bank = new Float32Array(m * 4), extra = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) { bank[i * 4] = r.getX(i); bank[i * 4 + 1] = r.getY(i); bank[i * 4 + 2] = r.getZ(i); bank[i * 4 + 3] = W[i] ? 3 : -3; extra[i * 3 + 2] = 9; extra[i * 3] = 1; extra[i * 3 + 1] = p.getX(i) * .7 + p.getZ(i) * .7; }
    g.setAttribute('bank', new THREE.BufferAttribute(bank, 4)); g.setAttribute('extra', new THREE.BufferAttribute(extra, 3)); });
}
