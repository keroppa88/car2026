// 湘南: 夏の日差しを、描き終わった画面に当て直す。
// 画面を低めの解像度で「色+奥行き」に描き、奥行きから場所と面の向きを求めて、
// 日なた・日陰(影の地図)、すみの暗がり、路面と壁の汚れ、遠くのかすみを足し、最後にビデオ風の粗さを付ける。
// 材質には手を入れないので、夜は元の絵のまま。URL に hi8=0 で切れる。
import * as T from '../lib/three.module.js';

let LINES = 540;                   // 縦の解像度(重い時は下げる)
const AREA = 320, SHADOW = 2048;   // 止まっている物の影: 1 辺 320 m。太陽は動かないので、一度描いたら 40 m 進むまで使い回す
const NEAR_AREA = 70, NEAR_SHADOW = 1024;   // 車の影: 毎回描く

export function summerFilm({ renderer, scene, camera, sunDir, night, dusk, movers, casters }) {
  if (!renderer.capabilities.isWebGL2) return null;
  const world = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType), samples: Math.min(4, renderer.capabilities.maxSamples), generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  // three r152: 画面と同じ書き方(sRGB)で RGBA8 に描かせる(空の独自シェーダーもそのまま通る)
  world.isXRRenderTarget = true; world.texture.colorSpace = renderer.outputColorSpace; world.texture.internalFormat = 'RGBA8';
  const depthMap = (n) => { const d = new T.DepthTexture(n, n, T.UnsignedIntType); d.minFilter = d.magFilter = T.NearestFilter; return new T.WebGLRenderTarget(n, n, { depthTexture: d, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); };
  const maps = [[AREA, SHADOW], [NEAR_AREA, NEAR_SHADOW]].map(([size, n]) => {
    const cam = new T.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 1, 420); cam.matrixAutoUpdate = true;
    return { size, n, cam, target: depthMap(n), matrix: new T.Matrix4(), relative: new T.Matrix4(), at: new T.Vector3(1e9, 0, 0) };
  });
  const carScene = new T.Scene(); carScene.matrixWorldAutoUpdate = false;
  const U = {
    frame: { value: world.texture }, depthTex: { value: world.depthTexture }, px: { value: new T.Vector2() },
    invProj: { value: camera.projectionMatrixInverse }, camWorld: { value: new T.Matrix3() }, camPos: { value: new T.Vector3() }, focal: { value: 1 },
    sunMap: { value: maps[0].target.depthTexture }, sunMat: { value: maps[0].relative }, carMap: { value: maps[1].target.depthTexture }, carMat: { value: maps[1].relative },
    sun: { value: sunDir.clone().normalize() }, day: { value: 1 }, tick: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      precision highp float; precision highp sampler2D;
      varying vec2 st;
      uniform sampler2D frame, depthTex, sunMap, carMap;
      uniform mat4 invProj, sunMat, carMat; uniform mat3 camWorld;
      uniform vec3 camPos, sun; uniform vec2 px; uniform float day, tick, focal;
      float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // カメラから見た位置(世界の向き、カメラが原点)
      vec3 place(vec2 q){ vec4 v = invProj * vec4(vec3(q, texture2D(depthTex, q).x) * 2. - 1., 1.); return camWorld * (v.xyz / v.w); }
      const vec2 DISC[8] = vec2[8](vec2(-.61,.37), vec2(.24,-.79), vec2(.87,.31), vec2(-.17,.93), vec2(-.92,-.33), vec2(.47,.42), vec2(-.33,-.41), vec2(.12,-.18));
      // 1 = 日なた。soft: 影の境目の深さ(m)。葉は厚みがあるのでゆるく
      float lit(sampler2D map, mat4 m, vec3 p, float bias, float soft, float spread, mat2 turn, int taps){
        vec3 q = (m * vec4(p, 1.)).xyz; vec2 e = abs(q.xy - .5);
        if (max(e.x, e.y) > .497 || q.z > 1.) return 1.;
        float s = 0.;
        for (int i = 0; i < taps; i++) { float d = texture2D(map, q.xy + turn * DISC[i] * spread).x; s += 1. - smoothstep(0., soft, (q.z - d) * 419. - bias); }
        return mix(s / float(taps), 1., smoothstep(.44, .497, max(e.x, e.y)));
      }
      void main(){
        vec3 raw = texture2D(frame, st).rgb;
        vec2 dx = vec2(px.x, 0.), dy = vec2(0., px.y);
        // 色だけ横ににじむ(ビデオ)。明るさは残し、輪郭を少し立てる
        vec3 l = texture2D(frame, st - dx * 1.4).rgb, r = texture2D(frame, st + dx * 1.4).rgb;
        vec3 soft = raw * .5 + (l + r) * .25;
        raw = clamp(vec3(luma(raw)) + soft - vec3(luma(soft)), 0., 1.);
        float depth = texture2D(depthTex, st).x;
        vec3 col = raw;
        if (depth < 1. && day > 0.) {
          vec3 p = place(st); float dist = length(p);
          // 面の向き: 段差をまたがない側のとなりを使う
          vec3 a = place(st + dx) - p, b = p - place(st - dx), c = place(st + dy) - p, d = p - place(st - dy);
          vec3 X = dot(a, a) < dot(b, b) ? a : b, Y = dot(c, c) < dot(d, d) ? c : d;
          vec3 N = normalize(cross(X, Y)); if (dot(N, p) > 0.) N = -N;
          vec3 W = p + camPos;
          vec3 base = pow(raw, vec3(2.2));
          float hi = max(raw.r, max(raw.g, raw.b)), lo = min(raw.r, min(raw.g, raw.b)), sat = (hi - lo) / max(hi, .02);
          float green = smoothstep(.02, .10, raw.g - max(raw.r * .96, raw.b)) , up = smoothstep(.80, .97, N.y), wall = 1. - smoothstep(.15, .5, abs(N.y));
          float water = smoothstep(.02, .07, raw.b - raw.r) * smoothstep(-.02, .03, raw.g - raw.r) * up;
          float leaf = green * (1. - up);
          // ---- 汚れとむら ----
          float near1 = 1. - smoothstep(10., 38., dist), near2 = 1. - smoothstep(4., 14., dist);
          float big = noise(W.xz * .11) - .5, mid = noise(W.xz * .85) - .5, fine = near1 > 0. ? noise(W.xz * 6.5) - .5 : 0., dot1 = near2 > 0. ? noise(W.xz * 27.) - .5 : 0.;
          float road = up * (1. - green) * (1. - water) * (1. - smoothstep(.12, .3, sat));
          float turf = up * green;
          base *= 1. + road * (big * .30 + mid * .22 + fine * .22 * near1 + dot1 * .5 * near2);
          base *= 1. + turf * (big * .5 + mid * .7 + fine * .9 * near1 + dot1 * .8 * near2);
          base.r = mix(base.r, max(base.r, base.g * .58), .85 * green);   // 絵の具の緑 → 黄みのある草木の緑
          base = mix(base, mix(vec3(luma(base)), base, .84) * vec3(.56, .53, .46), turf);   // 蛍光っぽい芝を、日焼けした草の色に
          base = mix(base, mix(vec3(luma(base)), base, .74) * vec3(.50, .49, .52), leaf * smoothstep(.08, .24, luma(base)));   // 明るすぎる葉も落ち着かせる
          base *= mix(1., 1.75, road * (1. - smoothstep(.05, .2, luma(base))));   // 日なたの舗装は白っぽい
          vec3 side = normalize(vec3(N.z, 0., -N.x) + 1e-5); float u = dot(W, side);
          float streak = noise(vec2(u * 1.1, W.y * .10)) - .5, stain = noise(vec2(u, W.y) * .35) - .5;
          base *= 1. + wall * (1. - leaf) * (streak * .26 + stain * .22 + (noise(vec2(u, W.y) * 5.) - .5) * .12 * near1);
          base *= mix(1., mix(.72, 1., smoothstep(0., 1.3, W.y)), wall * (1. - leaf));   // 壁の根元の汚れ
          // ---- すみの暗がり ----
          float turnA = hash(gl_FragCoord.xy) * 6.283; mat2 turn = mat2(cos(turnA), sin(turnA), -sin(turnA), cos(turnA));
          float reach = clamp(focal * 1.1 / dist, 2., 46.), shut = 0.;
          if (dist < 160.) for (int i = 0; i < 5; i++) { vec3 v = place(st + turn * DISC[i] * reach * px) - p; float m = length(v); shut += max(0., dot(N, v) / (m + .02) - .2 - .03 / (m + .05)) / (1. + m * m * .8); }
          float ao = 1. - clamp(shut / 5. * 2.4, 0., .78);
          // ---- 日なたと日陰 ----
          float face = max(dot(N, sun), 0.);
          vec3 q = p + N * (.05 + dist * .0012);
          float s = lit(sunMap, sunMat, q, mix(.12, .5, leaf), mix(.25, 3.4, leaf), mix(1.1, 2.2, leaf) / ${SHADOW}., turn, dist < 60. ? 6 : 3);
          if (dist < 75. && s > 0.) s = min(s, lit(carMap, carMat, q, .10, .18, 1.0 / ${NEAR_SHADOW}., turn, 4));
          float beam = mix(face, .40 + .38 * dot(normalize(N + vec3(0., .6, 0.)), sun), leaf) * s;
          vec3 sunlight = vec3(1.06, .95, .79) * 2.55 * beam;
          vec3 skylight = vec3(.44, .55, .74) * mix(.55, 1., N.y * .5 + .5) * .92 * ao;
          vec3 bounce = vec3(.95, .82, .62) * .34 * (1. - up * .8) * ao;
          vec3 light = sunlight * mix(1., ao, .35) + skylight + bounce;
          light = mix(light, vec3(1.55), water * .75);
          vec3 x = base * light * mix(1., 1.18, leaf);
          // ---- 夏の空気 ----
          float haze = 1. - exp(-dist / 2100.);
          x = mix(x, vec3(.60, .72, .82), haze * .82);
          x = 1. - exp(-x * 1.28);   // 明るい所はなだらかに白く飛ぶ
          col = mix(raw, pow(x, vec3(1. / 2.2)), day);
        }
        // ---- 夏空 ---- 下ほど白くかすみ、低い所に入道雲、上に薄い雲
        if (depth >= 1. && day > 0.) {
          vec4 v = invProj * vec4(st * 2. - 1., 1., 1.); vec3 e = normalize(camWorld * (v.xyz / v.w));
          float h = max(e.y, 0.);
          vec3 sky = mix(raw, vec3(.80, .88, .94), .72 * exp(-h * 7.5));
          sky = mix(sky, sky * vec3(.90, .95, 1.), smoothstep(.2, .8, h));
          vec2 c = vec2(atan(e.x, e.z) * 6., h * 15.);
          float f = noise(c * .8) * .60 + noise(c * 2.1 + 7.) * .22 + noise(c * 4.6 + 3.) * .11 + noise(c * 10. + 11.) * .07;
          float puff = smoothstep(.54, .66, f + .10 * noise(vec2(c.x * .35, 4.)) - .012 - abs(h - .10) * 1.25) * smoothstep(.0, .03, h);
          float under = noise(c * 2.1 + vec2(7., 7.35)) * .26 + noise(c * 4.3 + vec2(3., 3.6)) * .14;   // 少し上を見て、雲の下側を暗く
          sky = mix(sky, mix(vec3(.74, .80, .87), vec3(.985, .98, .96), smoothstep(.10, .30, under + .02)), puff * .88);
          vec2 q = e.xz / (h + .12) * vec2(1.1, .5); float veil = noise(q * 1.7) * .6 + noise(q * 4.1) * .28 + noise(q * 9.) * .12;
          sky = mix(sky, vec3(.93, .95, .97), smoothstep(.52, .86, veil) * .34 * smoothstep(.10, .3, h));
          col = mix(raw, sky, day);
        }
        // 明るい空が、まわりへにじむ
        vec3 glow = textureLod(frame, st, 4.6).rgb * .6 + textureLod(frame, st, 6.).rgb * .4;
        col += day * .13 * max(glow - .52, 0.) * (1. - col);
        // ---- ビデオ ----
        float y = luma(col);
        col = vec3(y) + (col - vec3(y)) * mix(1., .93, day);
        col = mix(col, col * col * (3. - 2. * col), .22 * day);
        col = col * (1. - .03 * day) + vec3(.022, .020, .026) * day;
        float g = hash(gl_FragCoord.xy + tick * 17.3) - .5;
        col += g * .035 * mix(.5, 1., day) * (1. - .5 * y);
        col *= 1. - .16 * dot(st - .5, st - .5) * 1.6 * day;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const pass = new T.Scene(), lens = new T.Camera(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false; pass.add(quad); pass.matrixWorldAutoUpdate = false;
  // 低い解像度のまま仕上げ、最後に画面へ引き伸ばす(ざらつきもビデオの画素の大きさになる)
  const film = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  const copy = new T.Scene(), sheet = new T.Mesh(quad.geometry, new T.ShaderMaterial({ uniforms: { film: { value: film.texture } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 st; uniform sampler2D film; void main(){ gl_FragColor = vec4(texture2D(film, st).rgb, 1.); }' }));
  sheet.frustumCulled = false; copy.add(sheet);

  const right = new T.Vector3(), upward = new T.Vector3(), focus = new T.Vector3(), ahead = new T.Vector3(), shift = new T.Matrix4();
  const BIAS = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  function aim(m, point) {   // 影の画素の目にそろえて動かす(ちらつかないように)
    const c = m.cam, step = m.size / m.n; c.position.copy(point).addScaledVector(U.sun.value, 210); c.lookAt(point); c.updateMatrixWorld();
    right.setFromMatrixColumn(c.matrixWorld, 0); upward.setFromMatrixColumn(c.matrixWorld, 1);
    const a = point.dot(right), b = point.dot(upward);
    c.position.addScaledVector(right, Math.round(a / step) * step - a).addScaledVector(upward, Math.round(b / step) * step - b); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    m.matrix.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }
  // 自動で軽くする: 1 コマが遅い状態が続いたら縦の解像度を 1 段下げる。効かなければ戻して、それ以上は下げない
  let last = 0, sum = 0, count = 0, before = 0, settled = false;
  function pace() {
    const now = performance.now(), dt = now - last; last = now;
    if (settled || dt > 250 || document.hidden) return;
    sum += dt; if (++count < 120) return;
    const mean = sum / count; sum = count = 0;
    if (before) { if (mean > before * .94) { LINES = Math.min(540, LINES + 80); settled = true; } before = 0; return; }
    if (mean > 24 && LINES > 380) { before = mean; LINES -= 80; }
  }
  return function render() {
    pace();
    const canvas = renderer.domElement; if (!canvas.width || !canvas.height) return;
    const k = Math.min(1, LINES / canvas.height), w = Math.max(1, Math.round(canvas.width * k)), h = Math.max(1, Math.round(canvas.height * k));
    if (world.width !== w || world.height !== h) { world.setSize(w, h); film.setSize(w, h); U.px.value.set(1 / w, 1 / h); }
    U.day.value = night() ? 0 : 1 - Math.min(1, dusk?.() || 0);
    U.tick.value = Math.floor(performance.now() * .03) % 97;
    renderer.setRenderTarget(world); renderer.render(scene, camera);
    if (U.day.value > 0) {
      const auto = scene.matrixWorldAutoUpdate, background = scene.background, fog = scene.fog; scene.matrixWorldAutoUpdate = false; scene.background = null; scene.fog = null;
      const cars = movers();
      camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize();
      focus.copy(camera.position).addScaledVector(ahead, 70); focus.y = 0;
      try {
        if (maps[0].at.distanceTo(focus) > 40) {
          maps[0].at.copy(focus); aim(maps[0], focus);
          // 影を落とす物(木・建物・柵など)の、近くの区画だけ描く。地面は描かない
          const list = casters(focus, AREA * .75), seen = list.map((o) => o.visible); for (const o of list) { o.visible = true; carScene.children.push(o); }
          try { renderer.setRenderTarget(maps[0].target); renderer.render(carScene, maps[0].cam); }
          finally { list.forEach((o, i) => { o.visible = seen[i]; }); carScene.children.length = 0; }
        }
        focus.copy(camera.position).addScaledVector(ahead, NEAR_AREA * .36); focus.y = 0; aim(maps[1], focus);
        for (const o of cars) if (o.visible && (o.position.x - focus.x) ** 2 + (o.position.z - focus.z) ** 2 < NEAR_AREA ** 2) carScene.children.push(o);
        renderer.setRenderTarget(maps[1].target); renderer.render(carScene, maps[1].cam);
      } finally { carScene.children.length = 0; scene.matrixWorldAutoUpdate = auto; scene.background = background; scene.fog = fog; }
      shift.makeTranslation(camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14]);
      for (const m of maps) m.relative.copy(m.matrix).multiply(shift);
    }
    U.camWorld.value.setFromMatrix4(camera.matrixWorld); U.camPos.value.setFromMatrixPosition(camera.matrixWorld); U.focal.value = camera.projectionMatrix.elements[5] * h / 2;
    renderer.setRenderTarget(film); renderer.render(pass, lens);
    renderer.setRenderTarget(null); renderer.render(copy, lens);
  };
}
