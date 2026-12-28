// TOKYO のビルの外壁。窓・ガラス・入口を、壁の長さと高さ(m)から計算で描く。絵の引き伸ばしや、窓の切れはしが出ない。
//  - 大きいビルはガラス張り(紺・青灰・緑がかった色・銀)、白い縦の柱、石の格子、帯窓
//  - 中小のビルは道に面した壁だけに窓。となりとくっつく壁は窓なし、横・裏は小さい窓を少しだけ
//  - 入口はいちばん大きい道に面した壁(壁ごとの向きは tools/tokyo_tidy/fronts.py)
import * as T from '../lib/three.module.js';

export const GLASS = 0, RIBS = 1, BAND = 2, GRID = 3, PUNCH = 4, FRONT = 5, BALCONY = 6, PLAIN = 7, STATION = 8, TEMPLE = 10;
const TILE = 320;
// 航空写真に合わせた色。ガラスは「映り込む前の」濃い色
const GLASSES = [0x24364a, 0x1d2b3b, 0x2c4256, 0x3c5468, 0x52697a, 0x6d8593, 0x3f5c5e, 0x587a76, 0x262b31, 0x343a42, 0x8197a2, 0x2a3f55];
const PALE = [0xe6e6e2, 0xdcdad3, 0xd2d2ce, 0xc6c8c8, 0xe0dbcf, 0xcfc8ba], STONE = [0xb7ac9a, 0xa89c8a, 0xc4bcab, 0x9b978f, 0xbab8b2, 0x8d8a85, 0xcac3b4];
const SMALL = [0xe8e7e2, 0xdddcd6, 0xd0cfca, 0xc3c4c3, 0xb4b6b6, 0xd8cfbe, 0xc9bca6, 0xb5a48c, 0xe3ddd0, 0xa3a5a5, 0x8c8f91, 0xbfae9c, 0x9a8270, 0x86543f, 0x74706a, 0xd5d8d8];
const rng = (n) => { let s = (Math.abs(n | 0) * 9301 + 49297) % 233280 || 7; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

export function chooseLook(h, area, R) {
  const r = R(), by = (...t) => { let q = r; for (const [k, w] of t) if ((q -= w) < 0) return k; return t[0][0]; };
  const style = h >= 75 ? by([GLASS, .66], [RIBS, .15], [GRID, .11], [BAND, .08]) : h >= 46 ? by([GLASS, .44], [RIBS, .17], [GRID, .20], [BAND, .19])
    : h >= 28 ? (area > 700 ? by([GLASS, .30], [BAND, .27], [GRID, .20], [RIBS, .15], [PUNCH, .08]) : by([FRONT, .30], [BAND, .20], [BALCONY, .22], [PUNCH, .16], [RIBS, .12]))
      : area > 700 ? by([BAND, .34], [GLASS, .16], [GRID, .18], [PUNCH, .22], [RIBS, .10]) : h > 15 ? by([FRONT, .40], [BALCONY, .24], [PUNCH, .26], [BAND, .10]) : by([PUNCH, .52], [FRONT, .34], [BALCONY, .14]);
  return { style, wall: style === GLASS ? pick(GLASSES, R()) : style === RIBS ? pick(PALE, R()) : style === GRID ? pick(STONE, R()) : style === BAND ? pick([...PALE, ...STONE], R()) : pick(SMALL, R()) };
}

const VERT = `attribute vec4 wl; varying vec4 vWall; varying vec2 vAt; varying vec3 vUp;`;
const FRAG = `varying vec4 vWall; varying vec2 vAt; varying vec3 vUp; float litUp = 0.; vec3 litTint = vec3(1., .86, .62); uniform float nightOn;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // くり返しの帯(周期 1 の中の a〜b)。1 画素の幅で平均するので、遠くでもちらつかない
  float bars(float x, float a, float b) { float w = clamp(fwidth(x), 2e-4, 8.), o = floor(x - w * .5), p = x + w * .5 - o, q = x - w * .5 - o; return ((floor(p) * (b - a) + clamp(fract(p) - a, 0., b - a)) - clamp(q - a, 0., b - a)) / w; }
  float span(float x, float a, float b) { float w = max(fwidth(x), 1e-4); return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }`;
const BODY = `#include <color_fragment>
  {
    float L = floor(vWall.x * 50. + .5) * .02, H = floor(vWall.y * 50. + .5) * .02, code = floor(vWall.z + .5), style = floor(code / 4.), face = code - style * 4., seed = floor(vWall.w + .5), u = vAt.x, v = vAt.y;
    vec3 wall = diffuseColor.rgb, glass = vec3(.055, .075, .10); float r1 = h21(vec2(seed, 1.)), r2 = h21(vec2(seed, 2.)), r3 = h21(vec2(seed, 3.));
    // 空の映り込み: 見上げるほど明るい空、下の方は向かいの街
    vec3 eye = normalize(vViewPosition), nn = normalize(vNormal); nn *= sign(dot(nn, eye) + 1e-5); vec3 up = normalize(vUp);
    float look = dot(eye, nn), away = pow(1. - clamp(look, 0., 1.), 3.), lift = dot(2. * look * nn - eye, up);
    float win = 0., edge = 0., cellX = 0., cellY = 0., base = 4.4, gf = 0., glassy = 0.; vec3 col = wall;
    float ft = style < 1.5 || style > 2.5 && style < 3.5 ? 4.0 : style > 5.5 && style < 6.5 ? 3.0 : 3.5; float top = H - .9, rows = max(1., floor((H - base) / ft)), fh = max(2.6, (H - .5 - base) / rows), y = (v - base) / fh;
    if (style < .5) {                                        // ガラス張り
      float m = r2 < .5 ? 1.5 : 1.2, n = max(1., floor(L / m + .5)), x = u * n / L, slab = bars(y, 0., r3 < .4 ? .30 : .16), mull = bars(x, 0., .055), deep = r1 < .45 ? bars(x / 4., 0., .06) : 0.;
      float pane = h21(vec2(floor(x), floor(y)) + seed), near = 1. - clamp(max(fwidth(x), fwidth(y)) * 2., 0., 1.);
      col = wall * (.92 + .22 * (pane - .5) * near); col = mix(col, wall * (r3 < .4 ? 1.35 : .72) + .012, slab * .8); col = mix(col, wall * .5 + vec3(.26, .28, .29) * (r2 < .3 ? 1.5 : .8), max(mull * .62, deep * .85));
      glassy = (1. - .75 * slab) * (1. - mull) * (1. - deep); win = glassy; cellX = floor(x / 3.); cellY = floor(y); gf = 1.;
    } else if (style < 1.5) {                                // 白い縦の柱とガラス
      float n = max(1., floor(L / (r2 < .5 ? 3.0 : 2.2) + .5)), x = u * n / L, w = r3 < .5 ? .30 : .42; win = bars(x, w, 1.) * span(v, base, H - 1.4); float slab = bars(y, 0., .22) * (r1 < .7 ? 1. : 0.);
      col = mix(wall, mix(glass * 1.5, vec3(.24, .26, .28), slab * .7), win); col *= 1. - .16 * bars(x, w - .06, w) ; glassy = win * (1. - slab); win = glassy; cellX = floor(x); cellY = floor(y);  gf = 1.;
    } else if (style < 2.5) {                                // 帯窓
      float o = face > 1.5 ? 1. : .0; float n = max(1., floor(L / 1.8 + .5)), x = u * n / L, ends = span(u, .9, L - .9); win = bars(y, .28, .74) * ends * span(v, base, top) * (face > .5 ? 1. : 0.);
      if (face < 1.5) win *= bars(u * max(1., floor(L / 6.)) / L, .3, .7);
      col = mix(wall, glass, win); col = mix(col, vec3(.34, .36, .37), win * bars(x, 0., .06) * .8); col *= 1. - .12 * bars(y, .24, .28) * ends; glassy = win; cellX = floor(x / 2.); cellY = floor(y);
    } else if (style < 3.5) {                                // 石の格子
      float n = max(1., floor(L / (r2 < .5 ? 3.2 : 2.6) + .5)), x = u * n / L, gx = r1 < .5 ? .17 : .25; float o = bars(x, gx - .05, 1.05 - gx) * bars(y, .16, .84), i = bars(x, gx, 1. - gx) * bars(y, .20, .80); o *= span(v, base, top) * step(.5, face); i *= span(v, base, top) * step(.5, face);
      col = mix(wall, wall * .62, clamp(o - i, 0., 1.)); col = mix(col, glass * 1.15, i); col = mix(col, vec3(.30, .31, .32), i * bars(x, .485, .515) * .8); glassy = i; win = i; cellX = floor(x); cellY = floor(y); gf = step(24., H);
    } else if (style < 4.5) {                                // 窓の少ない壁
      float o = face > 1.5 ? 1. : 0., pitch = mix(8.5, r2 < .5 ? 4.4 : 3.6, o), n = floor(L / pitch), k = max(n, L > 2.4 ? 1. : 0.), x = k > 0. ? u * k / L : -1., cell = L / max(k, 1.), hw = min(mix(.55, r1 < .5 ? 1.0 : 1.3, o) / cell, .38);
      win = k > 0. ? bars(x, .5 - hw, .5 + hw) * bars(y, mix(.36, .28, o), .70) * span(v, base, top) * step(.5, face) : 0.; if (o < .5) win *= step(.35, h21(vec2(floor(x), seed)));
      col = mix(wall, glass, win); col = mix(col, vec3(.42, .43, .43), win * bars(x, .49, .51) * .9); col *= 1. - .10 * bars(y, .70, .76) * bars(x, .5 - hw, .5 + hw) * step(.5, face); glassy = win; cellX = floor(x); cellY = floor(y);
    } else if (style < 5.5) {                                // 道側だけ全面ガラスの細いビル
      if (face > 1.5) { float a = min(.55, L * .10), n = max(1., floor((L - 2. * a) / 1.7 + .5)), x = (u - a) * n / max(.1, L - 2. * a), g = span(u, a, L - a) * span(v, base - .2, H - .8), slab = bars(y, r1 < .5 ? .80 : .70, 1.); win = g * (1. - slab);
        col = mix(wall, wall * (r2 < .4 ? .55 : .9), g * slab); col = mix(col, glass * (r3 < .3 ? 1.9 : 1.2), win); col = mix(col, vec3(.40, .42, .43), win * bars(x, 0., .05) * .85); glassy = win; cellX = floor(x / 2.); cellY = floor(y); }
      else if (face > .5) { float k = max(1., floor(L / 9.)), x = u * k / L, hw = .5 * k / L; win = bars(x, .5 - hw, .5 + hw) * bars(y, .38, .68) * span(v, base, top) * step(.4, h21(vec2(floor(x), seed))); col = mix(wall, glass, win); glassy = win; cellX = floor(x); cellY = floor(y); }
    } else if (style < 6.5) {                                // ベランダの並ぶ建物
      if (face > 1.5 || face > .5 && r1 < .35) { float unit = max(1., floor(L / 6. + .5)), x = u * unit / L, body = span(u, .5, L - .5) * span(v, base, top); float rail = bars(y, 0., .37) * body, hole = bars(y, .37, .92) * body;
        win = hole * bars(x, .12, .82); col = mix(wall, wall * .40, hole); col = mix(col, glass * 1.1, win * .85); col = mix(col, r2 < .4 ? vec3(.33, .36, .38) : wall * 1.06, rail); col = mix(col, wall * .85, hole * bars(x, 0., .03)); col = mix(col, vec3(.5), win * bars(x * 2., .46, .5) * .5); glassy = win * .4; cellX = floor(x); cellY = floor(y); }
      else if (face > .5) { float x = u / 5.; win = bars(x, .42, .58) * bars(y, .36, .66) * span(v, base, top); col = mix(wall, glass, win); cellX = floor(x); cellY = floor(y); glassy = win; }
    }
    if (style > 9.5) {                                       // 築地本願寺: 石の壁に、丸い頭の縦長の窓
      float n = max(1., floor(L / 4.2 + .5)), cw = L / n, x = (fract(u / cw) - .5) * cw, tall = step(2.6, L), px = max(fwidth(u), .005), hole = 0., rim = 0.;
      for (int k = 0; k < 2; k++) { float y0 = k == 0 ? 1.3 : 6.4, y1 = k == 0 ? 3.0 : 9.1, hw = k == 0 ? .75 : .95; float d = v > y1 ? length(vec2(x, v - y1)) - hw : max(abs(x) - hw, y0 - v); if (v < y1 + hw + .6 && v > y0 - .6) { hole = max(hole, clamp(.5 - d / px, 0., 1.)); rim = max(rim, clamp(.5 - (d - .38) / px, 0., 1.)); } }
      hole *= tall; rim *= tall; float course = bars(v / .62, .0, .05) * .5 + bars(u / 1.4 + .5 * mod(floor(v / .62), 2.), .0, .025) * .5, band_ = max(span(v, 4.7, 5.3), max(span(v, 11.2, 11.7), span(v, H - 1., H)));
      col = wall * (.94 + .10 * h21(floor(vec2(u / 1.4 + .5 * mod(floor(v / .62), 2.), v / .62)) + seed)); col = mix(col, wall * .72, course * .55); col = mix(col, wall * 1.16, max(band_, rim)); col = mix(col, vec3(.055, .065, .075), hole); col = mix(col, wall * .8, hole * max(bars(x / 100. + .5, .4994, .5006), 0.)); col = mix(col, wall * .70, span(v, -1., .9)); win = hole; glassy = hole * .7; cellX = floor(u / cw); cellY = floor(v / 5.);
    } else if (style > 8.5) {                                       // 建設中のビルを囲う防音シート
      float seam = max(bars(u / 1.8, .0, .03), bars(v / 3.4, .0, .02)), sag = h21(vec2(floor(u / 1.8), floor(v / 3.4)) + seed); col = wall * (.90 + .16 * sag); col = mix(col, wall * .55, seam * .7); win = 0.; glassy = 0.;
    } else if (style > 7.5) {                                       // 東京駅の駅舎: 赤れんが・白い横の帯・白い枠の縦長の窓、足元は花こう岩
      vec3 brick = vec3(.335, .105, .060) * (.86 + .28 * mix(.5, h21(floor(vec2(u * 4.4 + .5 * mod(floor(v * 13.), 2.), v * 13.))), clamp(1.5 - fwidth(u) * 5., 0., 1.))), white = vec3(.66, .62, .55);
      float n = L / max(1., floor(L / 3.4 + .5)), x = u / n, fl = 5.2, yy = v / fl, tall = step(floor(yy), 2.), w = step(1.7, L), hole = bars(x, .33, .67) * bars(yy, .27, .77) * tall * w, frame_ = bars(x, .27, .73) * bars(yy, .21, .84) * tall * w;
      float stripe = bars(yy * 4., .0, .16) * (1. - frame_) , pil = bars(x, .0, .10) * step(.5, r1), cor = bars(yy, .93, 1.0);
      col = mix(brick, white, clamp(stripe * .85 + cor + pil * .0, 0., 1.)); col = mix(col, white, frame_); col = mix(col, vec3(.07, .085, .10), hole); col = mix(col, white * .9, hole * max(bars(x, .485, .515), bars(yy, .56, .585))); col = mix(col, vec3(.40, .385, .36), span(v, -1., 1.1)); win = hole; glassy = hole * .8; cellX = floor(x); cellY = floor(yy);
    }
    // 1 階: 入口は大きい道の側だけ。道に面したほかの壁は店の窓か、ただの壁
    if (v < base && style < 6.9) {
      float big = step(.5, gf), front = step(2.5, face), side = step(1.5, face) * (1. - front), show = max(front, side * max(big, step(.45, r2)));
      float n = max(1., floor(L / mix(2.4, 3.0, big) + .5)), x = u * n / L, lo = mix(.35, .12, big), hi = mix(3.0, 3.75, big), pane = span(u, .35, max(.4, L - .35)) * span(v, lo, hi) * show, f = max(bars(x, 0., .045), span(v, hi - .75, hi - .66));
      vec3 b = style < .5 ? vec3(.30, .31, .32) : wall * .86; b = mix(b, b * .62, span(v, -1., .30)); vec3 sign_ = mix(wall * .72, mix(vec3(.20, .23, .27), vec3(.52, .50, .46), r3), step(.4, r1)); b = mix(b, sign_, span(v, hi + .12, base - .12) * show * (1. - big));
      col = mix(b, glass * 1.3, pane); col = mix(col, vec3(.46, .47, .47), pane * f);
      float mid = L * .5, dw = mix(1.1, 2.6, big), door = front * span(u, mid - dw, mid + dw); if (front > .5 && L > 3.) { float d = door * span(v, .02, 2.5); col = mix(col, glass * 1.8 + .02, d); col = mix(col, vec3(.62, .63, .62), max(door * span(v, 2.5, 2.72), max(d * bars((u - mid) / dw, .97, 1.03) , span(abs(u - mid), dw, dw + .10) * span(v, 0., 2.72)))); pane = max(pane, d); }
      win = pane * (1. - f); glassy = pane * (1. - f) * .7; cellX = floor(x / 2.); cellY = -1.; litTint = vec3(1., .88, .68);
    }
    if (style > 6.9 && style < 7.5) { win = 0.; glassy = 0.; }
    else if (glassy < .001) col *= .95 + .05 * sin(v * .8 + seed) ;
    // 屋上のへり
    col = mix(col, wall * (style < .5 ? 1.6 : .82) + .01, span(v, H - .45, H + 1.));
    // 映り込み: 面(1 枚ずつ)でわずかに向きがちがう
    float wob = (h21(vec2(cellX, cellY) + seed * 1.7) - .5) * .10 * (1. - clamp(fwidth(v) * .8, 0., 1.)), sky = smoothstep(-.12 + wob, .55 + wob, lift); vec3 air = mix(vec3(.10, .115, .13), mix(vec3(.50, .60, .70), vec3(.17, .30, .50), smoothstep(.1, .8, lift)), sky);
    col = mix(col, air, glassy * (.20 + .55 * away + .16 * sky) * (1. - nightOn));
    // 夜: 窓ごとに点ける・消す。ガラスのビルは同じ階で続けて点く
    float room = h21(vec2(cellX * 1.31 + seed, cellY * 2.17 + seed * .7)), storey = h21(vec2(cellY, seed * 3.1)), share = style > 9.5 ? .5 : style > 8.5 ? 0. : style > 7.5 ? .55 : cellY < 0. ? .55 : style < 1.5 ? .10 + .34 * storey : .12 + .20 * r1;
    litUp = win * step(room, share) * (.55 + .45 * h21(vec2(cellX, cellY) + 9.)); litTint = mix(litTint, vec3(.86, .93, 1.), step(.62, h21(vec2(seed, cellY))) * step(style, 7.5)); 
    { float room_ = 1. - clamp(fwidth(v) * 1.5, 0., 1.), yy2 = fract((v - base) / fh), things = h21(vec2(floor(u * 1.7), cellY + seed)); litUp *= mix(.62, (.40 + .60 * smoothstep(.1, .85, v < base ? v / base : yy2)) * (.72 + .28 * things) * (1. - .45 * step(v < base ? .30 : .42, things) * step(v < base ? v / base : yy2, .45)), room_); }   // 部屋の中: 天井の明かり、手前の物の影
    diffuseColor.rgb = col;
  }`;

export function facadeMaterial() {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0, name: 'TokyoFacade' }), night = { value: 0 }; m.userData.night = night;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.nightOn = night;
    sh.vertexShader = VERT + '\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWall = wl; vAt = uv; vUp = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;');
    if (!/attribute vec2 uv/.test(sh.vertexShader)) sh.vertexShader = sh.vertexShader;
    sh.fragmentShader = FRAG + '\n' + sh.fragmentShader.replace('#include <color_fragment>', BODY).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= litTint * litUp;');
  };
  m.customProgramCacheKey = () => 'tokyo-facade-9'; return m;
}

