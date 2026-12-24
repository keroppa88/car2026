// 湘南: 夏の日差しを、描き終わった画面に当て直す。
// 画面を低めの解像度で「色+奥行き」に描き、奥行きから場所と面の向きを求めて、
// 日なた・日陰(影の地図)、すみの暗がり、路面と壁の汚れ、遠くのかすみを足し、最後にビデオ風の粗さを付ける。
// look: 'summer'(湘南)/ 'north'(稚内: 寒い季節の弱い日差し。湘南より細かく、遠くの山と海は元の色を残す)
// 材質には手を入れないので、夜は元の絵のまま。URL に hi8=0 で切れる。
import * as T from '../lib/three.module.js';

let LINES = 540;                   // 縦の解像度(重い時は下げる)
const AREA = 320, SHADOW = 2048;   // 止まっている物の影: 1 辺 320 m。太陽は動かないので、一度描いたら 40 m 進むまで使い回す
const NEAR_AREA = 70, NEAR_SHADOW = 1024;   // 車の影: 毎回描く

export function summerFilm({ renderer, scene, camera, sunDir, night, dusk, movers, casters, body, lights, sky, look = 'summer', overlays = () => [], groundAt = () => 0 }) {
  const north = look === 'north';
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
  const N = 256, bytes = new Uint8Array(N * N); let state = 20261224;
  for (let i = 0; i < bytes.length; i++) { state = Math.imul(state ^ state >>> 15, 1 | state); state = state + 0x6D2B79F5 | 0; bytes[i] = (state ^ state >>> 14) >>> 24; }
  const grainMap = new T.DataTexture(bytes, N, N, T.RedFormat); grainMap.wrapS = grainMap.wrapT = T.RepeatWrapping; grainMap.minFilter = grainMap.magFilter = T.LinearFilter; grainMap.needsUpdate = true;
  const U = {
    grainMap: { value: grainMap },
    frame: { value: world.texture }, depthTex: { value: world.depthTexture }, px: { value: new T.Vector2() },
    ray0: { value: new T.Vector3() }, rayX: { value: new T.Vector3() }, rayY: { value: new T.Vector3() }, zed: { value: new T.Vector2() }, clouds: { value: null }, tintSky: { value: new T.Vector3(1, 1, 1) }, tintSun: { value: new T.Vector3(1, 1, 1) }, air: { value: new T.Vector3() }, horizon: { value: new T.Vector3() }, gain: { value: 1 }, rough: { value: 0 }, camPos: { value: new T.Vector3() }, focal: { value: 1 },
    sunMap: { value: maps[0].target.depthTexture }, sunMat: { value: maps[0].relative }, carMap: { value: maps[1].target.depthTexture }, carMat: { value: maps[1].relative },
    sun: { value: sunDir.clone().normalize() }, day: { value: 1 }, tick: { value: 0 }, drift: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      precision highp float; precision highp sampler2D;
      varying vec2 st;
      uniform sampler2D frame, depthTex, sunMap, carMap, grainMap, clouds;
      uniform mat4 sunMat, carMat; uniform vec3 ray0, rayX, rayY; uniform vec2 zed; uniform vec3 tintSky, tintSun, air, horizon; uniform float gain, rough;   // 空の色から決まる色(JS 側で計算)
      uniform vec3 camPos, sun; uniform vec2 px; uniform float day, tick, focal, drift;
      float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p){ return textureLod(grainMap, (p + .5) / 256., 0.).r; }
      // カメラから見た位置(世界の向き、カメラが原点)
      vec3 place(vec2 q){ return (ray0 + rayX * q.x + rayY * q.y) / (zed.x - zed.y * texture2D(depthTex, q).x); }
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
        vec3 l = texture2D(frame, st - dx * ${north ? '1.' : '1.4'}).rgb, r = texture2D(frame, st + dx * ${north ? '1.' : '1.4'}).rgb;
        vec3 soft = raw * .5 + (l + r) * .25;
        float bright = luma(raw);
        ${north ? 'float crisp = bright;' : ''}
        if (rough > .5) {   // MSAA なしの時: 明るさの段差が大きい所だけ、まわりとならす
          vec3 t = texture2D(frame, st + dy).rgb, b = texture2D(frame, st - dy).rgb; float a1 = luma(l), a2 = luma(r), a3 = luma(t), a4 = luma(b);
          bright = mix(bright, (a1 + a2 + a3 + a4) * .25, .55 * smoothstep(.06, .24, max(max(a1, a2), max(a3, a4)) - min(min(a1, a2), min(a3, a4))));
        }
        ${north ? 'bright += clamp((crisp - (luma(l) + luma(r)) * .5) * .30, -.05, .05);   // 細かい所を少し立てる' : ''}
        raw = clamp(vec3(bright) + soft - vec3(luma(soft)), 0., 1.);
        float depth = texture2D(depthTex, st).x;
        vec3 col = raw;
        if (depth < 1. && day > 0.) {
          vec3 p = place(st); float dist = length(p);
          // 面の向き: 段差をまたがない側のとなりを使う
          vec3 a = place(st + dx) - p, b = p - place(st - dx), c = place(st + dy) - p, d = p - place(st - dy);
          vec3 X = dot(a, a) < dot(b, b) ? a : b, Y = dot(c, c) < dot(d, d) ? c : d;
          vec3 N = normalize(cross(X, Y)); if (dot(N, p) > 0.) N = -N;
          vec3 W = p + camPos;
          vec3 base = pow(raw, vec3(2.2)) * gain;
          float hi = max(raw.r, max(raw.g, raw.b)), lo = min(raw.r, min(raw.g, raw.b)), sat = (hi - lo) / max(hi, .02);
          float green = smoothstep(.02, .10, raw.g - max(raw.r * .96, raw.b)), up = smoothstep(.80, .97, N.y), wall = 1. - smoothstep(.15, .5, abs(N.y));
          float water = smoothstep(.02, .07, raw.b - raw.r) * smoothstep(-.02, .03, raw.g - raw.r) * up;
          float leaf = green * (1. - up);
          // ---- 汚れとむら ----
          float near1 = 1. - smoothstep(10., 38., dist), near2 = 1. - smoothstep(4., 14., dist);
          float big = 0., mid = 0., fine = 0., dot1 = 0.;
          if (up > 0.) { big = noise(W.xz * .11) - .5; mid = noise(W.xz * .85) - .5; if (near1 > 0.) fine = noise(W.xz * 6.5) - .5; if (near2 > 0.) dot1 = noise(W.xz * 27.) - .5; }
          float road = up * (1. - green) * (1. - water) * (1. - smoothstep(.12, .3, sat));
          float turf = up * green;
          base *= 1. + road * (big * .30 + mid * .22 + fine * .22 * near1 + dot1 * .5 * near2);
          base *= 1. + turf * (big * .5 + mid * .7 + fine * .9 * near1 + dot1 * .8 * near2);
          ${north ? `
          // 冬枯れ: 明るい緑の草地は枯れ草の色に、木の葉はくすんだ緑に。暗い森はそのまま
          float pale = smoothstep(.035, .16, luma(base));
          base = mix(base, mix(vec3(luma(base)), base, .46) * vec3(1.02, .84, .60), turf * pale);
          base = mix(base, mix(vec3(luma(base)), base, .60) * vec3(.62, .56, .50), leaf * pale);
          base *= mix(1., 1.22, road * (1. - smoothstep(.05, .2, luma(base))));   // 冷えて乾いた舗装` : `
          base.r = mix(base.r, max(base.r, base.g * .58), .85 * green);   // 絵の具の緑 → 黄みのある草木の緑
          base = mix(base, mix(vec3(luma(base)), base, .84) * vec3(.56, .53, .46), turf);   // 蛍光っぽい芝を、日焼けした草の色に
          base = mix(base, mix(vec3(luma(base)), base, .74) * vec3(.50, .49, .52), leaf * smoothstep(.08, .24, luma(base)));   // 明るすぎる葉も落ち着かせる
          base *= mix(1., 1.75, road * (1. - smoothstep(.05, .2, luma(base))));   // 日なたの舗装は白っぽい`}
          if (wall * (1. - leaf) > .01) {
          vec3 side = normalize(vec3(N.z, 0., -N.x) + 1e-5); float u = dot(W, side);
          float streak = noise(vec2(u * 1.1, W.y * .10)) - .5, stain = noise(vec2(u, W.y) * .35) - .5;
          base *= 1. + wall * (1. - leaf) * (streak * .26 + stain * .22 + (noise(vec2(u, W.y) * 5.) - .5) * .12 * near1);
          ${north ? '' : 'base *= mix(1., mix(.72, 1., smoothstep(0., 1.3, W.y)), wall * (1. - leaf));   // 壁の根元の汚れ'}
          }
          // ---- すみの暗がり ----
          float turnA = hash(gl_FragCoord.xy) * 6.283; mat2 turn = mat2(cos(turnA), sin(turnA), -sin(turnA), cos(turnA));
          float reach = clamp(focal * 1.1 / dist, 2., 46.), shut = 0.;
          if (dist < 90. && leaf < .5) for (int i = 0; i < 4; i++) { vec3 v = place(st + turn * DISC[i] * reach * px) - p; float m = length(v); shut += max(0., dot(N, v) / (m + .02) - .2 - .03 / (m + .05)) / (1. + m * m * .8); }
          float ao = 1. - clamp(shut / 4. * 2.4, 0., .78);
          // ---- 日なたと日陰 ----
          float face = max(dot(N, sun), 0.);
          vec3 q = p + N * (.05 + dist * .0012);
          float s = face <= 0. && leaf < .01 ? 0. : lit(sunMap, sunMat, q, mix(.12, .5, leaf), mix(.25, 3.4, leaf), mix(${north ? '1.9, 3.0' : '1.1, 2.2'}, leaf) / ${SHADOW}., turn, dist < 45. ? 5 : 2);
          if (dist < 45. && s > 0.) s = min(s, lit(carMap, carMat, q, .10, .18, 1.0 / ${NEAR_SHADOW}., turn, 4));
          float beam = mix(face, .40 + .38 * dot(normalize(N + vec3(0., .6, 0.)), sun), leaf) * s;
          ${north ? `
          vec3 sunlight = vec3(1.05, .96, .84) * tintSun * 1.45 * beam;
          vec3 skylight = vec3(.64, .71, .80) * tintSky * mix(.62, 1., N.y * .5 + .5) * .98 * ao;
          vec3 bounce = vec3(.80, .78, .74) * tintSun * .16 * (1. - up * .8) * ao;` : `
          vec3 sunlight = vec3(1.06, .95, .79) * tintSun * 2.55 * beam;
          vec3 skylight = vec3(.44, .55, .74) * tintSky * mix(.55, 1., N.y * .5 + .5) * .92 * ao;
          vec3 bounce = vec3(.95, .82, .62) * tintSun * .34 * (1. - up * .8) * ao;`}
          vec3 light = sunlight * mix(1., ao, .35) + skylight + bounce;
          ${north ? '' : 'light = mix(light, vec3(1.55) * tintSky, water * .75);'}
          vec3 x = base * light * mix(1., 1.18, leaf);
          ${north ? '' : 'x = mix(x, air * .72, water * .30);   // 海は空の色を映す'}
          // ---- 夏の空気 ----
          float haze = 1. - exp(-dist / ${north ? '5200.' : '2100.'});
          x = mix(x, air, haze * ${north ? '.55' : '.82'});
          x = 1. - exp(-x * 1.28);   // 明るい所はなだらかに白く飛ぶ
          ${north ? `
          // 遠くの山と海は、元の絵の色のまま(空の色あいと、枯れ草の色だけ)
          float keep = max(max(smoothstep(450., 1300., dist), smoothstep(150., 420., dist) * smoothstep(.04, .09, raw.g - raw.r)), water);
          vec3 plain = pow(raw, vec3(2.2)) * mix(vec3(1.), tintSky, .85); float grass = green * smoothstep(.05, .20, luma(plain));
          plain = mix(plain, mix(vec3(luma(plain)), plain, .46) * vec3(1.02, .84, .60), grass);
          x = mix(x, plain, keep);` : ''}
          col = mix(raw, pow(x, vec3(1. / 2.2)), day);
        }
        // ---- 夏空 ---- 下ほど白くかすみ、低い所に入道雲、上に薄い雲
        if (depth >= 1. && day > 0.) {
          vec3 e = normalize(ray0 + rayX * st.x + rayY * st.y);
          float h = max(e.y, 0.);
          vec3 sky = mix(raw, horizon, ${north ? '.80 * exp(-h * 4.2)' : '.72 * exp(-h * 7.5)'});
          sky = mix(sky, sky * vec3(.90, .95, 1.), smoothstep(.2, .8, h));
          vec2 turnTo = vec2(atan(e.x, e.z) / 6.2831853 + .5, sqrt(h));   // 雲は流れる。低い雲はゆっくり、うすい雲は少し速く
          vec3 k = vec3(textureLod(clouds, turnTo + vec2(drift * .0020, 0.), 0.).rg, textureLod(clouds, turnTo + vec2(drift * .0042, 0.), 0.).b);   // x: 入道雲, y: 明るさ, z: 薄い雲
          sky = mix(sky, mix(vec3(${north ? '.66, .71, .77' : '.74, .80, .87'}) * sqrt(tintSky), min(vec3(1.), vec3(${north ? '.90, .915, .93' : '.985, .98, .96'}) * sqrt(tintSun)), k.y), k.x * .88);
          sky = mix(sky, min(vec3(1.), vec3(.93, .95, .97) * sqrt(tintSun)), k.z);
          col = mix(raw, sky, day);
        }
        if (depth < 1.) col *= mix(mix(vec3(1.), tintSky / max(.2, luma(tintSky)), .30), vec3(1.), day);   // 夜も、空の色あいを少しだけ
        // 明るい空が、まわりへにじむ
        vec3 glow = textureLod(frame, st, 4.6).rgb * .6 + textureLod(frame, st, 6.).rgb * .4;
        col += day * ${north ? '.07' : '.13'} * max(glow - .52, 0.) * (1. - col);
        // ---- ビデオ ----
        float y = luma(col);
        col = vec3(y) + (col - vec3(y)) * mix(1., .93, day);
        col = mix(col, col * col * (3. - 2. * col), ${north ? '.12' : '.22'} * day);
        col = col * (1. - .03 * day) + vec3(.022, .020, .026) * day;
        float g = hash(gl_FragCoord.xy + tick * 17.3) - .5;
        col += g * ${north ? '.024' : '.035'} * mix(.5, 1., day) * (1. - .5 * y);
        col *= 1. - .16 * dot(st - .5, st - .5) * 1.6 * day;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  // 雲: 空ぜんたいを 1 枚の絵に、最初に一度だけ描く(横: 方角、縦: 高さ)
  const cloudMap = new T.WebGLRenderTarget(2048, 512, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping });
  const cloudMaterial = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 st;
      float hash(vec2 p, float w){ p.x = mod(p.x, w); vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i, w), hash(i + vec2(1, 0), w), f.x), mix(hash(i + vec2(0, 1), w), hash(i + vec2(1, 1), w), f.x), f.y); }
      void main(){
        float h = st.y * st.y, u = st.x; vec2 c = vec2(u * 38., h * 15.);   // 横は 1 周でつながるように、模様の数を整数に
        float a = noise(c * vec2(1., .8), 38.), b1 = noise(c * vec2(2., 2.1) + vec2(0., 7.), 76.), b2 = noise(c * vec2(5., 4.6) + vec2(0., 3.), 190.), b3 = noise(c * vec2(10., 10.) + vec2(0., 11.), 380.);
        float f = a * .60 + b1 * .22 + b2 * .11 + b3 * .07;
        float puff = smoothstep(.54, .66, f + .09 * noise(vec2(u * 13., 4.), 13.) - .01 - abs(h - .10) * 1.25) * smoothstep(0., .03, h);
        float under = noise(c * vec2(2., 2.1) + vec2(0., 7.35), 76.) * .26 + noise(c * vec2(5., 4.6) + vec2(0., 3.6), 190.) * .14;
        float t = u * 6.2831853 - 3.14159265; vec2 q = vec2(sin(t), cos(t)) * sqrt(max(0., 1. - h * h)) / (h + .12) * vec2(1.1, .5) + 40.;
        float veil = noise(q * 1.7, 1e5) * .6 + noise(q * 4.1, 1e5) * .28 + noise(q * 9., 1e5) * .12;
        ${north ? `
        // 冬の北の空: 低く横に長い灰色の雲の層と、うすい雲
        vec2 w = vec2(u * 22., h * 26.); float s = noise(w, 22.) * .55 + noise(w * vec2(3., 2.4) + vec2(0., 5.), 66.) * .28 + noise(w * vec2(8., 5.) + vec2(0., 9.), 176.) * .17;
        puff = smoothstep(.40, .64, s + .16 * (1. - smoothstep(.05, .5, h)) - .10 * smoothstep(.45, .9, h)) * smoothstep(-.02, .05, h) * .92;
        under = noise(w + vec2(0., .5), 22.) * .22 + noise(w * vec2(3., 2.4) + vec2(0., 5.8), 66.) * .16;` : ''}
        gl_FragColor = vec4(puff, smoothstep(.10, .30, under + .02), smoothstep(.52, .86, veil) * .34 * smoothstep(.10, .3, h), 1.);
      }` });
  const pass = new T.Scene(), lens = new T.Camera(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false; pass.add(quad); pass.matrixWorldAutoUpdate = false;
  quad.material = cloudMaterial; renderer.setRenderTarget(cloudMap); renderer.render(pass, lens); renderer.setRenderTarget(null); quad.material = material; cloudMaterial.dispose(); U.clouds.value = cloudMap.texture;
  // 低い解像度のまま仕上げ、最後に画面へ引き伸ばす(ざらつきもビデオの画素の大きさになる)
  const film = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  const copy = new T.Scene(), sheet = new T.Mesh(quad.geometry, new T.ShaderMaterial({ uniforms: { film: { value: film.texture }, far: { value: world.depthTexture } }, depthFunc: T.AlwaysDepth, toneMapped: false,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 st; uniform sampler2D film; uniform highp sampler2D far; void main(){ gl_FragColor = vec4(texture2D(film, st).rgb, 1.); gl_FragDepth = texture2D(far, st).x; }' }));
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
  // 画質の段階 [縦の本数, 輪郭のなめらかさ(MSAA)]。Chromebook は 2 段目から。
  // 1 コマが 20 ms より遅い状態が続いたら 1 段下げる。下げても速くならなければ(原因が別なら)戻して、それ以上は下げない
  const LEVELS = north ? [[800, 4], [720, 0], [630, 0], [560, 0]] : [[540, 4], [540, 0], [450, 0], [380, 0]];
  let level = /CrOS/.test(navigator.userAgent) ? 1 : 0, last = 0, sum = 0, count = 0, before = 0, settled = false;
  function use(n) {
    level = n; LINES = LEVELS[n][0]; U.rough.value = LEVELS[n][1] ? 0 : 1; const m = Math.min(LEVELS[n][1], renderer.capabilities.maxSamples);
    if (world.samples !== m) { world.samples = m; world.dispose(); } document.body.dataset.summerLevel = String(n);
  }
  use(level);
  function pace() {
    const now = performance.now(), dt = now - last; last = now;
    if (settled || dt > 250 || document.hidden) return;
    sum += dt; if (++count < 90) return;
    const mean = sum / count; sum = count = 0;
    if (before) { if (mean > before * .96) { use(level - 1); settled = true; } before = 0; return; }
    if (mean > 20 && level < LEVELS.length - 1) { before = mean; use(level + 1); }
  }
  // 空の色 → 日差し・日陰・かすみの色。曲で空が変わると、地面や建物も一緒に変わる(1 コマに 1 回の計算なので重くならない)
  const TOP = [.27, .595, .863], HOR = [.82, .905, .965], lum = (c) => c[0] * .299 + c[1] * .587 + c[2] * .114, mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  function hue(c, base, k) { const a = Math.max(.02, lum(c)), b = lum(base); return c.map((v, i) => 1 + ((v / a) / (base[i] / b) - 1) * k); }
  function colours() {
    const s = sky(), dark = night(), lift = dark ? 1 / .1 : 1, top = s.top.toArray().map((v) => v * lift), hor = s.horizon.toArray().map((v) => v * lift);
    const all = mid(top, hor, .45), bright = Math.min(1.15, Math.max(.10, lum(all) / lum(mid(TOP, HOR, .45)))), power = Math.pow(bright, 1.5);
    const a = hue(all, mid(TOP, HOR, .45), .85), b = hue(hor, HOR, .72), even = (c) => { const l = lum(c); return c.map((v) => Math.max(.05, v / l)); };
    U.tintSky.value.fromArray(even(a)).multiplyScalar(dark ? 1 : power); U.tintSun.value.fromArray(even(b)).multiplyScalar(dark ? 1 : power);
    U.air.value.fromArray(hor.map((v) => Math.pow(Math.max(0, v), 2.2) * .91)); U.horizon.value.fromArray(hor.map((v) => v * .975));
    const d = dark ? 1 : Math.min(1, dusk?.() || 0), t = Math.min(1, Math.max(0, (d - .8) / .2));
    U.day.value = dark ? 0 : 1 - t * t * (3 - 2 * t);
    // 夕暮れはゲーム側の明かりも弱くなる。二重に暗くならないよう、その分を戻す
    const [hemi, sun] = lights; U.gain.value = Math.min(4.5, Math.max(1, 1.60 / (hemi.intensity + sun.intensity * .9)));
  }
  const PLAIN = [new T.Color(0xffffff), new T.Color(0x6f7168), new T.Color(0xffffff)];
  let flowAt = performance.now(); const flowFrom = new T.Vector3();
  function render() {
    pace();
    const canvas = renderer.domElement; if (!canvas.width || !canvas.height) return;
    const k = Math.min(1, LINES / canvas.height), w = Math.max(1, Math.round(canvas.width * k)), h = Math.max(1, Math.round(canvas.height * k));
    if (world.width !== w || world.height !== h) { world.setSize(w, h); film.setSize(w, h); U.px.value.set(1 / w, 1 / h); }
    colours();
    { // 雲の流れ: 時間と、走った分(1 秒に 25 m で 2 倍)
      const now = performance.now(), dt = Math.min(1, (now - flowAt) / 1000), step = Math.min(8, camera.position.distanceTo(flowFrom)); flowAt = now; flowFrom.copy(camera.position);
      U.drift.value = (U.drift.value + dt + step * .04) % 1e6;
    }
    U.tick.value = Math.floor(performance.now() * .03) % 97;
    // 車体は低い解像度の絵からは外す
    const car = body(), dark = U.day.value <= 0, hidden = [];
    car?.traverse((o) => { if (o.visible && (o.isMesh || o.isLine || o.isSprite || o.isPoints)) { hidden.push(o); o.visible = false; } });
    // 電線・雪など細い物は、低い解像度の絵に入れず、最後に画面へ直接描く
    const extra = overlays().filter((o) => o?.visible); for (const o of extra) o.visible = false;
    // 稚内は、曲の空の色をゲーム側の明かりにも付けている。色は後で付け直すので、ここでは白い光で描く
    const [H, S] = lights, tone = north && !dark ? [H.color, H.groundColor, S.color].map((c, i) => { const was = c.clone(); c.lerp(PLAIN[i], U.day.value); return [c, was]; }) : [];
    try { renderer.setRenderTarget(world); renderer.render(scene, camera); } finally { for (const o of hidden) o.visible = true; for (const o of extra) o.visible = true; for (const [c, was] of tone) c.copy(was); }
    if (U.day.value > 0) {
      const auto = scene.matrixWorldAutoUpdate, background = scene.background, fog = scene.fog; scene.matrixWorldAutoUpdate = false; scene.background = null; scene.fog = null;
      const cars = movers();
      camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize();
      focus.copy(camera.position).addScaledVector(ahead, 70); focus.y = groundAt(focus.x, focus.z);
      try {
        if (maps[0].at.distanceTo(focus) > 40) {
          maps[0].at.copy(focus); aim(maps[0], focus);
          // 影を落とす物(木・建物・柵など)の、近くの区画だけ描く。地面は描かない
          const list = casters(focus, AREA * .75), seen = list.map((o) => o.visible); for (const o of list) { o.visible = true; carScene.children.push(o); }
          try { renderer.setRenderTarget(maps[0].target); renderer.render(carScene, maps[0].cam); }
          finally { list.forEach((o, i) => { o.visible = seen[i]; }); carScene.children.length = 0; }
        }
        focus.copy(camera.position).addScaledVector(ahead, NEAR_AREA * .36); focus.y = groundAt(focus.x, focus.z); aim(maps[1], focus);
        for (const o of cars) if (o.visible && (o.isInstancedMesh || (o.position.x - focus.x) ** 2 + (o.position.z - focus.z) ** 2 < NEAR_AREA ** 2)) carScene.children.push(o);
        renderer.setRenderTarget(maps[1].target); renderer.render(carScene, maps[1].cam);
      } finally { carScene.children.length = 0; scene.matrixWorldAutoUpdate = auto; scene.background = background; scene.fog = fog; }
      shift.makeTranslation(camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14]);
      for (const m of maps) m.relative.copy(m.matrix).multiply(shift);
    }
    { // 画面の左下の視線と、右端・上端までの差。zed: 奥行きの値 → 1/距離
      const e = camera.matrixWorld.elements, x = 1 / camera.projectionMatrix.elements[0], y = 1 / camera.projectionMatrix.elements[5];
      U.rayX.value.set(e[0], e[1], e[2]).multiplyScalar(2 * x); U.rayY.value.set(e[4], e[5], e[6]).multiplyScalar(2 * y);
      U.ray0.value.set(-e[8], -e[9], -e[10]).addScaledVector(U.rayX.value, -.5).addScaledVector(U.rayY.value, -.5);
      U.zed.value.set(1 / camera.near, 1 / camera.near - 1 / camera.far);
    }
    U.camPos.value.setFromMatrixPosition(camera.matrixWorld); U.focal.value = camera.projectionMatrix.elements[5] * h / 2;
    renderer.setRenderTarget(film); renderer.render(pass, lens);
    renderer.setRenderTarget(null); renderer.render(copy, lens);
    if (!car && !extra.length) return;
    // 自分の車: 低い解像度の絵を通さず、画面に直接描く(景色の奥行きは copy が画面へ写してある)。
    // 光の強さだけ、処理後の景色の明るさにそろえる
    const auto = renderer.autoClear, [hemi, sun] = lights, was = [hemi.intensity, sun.intensity, hemi.color.getHex(), sun.color.getHex()];
    if (!dark) { hemi.intensity = north ? .84 : .70; sun.intensity = north ? .70 : 1.25; hemi.color.setHex(0xe4ecf6); sun.color.setHex(north ? 0xfff4e6 : 0xfff3dc); for (const [o, t] of [[hemi, U.tintSky.value], [sun, U.tintSun.value]]) { o.color.r *= t.x; o.color.g *= t.y; o.color.b *= t.z; } }
    carScene.children.push(...lights, ...extra); if (car) carScene.children.push(car);
    try { renderer.autoClear = false; renderer.render(carScene, camera); }
    finally { renderer.autoClear = auto; [hemi.intensity, sun.intensity] = was; hemi.color.setHex(was[2]); sun.color.setHex(was[3]); carScene.children.length = 0; }
  }
  render.world = world; render.drift = U.drift;
  return render;
}
