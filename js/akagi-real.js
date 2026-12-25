// 赤城山の実写風(real-looks.js の touge)で使う部品。道・ガードレール・木の位置や形は akagi-map.js のまま、表面と描く範囲だけを変える。
//   地面・道・斜面・ガードレールの表面 / 木(従来の 2D の木。近い所だけ、手前から順に 1 回で描く)/ 道の両端の先 / 地面の区画分け(見える所だけ描く)
// 絵は tools/akagi/make_real_textures.py で作る。
import * as THREE from '../lib/three.module.js';

const DAY_RANGE = 430, NIGHT_RANGE = 170;       // 木を描く距離 m(昼, 夜)
const TREE_SIZE = 1.0;                           // 木の大きさ(もとの高さに対して)
const TILE = 36;                                // 地面の 1 区画(6m 升目の数)

export function dressAkagi(course, scene, sun) {
  const { route, routeS, tangents, ground, group, scenery, roadHalf } = course, n = route.length;
  const loader = new THREE.TextureLoader();
  const pattern = (name) => { const t = loader.load('picture/akagi/' + name + '.png?v=1'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const mapA = { value: pattern('ground-a') }, mapB = { value: pattern('ground-b') };   // a: 樹冠, 木ごとの色, 下草 / b: 舗装, コンクリート, 大きなむら

  // ---- 表面 ----
  const GLSL = `
    varying vec3 vAt; varying vec3 vUp; varying vec3 vExtra; uniform sampler2D akA, akB;
    vec3 akForest(vec2 w, float d, float fold, float away){   // away: 道からの距離
      float stand = texture2D(akB, w / 330.).b, k = smoothstep(120., 230., d) * max(smoothstep(60., 115., away), smoothstep(320., 430., d)); vec3 floorC = vec3(0.), woods = vec3(0.);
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
      vec3 c = akForest(w, d, vExtra.x, vExtra.z);
      if (lawn > 0.) {
        // 葉が立って見える草: 目の方向へずらしながら、葉の先の高さから根元へ 6 段しらべ、最初に当たった葉の高さで明暗を決める(先は明るく、根元は暗い)
        vec3 V = (vec4(vViewPosition, 0.) * viewMatrix).xyz; vec2 lean = V.xz / max(abs(V.y), .001); lean *= min(1., 3.2 / max(length(lean), .001));
        float close = 1. - smoothstep(26., 60., d), tall = 0.;
        if (close > 0.) for (int i = 0; i < 6; i++) {
          float h = 1. - float(i) / 6.; vec2 q = w + lean * h * .20;                                       // 草たけ 20cm
          float top = texture2D(akB, q / 1.9).r * .50 + texture2D(akB, q.yx / 4.3).g * .62; if (top > h) { tall = h; break; }
        }
        float tuft = texture2D(akB, w / 5.3).g * .5 + texture2D(akA, w / 8.3).b * .5, dry = texture2D(akB, w.yx / 9.7).b;   // 株ごとの明暗と、枯れ葉まじり
        vec3 g = mix(vec3(.034, .062, .014), vec3(.074, .098, .026), smoothstep(.25, .80, m2)); g = mix(g, vec3(.128, .116, .050), smoothstep(.52, .84, dry) * .55);
        g *= mix(mix(.50, 1.45, tuft), mix(.16, 1.95, tall * tall * .6 + tall * .4) * mix(.72, 1.24, tuft), close); c = mix(c, g, lawn);
      }
      if (wall > 0.) {   // ザラザラの濃いグレーのコンクリート。上から水の筋、ふちに苔
        vec3 a = abs(normalize(vUp)); float s = smoothstep(.40, .60, a.x / (a.x + a.z + 1e-4)); vec2 u = vec2(mix(w.x, w.y, s), vAt.y);
        float r1 = texture2D(akB, u / 2.3).g, r2 = texture2D(akB, u / 7.9).g, streak = texture2D(akB, vec2(u.x / 9., u.y / 160.)).b, blot = texture2D(akB, u / 31.).b;
        vec3 g = vec3(.054, .054, .052) * mix(.30, 1.70, r1 * .65 + r2 * .35) * mix(.84, 1.12, streak) * mix(.80, 1.18, blot);
        g = mix(g, vec3(.050, .066, .026) * mix(.5, 1.4, r2), smoothstep(.60, .84, blot * .5 + r2 * .5) * .75); c = mix(c, g, wall);
      }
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
      sh.vertexShader = 'attribute vec3 extra; varying vec3 vAt, vUp, vExtra;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 akW = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          akW = instanceMatrix * akW;
        #endif
        vAt = (modelMatrix * akW).xyz; vUp = normal; vExtra = extra;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <alphamap_fragment>', '{' + BODY[kind] + '}\n#include <alphamap_fragment>')
        .replace('#include <normal_fragment_begin>', `float faceDirection = 1.; vec3 normal = normalize(${kind === 'rail' ? 'vec3(0.)' : 'normalize(vNormal) * sign(vUp.y + .001) * .35'} + (viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 geometryNormal = normal;`);   // 明暗は画面処理(real-film.js)が付けるので、ここではゆるく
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
    else if (name === 'GunmaGrass') { extra(o.geometry, flat(1)); o.material = dress(o.material, 'ground'); }
    else if (name === 'GunmaGuardrail' && o.material.visible !== false) { const h = [0, 0, 1, 0, 1, 1]; extra(o.geometry, o.isInstancedMesh ? flat(-1) : (a, i) => { a[i * 3] = h[i % 6]; }); o.material = dress(o.material, 'rail'); o.material.emissive.setHex(0x0c0c0c); }
    else if (o.name === 'AkagiFarGround') { extra(o.geometry, (a, i) => { a[i * 3] = 1; a[i * 3 + 2] = 999; }); o.material = dress(o.material, 'ground'); o.renderOrder = .6; }
  };
  group.traverse(surface); scenery.traverse(surface);
  scenery.traverse((o) => { if (o.name === 'akagi-roadside') o.renderOrder = .4; });

  scenery.traverse((o) => { if (o.name === 'akagi-grass-tufts') o.material.color.setRGB(.50, .52, .40); });   // 草の株の色を、地面に合わせて落ち着かせる

  // ---- 駐車場の部品は、近い時だけ ----
  const parts = []; { const s = new THREE.Sphere(); for (const o of scenery.children) if (/^akagi-(parking-fence|toilet|himeyuri|vending)/.test(o.name) && o.name !== 'akagi-parking-fence-wall') { new THREE.Box3().setFromObject(o).getBoundingSphere(s); if (o.name === 'akagi-parking-fence-posts') { s.center.set(-1540, 5, 1795); s.radius = 90; } parts.push([o, s.center.x, s.center.z, s.radius]); } }

  // ---- 木 ---- 位置・高さ・本数は今のまま。近い木だけを選び、手前から順に並べて 1 回で描く
  for (const o of course.treesOn) { scenery.remove(o); o.dispose?.(); }
  const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  const all = course.treePts.concat(course.treeFill).map(([x, y, z, h, d, wide]) => ({ x, y, z, h: h * TREE_SIZE, w: wide ? Math.max(.62, Math.min(1, wide / (h * TREE_SIZE * .92))) : 1, deep: THREE.MathUtils.smoothstep(d ?? 0, 2.5, 8) }));   // deep: 森の奥(0 = 道ぎわ, 1 = 奥)
  // 絵の種類の選び方と明るさのばらつきも、もとの treeBillboards(osm-city.js)と同じ
  for (const t of all) { t.kind = ((Math.round(t.x * 31 + t.z * 17) % 6) + 6) % 6; t.tone = .85 + hash(t.x, t.z, 5) * .2; }
  const leafMap = lowerCrowns(course.treesOn[0].material.map);
  const shape = { value: 1 };
  const leaf = new THREE.MeshLambertMaterial({ map: leafMap, alphaTest: .5, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (sh) => {
    sh.uniforms.sun = { value: sun }; sh.uniforms.shape = shape;
    sh.vertexShader = 'attribute vec3 look; uniform vec3 sun; varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2(look.x / 6. + mix(.004, 1. / 6. - .004, uv.x), uv.y);')
      .replace('#include <project_vertex>', `
        vec4 foot = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float size = length(instanceMatrix[1].xyz), wide = length(instanceMatrix[0].xyz);
        vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]) + vec3(1e-5, 0., 0.));
        vec4 mvPosition = viewMatrix * vec4(foot.xyz + right * position.x * wide + vec3(0., position.y * size, 0.), 1.);
        gl_Position = projectionMatrix * mvPosition; vTone = look.y; vDeep = look.z; vPart = vec2(position.x * 2., position.y);
        vec3 back = normalize(vec3(viewMatrix[0][2], 0., viewMatrix[2][2]) + vec3(0., 0., 1e-5)); vSun = vec3(dot(right, sun), sun.y, dot(back, sun));   // 太陽の向き(木の絵から見て 右, 上, 手前)`);
    sh.fragmentShader = 'varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart; uniform float shape;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (diffuseColor.a < .5) discard;   // 葉のない所は、明暗を計算する前に終わる
        // 2D の絵に立体の明暗を付ける: 樹冠を丸い形とみなして、太陽の側を明るく、反対側・下・内側を暗く
        vec2 q = vec2(vPart.x * 1.05, (vPart.y - .58) * 2.3); float rr = min(dot(q, q), 1.); vec3 round = vec3(q * inversesqrt(max(dot(q, q), 1.)), sqrt(1. - rr));
        float face = dot(round, vSun);
        // 葉のかたまりごとの明暗: 絵をぼかしたもので、太陽の側に葉がない所(ふち)を明るく、かたまりの陰を暗く
        vec4 soft = texture2D(map, vMapUv + normalize(vSun.xy + 1e-4) * vec2(.055 / 6., .055), 3.5); float open = 1. - soft.a, clump = dot(diffuseColor.rgb - soft.rgb, vec3(.8));
        float shade = mix(.32, 1.08, smoothstep(-.55, 1., face)) * (1. + open * .30) * (1. + clamp(clump * 2.2, -.30, .35));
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
    for (const t of all) { const d = Math.hypot(t.x - x, t.z - z); if (d < R) { t.d = d; pick.push(t); } }
    pick.sort((a, b) => a.d - b.d);
    pick.forEach((t, i) => { const s = t.h * Math.min(1, .15 + (R - t.d) / 50), o = i * 16; M.fill(0, o, o + 16); M[o] = s * t.w; M[o + 5] = M[o + 10] = s; M[o + 12] = t.x; M[o + 13] = t.y; M[o + 14] = t.z; M[o + 15] = 1; looks.setXYZ(i, t.kind, t.tone, t.deep); });   // 遠くの端では小さく(急に出ない)
    trees.count = pick.length; trees.instanceMatrix.needsUpdate = looks.needsUpdate = true;
  };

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

  document.body.dataset.akagiTrees = all.length;
  return {
    trees, land,
    update(camera, isNight) {
      const p = camera.position, R = isNight ? NIGHT_RANGE : DAY_RANGE; night = isNight; shape.value = night ? .35 : 1;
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
  CROWNS.forEach(([w, top, bot, hue], k) => {
    const ox = k * S, mid = ox + S / 2, cut = Math.round((bot + .03) * S), trunk = S - cut, down = trunk * .4;
    c.save(); c.beginPath(); c.rect(ox + 3, 0, S - 6, S); c.clip();
    const bell = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    // 葉 1 枚: 元の絵と同じ大きさ・色あい
    const leaf = (x, y, light) => { const r = S * between(.007, .015); c.fillStyle = `hsl(${Math.round((hue + between(-.022, .022)) * 360)},${Math.round(between(46, 68))}%,${Math.round((light + between(-.045, .045)) * 100)}%)`; c.beginPath(); c.ellipse(x, y, r, r * between(.5, .8), rnd() * 3.14, 0, 6.3); c.fill(); };
    const low = cut + down;
    // てっぺんは元の高さのまま。同じ葉の茂みを、下げた位置(奥、少し暗く)と元の位置(手前)に 2 枚重ねて、下へ長い樹冠にする
    const one = document.createElement('canvas'); one.width = S; one.height = cut; const o = one.getContext('2d'); o.drawImage(src, ox, 0, S, cut, 0, 0, S, cut);
    o.globalCompositeOperation = 'destination-out'; for (let q = 0; q < 260; q++) { const e = rnd() < .5 ? 0 : S; o.beginPath(); o.ellipse(e + (e ? -1 : 1) * S * .055 * rnd() * rnd(), rnd() * cut, S * between(.012, .034), S * between(.008, .022), rnd() * 3.14, 0, 6.3); o.fill(); }   // 元の絵の左右のまっすぐな切れ目を、葉の形に欠けさせる
    const crown = (dy) => c.drawImage(one, 0, 0, S, cut, mid - S * .47, dy, S * .94, cut);
    c.drawImage(src, ox, cut, S, trunk, ox, low, S, trunk * .6);
    c.fillStyle = '#43352a'; c.fillRect(mid - S * .014, cut * .8, S * .028, low - cut * .8 + 2);
    c.filter = 'brightness(.62)'; crown(down); c.filter = 'brightness(.80)'; crown(down * .55); c.filter = 'none'; crown(0);
    // 丸い輪郭を、はみ出す葉で崩す
    const midY = S * (top + bot) / 2, ry = S * (bot - top) / 2, rx = S * w / 2 * .92;
    for (let q = 0; q < 70; q++) { const a = rnd() * 6.283, dy = Math.sin(a) > 0 ? down : 0, x = mid + Math.cos(a) * rx * between(.80, 1.0), y = midY + dy * rnd() + Math.sin(a) * ry * between(.80, 1.02) + (Math.sin(a) > .5 ? dy * .5 : 0); for (let m = between(3, 12); m > 0; m--) leaf(x + bell() * S * .032, y + bell() * S * .024, y < midY ? .32 : .21); }
    c.restore();
  });
  const out = new THREE.CanvasTexture(cv); out.colorSpace = THREE.SRGBColorSpace; out.anisotropy = 4; return out;
}