// 壁を 320 m の区画ごとにためて、まとめて描く
export class Walls {
  constructor() { this.t = new Map(); this.C = new T.Color(); }
  at(x, z) { const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); let o = this.t.get(k); if (!o) this.t.set(k, o = { p: [], n: [], c: [], u: [], w: [], i: [] }); return o; }
  // 四角い壁: 左下(x0,z0)〜右下(x1,z1)、高さ y0〜y1。L, H: 壁の長さと建物の高さ、at: 壁の中の位置(m)
  quad(o, x0, z0, x1, z1, y0, y1, nx, nz, hex, L, H, code, seed, u0 = 0, u1 = L, base = 0) {
    const b = o.p.length / 3, c = this.C.set(hex); o.p.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0); o.u.push(u0, y0 - base, u1, y0 - base, u1, y1 - base, u0, y1 - base);
    for (let k = 0; k < 4; k++) { o.n.push(nx * 127, 0, nz * 127, 0); o.c.push(c.r * 65535, c.g * 65535, c.b * 65535, 65535); o.w.push(L, H, code, seed); } o.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  meshes(mat, name) {
    const out = []; for (const o of this.t.values()) {
      if (!o.i.length) continue; const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(o.n), 4, true)); g.setAttribute('color', new T.BufferAttribute(new Uint16Array(o.c.map((v) => Math.min(65535, Math.round(v)))), 4, true));
      g.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); g.setAttribute('wl', new T.Float32BufferAttribute(o.w, 4)); g.setIndex(o.i); const m = new T.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.userData.noLift = true; out.push(m);
    } this.t.clear(); return out;
  }
}

