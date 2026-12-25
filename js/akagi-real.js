// 赤城山の実写風(real-looks.js の touge)で使う部品。道・ガードレール・木の位置や形は akagi-map.js のまま、表面と描く範囲だけを変える。
//   地面・道・斜面・ガードレールの表面 / 木(従来の 2D の木。近い所だけ、手前から順に 1 回で描く)/ 道の両端の先 / 地面の区画分け(見える所だけ描く)
// 絵は tools/akagi/make_real_textures.py で作る。
import * as THREE from '../lib/three.module.js';

const DAY_RANGE = 430, NIGHT_RANGE = 170;       // 木を描く距離 m(昼, 夜)
const TREE_SIZE = 1.0;                           // 木の大きさ(もとの高さに対して)
const BELT = 36;                                // 木を生やすのは道のふちからこの距離まで m。その先は山肌の模様に任せる(利用者の指示)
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
      vec3 c = akForest(w, d, vExtra.x, vExtra.z);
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
      { vec2 u = vec2(vExtra.y, vAt.y); float r1 = texture2D(akB, u / 2.3).g, r2 = texture2D(akB, u.yx / 7.9).g, ragged = texture2D(akB, u / 5.7).b;
        wall = smoothstep(.20, .32, vBank.w + (ragged - .5) * .20 + (r2 - .5) * .10);                      // ふちは草とまだらに入り組む
        if (wall > 0.) {
          float streak = texture2D(akB, vec2(u.x / 9., u.y / 160.)).b, blot = texture2D(akB, u / 37.).b;
          vec3 g = vec3(.040, .040, .039) * mix(.40, 1.60, r1 * .65 + r2 * .35) * mix(.84, 1.12, streak) * mix(.74, 1.22, blot);
          g = mix(g, vec3(.050, .066, .026) * mix(.5, 1.4, r2), smoothstep(.56, .82, blot * .45 + r2 * .35 + (1. - vBank.w) * .22) * .7); c = mix(c, g, wall);
        } }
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
  const parts = []; { const s = new THREE.Sphere(); for (const o of scenery.children) if (/^akagi-(parking-fence|toilet|himeyuri|vending)/.test(o.name) && o.name !== 'akagi-parking-fence-wall') { new THREE.Box3().setFromObject(o).getBoundingSphere(s); if (o.name === 'akagi-parking-fence-posts') { s.center.set(-1540, 5, 1795); s.radius = 90; } parts.push([o, s.center.x, s.center.z, s.radius]); } }

  // ---- 木 ---- 位置・高さ・本数は今のまま。近い木だけを選び、手前から順に並べて 1 回で描く
  for (const o of course.treesOn) { scenery.remove(o); o.dispose?.(); }
  const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  const exact = new Set(course.treesExact.map(([x, z]) => x + ',' + z));   // 座標で決めた木は、いつも残す
  const all = course.treePts.concat(course.treeFill).filter(([x, , z, , d]) => (d ?? 0) < BELT || exact.has(x + ',' + z)).map(([x, y, z, h, d, wide]) => ({ x, y, z, h: h * TREE_SIZE, w: wide ? Math.max(.62, Math.min(1, wide / (h * TREE_SIZE * .92))) : 1, deep: THREE.MathUtils.smoothstep(d ?? 0, 2.5, 8) }));   // deep: 森の奥(0 = 道ぎわ, 1 = 奥)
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

  document.body.dataset.akagiTrees = all.length;
  return {
    trees, land,
    update(camera, isNight) {
      if (!clear) { keepAlpha(); clear = true; }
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

// 道わきの斜面の点ごとに、まわりとならした向き(xyz)と、コンクリートの割合(w)、道のりを持たせる。面の形は変えない
function smoothBanks(course) {
  const { route, routeS, scenery } = course, all = [], id = new Map(), N = [], W = [], A = [], K = [], KA = [], links = [], key = (p, i) => Math.round(p.getX(i) * 50) + ',' + Math.round(p.getY(i) * 50) + ',' + Math.round(p.getZ(i) * 50);
  scenery.traverse((o) => { if (o.isMesh && o.userData.level) all.push(o); });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const o of all) {
    if (o.userData.level !== 'fine') continue;
    const p = o.geometry.getAttribute('position'), k = o.geometry.getAttribute('color');
    for (let t = 0; t < p.count; t += 3) {
      a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1).sub(a); c.fromBufferAttribute(p, t + 2).sub(a); b.cross(c); const area = b.length(); if (area < .02) continue; if (b.y < 0) b.negate();
      const wall = k.getY(t) < k.getX(t) * 1.2 ? 1 : 0   /* 崖の色は濃淡があるので、明るさでは決めない */, v = [0, 1, 2].map((q) => { const n = key(p, t + q); let g = id.get(n); if (g === undefined) { id.set(n, g = A.length); N.push(0, 0, 0); W.push(0); A.push(0); K.push(0, 0, 0); KA.push(0); links.push(new Set()); } return g; });
      for (const g of v) { N[g * 3] += b.x; N[g * 3 + 1] += b.y; N[g * 3 + 2] += b.z; W[g] += wall * area; A[g] += area; if (!wall) { K[g * 3] += k.getX(t) * area; K[g * 3 + 1] += k.getY(t) * area; K[g * 3 + 2] += k.getZ(t) * area; KA[g] += area; } for (const h of v) if (h !== g) links[g].add(h); }
    }
  }
  for (let g = 0; g < A.length; g++) { const l = Math.hypot(N[g * 3], N[g * 3 + 1], N[g * 3 + 2]) || 1; N[g * 3] /= l; N[g * 3 + 1] /= l; N[g * 3 + 2] /= l; W[g] /= A[g] || 1; }
  for (let pass = 0; pass < 4; pass++) {   // となりの点とならす(割合は 1 回だけ)
    const M = N.slice(), V = W.slice();
    links.forEach((set, g) => { if (!set.size) return; for (let q = 0; q < 3; q++) { let s = 0; for (const h of set) s += M[h * 3 + q]; N[g * 3 + q] = M[g * 3 + q] * .4 + s / set.size * .6; } if (!pass) { let s = 0; for (const h of set) s += V[h]; W[g] = V[g] * .65 + s / set.size * .35; } });
  }
  // 草・茂み・森の色も、点ごとにならす(面ごとの四角い色分けを残さない)。崖だけの点は、まわりの草の色をもらう
  for (let g = 0; g < KA.length; g++) if (KA[g]) for (let q = 0; q < 3; q++) K[g * 3 + q] /= KA[g];
  for (let pass = 0; pass < 6; pass++) { const M = K.slice(), H = KA.slice(); links.forEach((set, g) => { let m = 0; const s = [0, 0, 0]; for (const h of set) if (H[h]) { m++; for (let q = 0; q < 3; q++) s[q] += M[h * 3 + q]; } if (!m) return; if (!H[g]) { for (let q = 0; q < 3; q++) K[g * 3 + q] = s[q] / m; KA[g] = 1; } else if (pass < 2) for (let q = 0; q < 3; q++) K[g * 3 + q] = M[g * 3 + q] * .5 + s[q] / m * .5; }); }
  // 道のり: いちばん近い道の点から
  const G = 24, cells = new Map(); route.forEach((q, i) => { const k = Math.floor(q.x / G) + ',' + Math.floor(q.z / G); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
  const along = new Map(), dist = (x, z) => { const k = x.toFixed(1) + ',' + z.toFixed(1); if (along.has(k)) return along.get(k); let bd = 1e9, bi = 0; const I = Math.floor(x / G), J = Math.floor(z / G); for (let u = -2; u <= 2; u++) for (let w = -2; w <= 2; w++) for (const i of cells.get((I + u) + ',' + (J + w)) || []) { const d = (route[i].x - x) ** 2 + (route[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } } const n = route[Math.min(route.length - 1, bi + 1)], q = route[Math.max(0, bi - 1)], l = Math.hypot(n.x - q.x, n.z - q.z) || 1, s = routeS[bi] + ((x - route[bi].x) * (n.x - q.x) + (z - route[bi].z) * (n.z - q.z)) / l; along.set(k, s); return s; };
  for (const o of all) {
    const p = o.geometry.getAttribute('position'), m = p.count, bank = new Float32Array(m * 4), extra = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) { const g = id.get(key(p, i)); if (g === undefined) bank[i * 4 + 1] = 1; else { for (let q = 0; q < 3; q++) bank[i * 4 + q] = N[g * 3 + q]; bank[i * 4 + 3] = W[g]; const c = KA[g] ? K.slice(g * 3, g * 3 + 3) : [.11, .17, .055]; o.geometry.getAttribute('color').setXYZ(i, c[0], c[1], c[2]); } extra[i * 3] = 1; extra[i * 3 + 1] = dist(p.getX(i), p.getZ(i)); }
    o.geometry.setAttribute('bank', new THREE.BufferAttribute(bank, 4)); o.geometry.setAttribute('extra', new THREE.BufferAttribute(extra, 3));
  }
}