// 建物(地図の形)
export function buildTokyoBuildings(data, g, mat, roofMat) {
  const low = new Walls(), high = new Walls(), roofs = new Map(), box = new T.Color();   // 高いビル(40m 以上)は遠くからも見せ、低い建物は近くだけ描く
  const roof = (x, z, up) => { const k = up + ',' + Math.floor(x / TILE) + ',' + Math.floor(z / TILE); let o = roofs.get(k); if (!o) roofs.set(k, o = { p: [], c: [], up }); return o; };
  data.buildings.forEach((b, i) => {
    if (b.own) return;   // 別に作り込んだ建物(tokyo-yaesu.js)
    const R = rng((b.n ?? i) * 131 + 17), pts = b.p; let a = 0; for (let k = 0; k < pts.length; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[(k + 1) % pts.length]; a += x0 * z1 - x1 * z0; }
    const area = Math.abs(a) / 2, h = Math.max(4, b.h ?? (area < 400 ? 4 + R() * 5 : Math.min(70, 10 + Math.sqrt(area) * .9 * (.6 + R() * .8)))), sgn = a > 0 ? 1 : -1, lk = b.look, seed = 1 + (i * 37) % 997;
    let { style, wall } = chooseLook(h, area, R);
    if (lk) { style = lk.style != null ? [BAND, PUNCH, GLASS, BALCONY, RIBS, GRID, GRID, RIBS][lk.style] : style; wall = lk.wall != null ? lk.wall : wall; if (style === GLASS && lk.wall != null) wall = box.set(lk.wall).multiplyScalar(.30).getHex(); }
    if (b.grey) { wall = 0xb9bcbf; if (style === GLASS) style = BAND; }
    if (h < 5.5 || area < 22 || b.plain) style = PLAIN;
    const up = h >= 40 ? 1 : 0, W = up ? high : low, y0 = b.y0 || 0, o = W.at(pts[0][0], pts[0][1]), bands = lk && (lk.base != null || lk.top != null) ? [[y0, lk.baseH || 0, lk.base], [lk.baseH || y0, lk.top != null ? h - lk.topH : h, null], [lk.top != null ? h - lk.topH : h, h, lk.top]].filter((q) => q[1] > q[0]) : [[y0, h, null]];
    const ring = (r, fl) => { for (let k = 0; k < r.length; k++) {
      const [x0, z0] = r[k], [x1, z1] = r[(k + 1) % r.length], L = Math.hypot(x1 - x0, z1 - z0); if (L < .05) continue; const nx = (z1 - z0) / L * sgn, nz = -(x1 - x0) / L * sgn, f = fl ? +(fl[k] ?? 1) : 1;
      for (const [ya, yb, hex] of bands) W.quad(o, x0, z0, x1, z1, ya, yb, nx, nz, hex ?? wall, L, h, style * 4 + (style === GLASS || style === RIBS ? Math.max(1, f) : f), seed); } };
    ring(pts, b.front); for (const r of b.holes || []) ring(r, null);
    // 屋上: 面と、機械室の箱
    const q = roof(pts[0][0], pts[0][1], up), v2 = ([x, z]) => new T.Vector2(x, z), V = [...pts, ...(b.holes || []).flat()]; let tris = []; try { tris = T.ShapeUtils.triangulateShape(pts.map(v2), (b.holes || []).map((r) => r.map(v2))); } catch { /* 形のこわれた物は屋根なし */ }
    const rr = R(), tone = rr < .06 ? 0x5f7a5a : rr < .5 ? 0x8b8d8c : rr < .8 ? 0x77797a : 0x9d9a92; box.set(tone).multiplyScalar(.82 + R() * .3); const put = (y, up) => { for (const t of tris) { const [A, B, D] = t.map((k) => V[k]), cw = (B[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (B[1] - A[1]) > 0; for (const P of cw === up ? [A, D, B] : [A, B, D]) { q.p.push(P[0], y, P[1]); q.c.push(box.r, box.g, box.b); } } };
    put(h - .35, true); if (y0) put(y0, false);
    if (h > 14 && area > 90 && !lk) {
      let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x / pts.length; cz += z / pts.length; } const inn = (x, z) => { let c = false; for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) if ((pts[k][1] > z) !== (pts[j][1] > z) && x < (pts[j][0] - pts[k][0]) * (z - pts[k][1]) / (pts[j][1] - pts[k][1]) + pts[k][0]) c = !c; return c; };
      let best = 0, ux = 1, uz = 0; pts.forEach(([x, z], k) => { const [X, Z] = pts[(k + 1) % pts.length], l = Math.hypot(X - x, Z - z); if (l > best) { best = l; ux = (X - x) / l; uz = (Z - z) / l; } });
      for (let k = 0; k < (area > 900 ? 3 : 1); k++) {
        const s = Math.sqrt(area), w = Math.min(14, s * (.22 + R() * .16)), d = Math.min(10, s * (.16 + R() * .12)), px = cx + ux * (R() - .5) * s * .45 * k + uz * (R() - .5) * s * .3, pz = cz + uz * (R() - .5) * s * .45 * k - ux * (R() - .5) * s * .3, C = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([m, n]) => [px + ux * m / 2 - uz * n / 2, pz + uz * m / 2 + ux * n / 2]);
        if (!C.every(([x, z]) => inn(x, z))) continue; const hh = h + 2.2 + R() * 2.6; const c2 = style === GLASS ? 0x8d9396 : wall;
        C.forEach(([x0, z0], j) => { const [x1, z1] = C[(j + 1) % 4], L = Math.hypot(x1 - x0, z1 - z0); W.quad(o, x0, z0, x1, z1, h - .4, hh, (z1 - z0) / L, -(x1 - x0) / L, c2, L, hh, PLAIN * 4, seed); });
        for (const t of [0, 2, 1, 0, 3, 2]) { q.p.push(C[t][0], hh, C[t][1]); q.c.push(.42, .42, .41); }
      }
    }
  });
  for (const m of [...low.meshes(mat, 'tokyo-bldg'), ...high.meshes(mat, 'tokyo-tower')]) g.add(m);
  for (const o of roofs.values()) { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); b.setAttribute('color', new T.Float32BufferAttribute(o.c, 3)); b.computeVertexNormals(); const m = new T.Mesh(b, roofMat); m.name = o.up ? 'tokyo-tower' : 'tokyo-bldg'; m.matrixAutoUpdate = false; m.userData.noLift = true; g.add(m); }
}

// 国の 3D 都市モデルの形(三角形)の壁。窓は面の向きにそって貼る
const FROM = [BAND, PUNCH, GLASS, BALCONY, RIBS, GRID, GRID, RIBS];
// tris: [[A, B, C, N, 色, 柄], ...]。同じ平面の三角形をまとめ、その面の長さに窓を合わせる(三角形ごとに窓がずれない)
export function landmarkWalls(W, tris, top, seed, fine = W) {   // fine: 小さい出っぱり(3㎡ 未満)。近くだけで描く
  const planes = [];
  for (const t of tris) {
    const [A, , , N] = t, l = Math.hypot(N.x, N.z) || 1, nx = N.x / l, nz = N.z / l, d = A.x * nx + A.z * nz;
    let p = planes.find((q) => q.hex === t[4] && q.style === t[5] && Math.abs(q.nx * nx + q.nz * nz) > .9985 && Math.abs(A.x * q.nx + A.z * q.nz - q.d) < .6);
    if (!p) planes.push(p = { nx, nz, d, hex: t[4], style: t[5], lo: 1e9, hi: -1e9, list: [] });
    for (const P of t.slice(0, 3)) { const u = -P.x * p.nz + P.z * p.nx; p.lo = Math.min(p.lo, u); p.hi = Math.max(p.hi, u); } p.list.push(t);
  }
  const wide = planes.reduce((a, p) => Math.max(a, p.hi - p.lo), 0);
  for (const p of planes) {
    let { style, hex } = p; if (style === 'aqua') { style = 2; hex = 0x7fb3bd; } const s = style === 'station' ? STATION : style === 'temple' ? TEMPLE : FROM[style] ?? BAND, c = W.C.set(hex), L = p.hi - p.lo, face = s === STATION || s === TEMPLE ? 2 : L < 1.6 ? 1 : L > wide * .8 ? 3 : 2; if (s === GLASS) c.multiplyScalar(.30);
    for (const [A, B, C, N] of p.list) {
      const e = Math.abs(p.hi - p.lo) < 1.6 && p.list.length < 9 || Math.hypot((B.y - A.y) * (C.z - A.z) - (B.z - A.z) * (C.y - A.y), (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z), (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) < 3, o = (e ? fine : W).at(A.x, A.z), b = o.p.length / 3;
      for (const P of [A, B, C]) { o.p.push(P.x, P.y, P.z); o.n.push(N.x * 127, N.y * 127, N.z * 127, 0); o.c.push(c.r * 65535, c.g * 65535, c.b * 65535, 65535); o.u.push(-P.x * p.nz + P.z * p.nx - p.lo, P.y); o.w.push(L, top, s * 4 + face, seed); } o.i.push(b, b + 1, b + 2);
    }
  }
}
