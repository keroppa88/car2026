// 湘南: 国道134号の松林。指定の範囲だけ、道路から見える縁に藪(低い所)と黒松(高い所)を植える。
// 絵は 1 枚の表(8 x 4 こま)に、松 12 種類・藪 20 種類。1 本ごとに幅・高さ・色・左右の向きを変える。
import * as T from '../lib/three.module.js';

const AREA = [[4437.25, -744.5], [-3082.5, -549.5], [-3069.25, -728.75], [-2961.25, -897.25], [-2210.5, -904.75], [-1221.25, -999],
  [-887.5, -962.75], [39.25, -938.75], [988, -1150.25], [1116.25, -1156.25], [1292.5, -1249.75], [1747.25, -1198.25], [2319, -1199.75],
  [2552.25, -1183.75], [3339.5, -1067], [3854.5, -927.25], [4453.25, -774]];
const MARGIN = 40;   // 「目安近辺」
function inArea(x, z) {
  let hit = false, near = false;
  for (let i = 0, j = AREA.length - 1; i < AREA.length; j = i++) {
    const [a, b] = AREA[i], [c, d] = AREA[j], u = c - a, v = d - b;
    if ((b > z) !== (d > z) && x < a + u * (z - b) / v) hit = !hit;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)));
    if (Math.hypot(a + t * u - x, b + t * v - z) < MARGIN) near = true;
  }
  return hit || near;
}

const S = 384, COLS = 8, ROWS = 4;
const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(1)}%,${a})`;

// ---- 黒松 ----
// lean: 傾き, bare: 枝が始まる高さ, pads: 枝の段, spread: 枝の長さ, wind: 片寄り, trunks: 幹の本数, cone: 若木の円すい
const PINES = [
  { lean: -46, bare: .42, pads: 7, spread: 128, wind: -.35, trunks: 1 },
  { lean: 58, bare: .5, pads: 6, spread: 120, wind: .5, trunks: 1 },
  { lean: 10, bare: .62, pads: 5, spread: 142, wind: 0, trunks: 1, flat: 1 },
  { lean: -14, bare: .3, pads: 9, spread: 112, wind: .1, trunks: 1 },
  { lean: 34, bare: .45, pads: 6, spread: 100, wind: -.2, trunks: 2 },
  { lean: -8, bare: .08, pads: 11, spread: 118, wind: 0, trunks: 1, cone: 1 },
  { lean: 20, bare: .1, pads: 9, spread: 98, wind: .15, trunks: 1, cone: 1 },
  { lean: -70, bare: .52, pads: 5, spread: 110, wind: -.7, trunks: 1 },
  { lean: 26, bare: .68, pads: 4, spread: 104, wind: .2, trunks: 1 },
  { lean: -28, bare: .38, pads: 8, spread: 134, wind: .3, trunks: 3 },
  { lean: 4, bare: .55, pads: 6, spread: 88, wind: 0, trunks: 1 },
  { lean: 44, bare: .28, pads: 7, spread: 138, wind: .25, trunks: 2, flat: 1 },
];
function drawPine(g, R, v) {
  const line = (x, y, u, w, width, color) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x, y); g.lineTo(u, w); g.stroke(); };
  const limb = (x, y, u, w, width) => { line(x, y, u, w, width, hsl(28, 14, 17)); line(x - width * .22, y, u - width * .22, w, width * .32, hsl(28, 16, 33)); };
  const pads = [], hue = 96 + R() * 18;
  for (let t = 0; t < v.trunks; t++) {
    const lean = v.lean * (1 - t * .9) + (t ? (R() - .5) * 60 : 0), top = 44 + t * (26 + R() * 40), foot = 192 + (t ? (R() - .5) * 40 : 0) - v.lean * .7;
    const N = 14, bend = R() * 6, amp = 7 + R() * 9, at = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      at.push([foot + lean * Math.pow(k, 1.25) * 1.4 + Math.sin(bend + k * 5.2) * amp * k, S - (S - top) * k]);
    }
    const thick = (v.cone ? 9 : 15) - t * 3;
    for (let i = 1; i <= N; i++) limb(...at[i - 1], ...at[i], Math.max(3, thick * (1 - .72 * i / N)));
    for (let i = 0; i < v.pads; i++) {
      const k = v.bare + (1 - v.bare) * (i + R() * .6) / v.pads, q = Math.min(N - 1, Math.floor(k * N)), [x, y] = at[q];
      const shape = v.cone ? 1.05 - (k - v.bare) / (1 - v.bare) * .85 : v.flat ? .7 + .3 * k : 1.1 - .55 * Math.abs((k - v.bare) / (1 - v.bare) - .35);
      for (const side of [-1, 1]) {
        if (!v.cone && R() < .2) continue;
        const long = v.spread * shape * (.55 + R() * .5) * (1 + side * v.wind * .7) / (t ? 1.35 : 1);
        if (long < 22) continue;
        let a = x, b = y;
        for (let j = 1; j <= 3; j++) {
          const c = Math.max(58, Math.min(326, a + side * long / 3)), d = b - (v.cone ? -5 : 4) + (R() - .55) * 15;
          limb(a, b, c, d, Math.max(1.6, 6.5 - j * 1.6 - t));
          if (j > 1 || long < 60) pads.push([c + (R() - .5) * 8, d - 7, 20 + R() * 17 + (v.cone ? -4 : 0), .36 + R() * .2]);
          a = c; b = d;
        }
      }
    }
    pads.push([at[N][0], top + 10, 25 + R() * 12, .55], [at[N][0] + 20 - R() * 40, top + 24, 27 + R() * 9, .46]);
  }
  pads.sort((a, b) => b[1] - a[1]);
  for (const [x, y, r, flat] of pads) {
    const tone = hue + (R() - .5) * 14, base = 20 + R() * 6;
    for (let i = 0; i < 95; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * r, u = x + Math.cos(a) * d * 1.25, w = y + Math.sin(a) * d * flat;
      const light = (y - w) / (r * flat);   // 上ほど明るい
      g.strokeStyle = hsl(tone - light * 8, 27 + R() * 12, Math.max(11, base + light * 9 + (R() - .5) * 7)); g.lineWidth = 1.1 + R() * 1.5;
      g.beginPath();
      for (let k = -2; k <= 2; k++) { g.moveTo(u, w + 2); g.lineTo(u + k * (2.2 + R() * 2.6), w - 4 - R() * 7 + Math.abs(k) * 1.6); }
      g.stroke();
    }
  }
}

// ---- 藪 ----
// 根元から葉がつまり、幹は見せない。top(x): 0..1 の外形(1 がこまの上端)
function outline(R, rough, peak = 1) {
  const a = R() * 6.28, b = R() * 6.28, c = R() * 6.28, mid = .5 + (R() - .5) * .3;
  return (x) => {
    const e = Math.min(1, Math.max(0, Math.min(x, 1 - x) - .03) * 5), dome = 1 - Math.pow(Math.abs(x - mid) * 1.55, 2.2);
    return Math.max(.05, peak * Math.pow(e, .6) * (.56 + .36 * Math.max(0, dome) + rough * (Math.sin(x * 9 + a) * .5 + Math.sin(x * 21 + b) * .32 + Math.sin(x * 43 + c) * .2)));
  };
}
function mass(g, R, top, o) {
  // 下草の暗い影から始めて、上へ行くほど明るい葉を重ねる
  g.fillStyle = hsl(o.hue + 6, o.sat * .8, o.dark * .92);
  g.beginPath(); g.moveTo(.1 * S, S + 2);
  for (let i = 0; i <= 40; i++) { const x = .1 + .8 * i / 40; g.lineTo(x * S, S - top(x) * (S - 14) * (.68 + R() * .12)); }
  g.lineTo(.9 * S, S + 2); g.fill();
  for (let i = 0; i < o.n; i++) {
    const x = .03 + R() * .94, h = top(x) * (S - 14), k = Math.pow(R(), .8), y = S - h * k;
    const lit = k * .75 + R() * .35, r = o.leaf * (.6 + R() * .8);
    g.fillStyle = hsl(o.hue + (R() - .5) * o.vary - lit * 5, o.sat + (R() - .5) * 12, o.dark + lit * (o.light - o.dark));
    g.beginPath(); g.ellipse(x * S, y, r * (o.long || 1.35), r, (o.droop ? .6 : 0) + (R() - .5) * 2.4, 0, 6.283); g.fill();
  }
}
function blades(g, R, top, o) {
  for (let i = 0; i < o.n; i++) {
    const x = .08 + R() * .84, h = top(x) * (S - 20) * (.45 + R() * .6), back = i / o.n;
    const bend = (R() - .5) * o.arch, tipX = x * S + bend * h, tipY = S - h + Math.abs(bend) * h * .28;
    g.strokeStyle = hsl(o.hue + (R() - .5) * o.vary, o.sat + (R() - .5) * 12, o.dark + back * (o.light - o.dark) + R() * 6); g.lineWidth = o.width * (.6 + R() * .7);
    g.beginPath(); g.moveTo(x * S + (R() - .5) * 14, S + 2); g.quadraticCurveTo(x * S + bend * h * .15, S - h * .75, tipX, tipY); g.stroke();
    if (o.leaves) for (let q = 0; q < o.leaves; q++) {
      const t = .35 + R() * .65, lx = x * S + bend * h * t * t, ly = S - h * t, s = R() < .5 ? -1 : 1, L = o.leafLong * (.6 + R() * .7);
      g.fillStyle = hsl(o.hue + (R() - .5) * o.vary, o.sat, o.dark + 4 + t * (o.light - o.dark) + (R() - .5) * 8);
      g.save(); g.translate(lx, ly); g.rotate(s * (.25 + R() * .7) + (s < 0 ? Math.PI : 0)); g.beginPath(); g.ellipse(L / 2, 0, L / 2, o.leafWide, 0, 0, 6.283); g.fill(); g.restore();
    }
    if (o.plume && R() < o.plume) for (let q = 0; q < 26; q++) {
      const t = q / 26, s = bend < 0 ? -1 : 1; g.strokeStyle = hsl(44, 24, 62 + R() * 14, .85); g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(tipX + s * t * 9, tipY + 26 - t * 40); g.lineTo(tipX + s * (t * 9 + 5 + R() * 8), tipY + 30 - t * 36 + R() * 7); g.stroke();
    }
  }
}
function twigs(g, R, top, n, tone = 0) {
  for (let i = 0; i < n; i++) {
    const x = .1 + R() * .8, h = top(x) * S * (.95 + R() * .28), b = (R() - .5) * .7;
    g.strokeStyle = hsl(32 + tone, 16, 26 + R() * 16); g.lineWidth = 1.2 + R() * 1.8;
    g.beginPath(); g.moveTo(x * S - b * h * .4, S - h * .45); g.lineTo(x * S, S - Math.min(S - 8, h * .8)); g.lineTo(x * S + b * h * .3, S - Math.min(S - 6, h)); g.stroke();
  }
}
function shoots(g, R, top, n, hue, light) {
  // 飛び出したつるや若い枝
  for (let i = 0; i < n; i++) {
    const x = .12 + R() * .76, h = Math.min(S - 40, top(x) * S * .85), dir = (R() - .5) * 1.6, len = 40 + R() * 62;
    for (let q = 0; q < 9; q++) {
      const t = q / 8, u = x * S + dir * len * t, v = S - h - len * t * (1 - t * .45), r = 7.5 * (1 - t * .5);
      g.fillStyle = hsl(hue + (R() - .5) * 12, 34, light + (R() - .5) * 8); g.beginPath(); g.ellipse(u + (q % 2 ? 5 : -5), v, r, r * .7, R() * 3, 0, 6.283); g.fill();
    }
  }
}
const dots = (g, R, top, n, color, r) => { for (let i = 0; i < n; i++) { const x = .1 + R() * .8, h = top(x) * S * (.4 + R() * .55); g.fillStyle = color; g.beginPath(); g.arc(x * S, S - h, r * (.7 + R() * .6), 0, 6.283); g.fill(); } };
// 根元: 短い草でぼかし、下の端をぎざぎざに欠く(地面の線が一直線に見えないように)
function foot(g, R) {
  for (let i = 0; i < 150; i++) {
    const x = (.02 + R() * .96) * S, h = 14 + R() * 34 * (1 - Math.abs(x / S - .5)), b = (R() - .5) * 26;
    g.strokeStyle = hsl(78 + R() * 26, 30 + R() * 8, 20 + R() * 15); g.lineWidth = 1.5 + R() * 1.6;
    g.beginPath(); g.moveTo(x, S + 2); g.quadraticCurveTo(x + b * .2, S - h * .7, x + b, S - h); g.stroke();
  }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let x = 0; x < S; x += 5 + R() * 9) { const w = 3 + R() * 7, h = 3 + R() * 11 + 10 * Math.pow(Math.abs(x / S - .5) * 2, 3); g.beginPath(); g.moveTo(x - w, S + 2); g.lineTo(x, S - h); g.lineTo(x + w, S + 2); g.fill(); }
  g.globalCompositeOperation = 'source-over';
}
// kind ごとの描き方。[植生, 描く関数]
const THICKET = [
  ['shrub', (g, R) => { const t = outline(R, .16); mass(g, R, t, { n: 1500, leaf: 7, hue: 108, vary: 16, sat: 32, dark: 13, light: 33 }); }],
  ['shrub', (g, R) => { const t = outline(R, .24, .9); mass(g, R, t, { n: 1700, leaf: 5.4, hue: 92, vary: 18, sat: 34, dark: 14, light: 37 }); shoots(g, R, t, 9, 88, 36); }],
  ['shrub', (g, R) => { const t = outline(R, .3, .84); twigs(g, R, t, 16); mass(g, R, t, { n: 1200, leaf: 8.5, hue: 120, vary: 14, sat: 27, dark: 12, light: 30 }); }],
  ['shrub', (g, R) => { const t = outline(R, .2, .72); mass(g, R, t, { n: 1500, leaf: 5, hue: 80, vary: 20, sat: 33, dark: 16, light: 38 }); dots(g, R, t, 34, hsl(48, 46, 66), 2.6); }],
  ['vine', (g, R) => { const t = outline(R, .34, .92); mass(g, R, t, { n: 900, leaf: 11.5, hue: 98, vary: 18, sat: 36, dark: 13, light: 36, long: 1.12, droop: 1 }); shoots(g, R, t, 12, 94, 37); }],
  ['vine', (g, R) => { const t = outline(R, .42, .8); twigs(g, R, t, 10); mass(g, R, t, { n: 1000, leaf: 9.5, hue: 88, vary: 22, sat: 34, dark: 13, light: 35, long: 1.15, droop: 1 }); shoots(g, R, t, 16, 84, 38); }],
  ['vine', (g, R) => { const t = outline(R, .25, .62); mass(g, R, t, { n: 900, leaf: 10.5, hue: 104, vary: 16, sat: 31, dark: 12, light: 33, long: 1.1, droop: 1 }); shoots(g, R, t, 7, 100, 34); }],
  ['sasa', (g, R) => { const t = outline(R, .14, .8); mass(g, R, (x) => t(x) * .66, { n: 500, leaf: 7, hue: 96, vary: 10, sat: 26, dark: 11, light: 20 }); blades(g, R, t, { n: 90, arch: .5, width: 2, hue: 94, vary: 16, sat: 32, dark: 18, light: 32, leaves: 7, leafLong: 44, leafWide: 4.6 }); }],
  ['sasa', (g, R) => { const t = outline(R, .2, .98); mass(g, R, (x) => t(x) * .66, { n: 420, leaf: 7, hue: 90, vary: 12, sat: 26, dark: 11, light: 20 }); blades(g, R, t, { n: 70, arch: .34, width: 2.4, hue: 84, vary: 18, sat: 33, dark: 19, light: 37, leaves: 9, leafLong: 50, leafWide: 4.2 }); }],
  ['sasa', (g, R) => { const t = outline(R, .16, .52); mass(g, R, (x) => t(x) * .66, { n: 420, leaf: 6, hue: 104, vary: 12, sat: 26, dark: 12, light: 21 }); blades(g, R, t, { n: 120, arch: .8, width: 1.8, hue: 100, vary: 18, sat: 30, dark: 17, light: 34, leaves: 5, leafLong: 34, leafWide: 4.4 }); }],
  ['grass', (g, R) => { const t = outline(R, .12, .96); blades(g, R, t, { n: 430, arch: 1.15, width: 2.7, hue: 80, vary: 18, sat: 32, dark: 17, light: 40, plume: .05 }); }],
  ['grass', (g, R) => { const t = outline(R, .2, .9); blades(g, R, t, { n: 460, arch: .8, width: 2.3, hue: 90, vary: 20, sat: 30, dark: 16, light: 36 }); }],
  ['grass', (g, R) => { const t = outline(R, .16, .84); blades(g, R, t, { n: 400, arch: 1.35, width: 2.9, hue: 66, vary: 22, sat: 30, dark: 20, light: 44, plume: .09 }); }],
  ['grass', (g, R) => { const t = outline(R, .3, .55); blades(g, R, t, { n: 520, arch: 1.5, width: 2.2, hue: 86, vary: 24, sat: 32, dark: 17, light: 38 }); }],
  ['weed', (g, R) => { const t = outline(R, .34, .95); mass(g, R, (x) => t(x) * .4, { n: 500, leaf: 6, hue: 96, vary: 18, sat: 30, dark: 13, light: 26 }); blades(g, R, t, { n: 46, arch: .22, width: 2.6, hue: 92, vary: 18, sat: 30, dark: 19, light: 34, leaves: 16, leafLong: 24, leafWide: 4 }); }],
  ['weed', (g, R) => { const t = outline(R, .36, .78); mass(g, R, (x) => t(x) * .5, { n: 600, leaf: 5.5, hue: 84, vary: 20, sat: 31, dark: 14, light: 28 }); blades(g, R, t, { n: 60, arch: .4, width: 2.2, hue: 80, vary: 20, sat: 31, dark: 20, light: 38, leaves: 12, leafLong: 20, leafWide: 5 }); dots(g, R, t, 26, hsl(52, 52, 62), 2.8); }],
  ['scrub', (g, R) => { const t = outline(R, .3, .86); twigs(g, R, t, 46); mass(g, R, t, { n: 620, leaf: 6, hue: 76, vary: 26, sat: 27, dark: 17, light: 36 }); }],
  ['scrub', (g, R) => { const t = outline(R, .38, .94); twigs(g, R, t, 34, 6); mass(g, R, (x) => t(x) * .82, { n: 900, leaf: 7, hue: 112, vary: 18, sat: 25, dark: 12, light: 30 }); shoots(g, R, t, 6, 104, 32); }],
  ['mat', (g, R) => { const t = outline(R, .2, .34); mass(g, R, t, { n: 800, leaf: 6.5, hue: 100, vary: 22, sat: 32, dark: 14, light: 33 }); dots(g, R, t, 14, hsl(336, 34, 62), 2.8); }],
  ['mat', (g, R) => { const t = outline(R, .3, .4); mass(g, R, (x) => t(x) * .7, { n: 380, leaf: 6, hue: 88, vary: 20, sat: 30, dark: 14, light: 28 }); blades(g, R, t, { n: 230, arch: 1.7, width: 2.1, hue: 82, vary: 24, sat: 31, dark: 18, light: 38 }); }],
];
export function thicketAtlas(seeded) {
  const canvas = document.createElement('canvas'); canvas.width = S * COLS; canvas.height = S * ROWS;
  const g = canvas.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < COLS * ROWS; i++) {
    const R = seeded(1909 + i * 97);
    g.save(); g.translate((i % COLS) * S, Math.floor(i / COLS) * S); g.beginPath(); g.rect(5, 5, S - 10, S - 5); g.clip();
    if (i < PINES.length) drawPine(g, R, PINES[i]); else { THICKET[i - PINES.length][1](g, R); foot(g, R); }
    g.restore();
  }
  return canvas;
}

// ---- 植える ----
const KIND = {}; THICKET.forEach(([name], i) => (KIND[name] ??= []).push(PINES.length + i));
// 植生ごとの [高さの下限, 上限, 幅の下限, 上限](m)
const SIZE = { shrub: [1.3, 3.1, 2.6, 5], vine: [1.4, 3.4, 3, 5.8], sasa: [1.1, 2.3, 2.4, 4.2], grass: [1.1, 2.5, 1.8, 3.4], weed: [.9, 2, 1.6, 3], scrub: [1.5, 3.3, 2.4, 4.6], mat: [1.6, 2.9, 2.8, 5] };
// 走る間に景色が変わるよう、10〜40 m ごとに植生の組み合わせを替える。[植生, 割合] と松の密度
const PLOTS = [
  { mix: [['shrub', 5], ['vine', 2], ['mat', 1], ['grass', 1]], pine: .8 },
  { mix: [['sasa', 7], ['shrub', 1], ['weed', 1]], pine: 1.25 },
  { mix: [['grass', 6], ['weed', 2], ['mat', 2]], pine: .55 },
  { mix: [['vine', 6], ['scrub', 3], ['shrub', 1]], pine: .7 },
  { mix: [['mat', 5], ['grass', 2], ['weed', 2]], pine: 1.7 },   // 低い下草だけ。松の幹が見える
  { mix: [['scrub', 4], ['weed', 2], ['sasa', 2], ['grass', 2]], pine: .95 },
  { mix: [['shrub', 2], ['vine', 2], ['sasa', 2], ['grass', 2], ['weed', 1], ['scrub', 1], ['mat', 1]], pine: 1 },
];
const pick = (list, r) => { let s = 0; for (const [, w] of list) s += w; r *= s; for (const [k, w] of list) if ((r -= w) < 0) return k; return list[0][0]; };

// 指定の範囲に入る林(頂点の半分以上)
export const coastWoods = (woods) => new Set((woods || []).filter((w) => w.o.filter(([x, z]) => inArea(x, z)).length * 2 >= w.o.length));

function material(map) {
  const mat = new T.MeshLambertMaterial({ map, alphaTest: .42, side: T.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 cell;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = cell.xy + uv * cell.zw;')
      .replace('#include <project_vertex>', `
        vec4 bbC = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float bbW = length(instanceMatrix[0].xyz), bbH = length(instanceMatrix[1].xyz);
        vec3 bbR = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * vec3(1.0, 0.0, 1.0) + vec3(1e-5, 0.0, 0.0));
        vec4 mvPosition = viewMatrix * vec4(bbC.xyz + bbR * position.x * bbW + vec3(0.0, position.y * bbH, 0.0), 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return mat;
}

export function plantThicket(woods, city, h) {
  const { seeded, inPoly, onRoad, blocked, onRail, ground } = h;
  const tiles = new Map(), count = { pine: 0, low: 0 };
  function put(w, x, z, kind, width, height, R, deep) {
    if (!inPoly(w.o, w.h || [], x, z)) return false;
    const r = width * (kind < PINES.length ? .2 : .3);
    if (onRoad(x, z) || onRoad(x + r, z) || onRoad(x - r, z) || onRoad(x, z + r) || onRoad(x, z - r)) return false;
    if (onRail?.(x, z, width * .45) || blocked.hitsBuilding?.(x, z, r)) return false;
    const key = Math.floor(x / 160) + ',' + Math.floor(z / 160);
    if (!tiles.has(key)) tiles.set(key, []);
    // 色: 明るさに加えて、黄み・青みにも振る
    const l = (.8 + R() * .34) * (1 - deep * .22), warm = (R() - .5) * .22;
    tiles.get(key).push([x, ground(x, z) - .06 - (kind < PINES.length ? .1 : 0), z, width, height, kind, R() < .5, l * (1 + warm), l, l * (1 - warm * .9)]);
    count[kind < PINES.length ? 'pine' : 'low']++;
    return true;
  }
  for (const w of woods) {
    const o = w.o, R = seeded(Math.round(o[0][0] * 7 + o[0][1] * 11));
    let area = 0; o.forEach(([x, z], i) => { const [a, b] = o[(i + 1) % o.length]; area += x * b - z * a; });
    const inward = area > 0 ? 1 : -1;
    let plot = PLOTS[Math.floor(R() * PLOTS.length)], left = 8 + R() * 26, next = 0, gap = 0, seen = false;
    const trunks = [];
    for (let i = 0; i < o.length; i++) {
      const [x, z] = o[i], [u, v] = o[(i + 1) % o.length], len = Math.hypot(u - x, v - z);
      if (len < .05) continue;
      const dx = (u - x) / len, dz = (v - z) / len, nx = -dz * inward, nz = dx * inward;
      const at = (s, d) => [x + dx * s + nx * d, z + dz * s + nz * d];
      for (let s = next; s < len; s += .5) {
        next = s + .5 - len;
        if ((left -= .5) < 0) { plot = PLOTS[Math.floor(R() * PLOTS.length)]; left = 9 + Math.pow(R(), 1.6) * 34; }
        // 道路から見える縁だけ(外へ 30 m 以内に道路がある)
        if ((gap -= .5) < 0) { gap = 3; seen = false; for (let d = 1; d <= 30 && !seen; d += 2) seen = onRoad(...at(s, -d)); }
        if (!seen) continue;
        // 低い所: 手前ほど低く、奥ほど高い藪を 4 列。並ばないよう前後左右にずらす
        for (const [d0, d1, chance, tall] of [[.4, 1.7, .44, .5], [1.5, 3.4, .36, .8], [3.2, 6, .27, 1.04], [6, 10, .15, 1.12]]) {
          if (R() > chance) continue;
          const name = pick(plot.mix, R()), list = KIND[name], q = SIZE[name], k = R();
          const height = (q[0] + (q[1] - q[0]) * k) * tall * (.8 + R() * .4), width = (q[2] + (q[3] - q[2]) * (k * .5 + R() * .5)) * (.72 + tall * .28);
          put(w, ...at(s + (R() - .5) * 1.6, Math.max(width * .22, d0 + (d1 - d0) * R())), list[Math.floor(R() * list.length)], width, height, R, Math.min(1, d1 / 10));
        }
        // 高い所: 松。手前は若木と低い松、奥に大きい松。かたまりと切れ目を作る
        for (const [d0, d1, chance, low, high] of [[3, 7, .075, 3.2, 9], [7, 14, .1, 7, 13.5], [14, 24, .085, 9, 15.5], [24, 34, .05, 9, 15]]) {
          if (R() > chance * plot.pine) continue;
          const depth = d0 + (d1 - d0) * R(), [px, pz] = at(s, depth);
          if (trunks.some(([a, b, g]) => (a - px) ** 2 + (b - pz) ** 2 < g * g)) continue;
          const height = low + (high - low) * Math.pow(R(), .8), young = height < 5.5 || R() < .1;
          const kind = young ? 5 + Math.floor(R() * 2) : [0, 1, 2, 3, 4, 7, 8, 9, 10, 11][Math.floor(R() * 10)];
          const width = height * (young ? .62 + R() * .24 : .74 + R() * .4);
          if (put(w, px, pz, kind, width, height, R, Math.min(1, depth / 30))) trunks.push([px, pz, 1.4 + R() * 2.2]);
        }
      }
      if (next < 0) next = 0;
    }
  }
  const map = new T.CanvasTexture(thicketAtlas(seeded)); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const mat = material(map), M = new T.Matrix4(), C = new T.Color(), meshes = [];
  for (const list of tiles.values()) {
    // 1 枚の板。下端が原点
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const cell = new Float32Array(list.length * 4), mesh = new T.InstancedMesh(geo, mat, list.length), e = 3 / S;
    let ax = 0, az = 0;
    list.forEach(([x, y, z, width, height, kind, flip, r, g, b], i) => {
      mesh.setMatrixAt(i, M.makeScale(width, height, width).setPosition(x, y, z)); mesh.setColorAt(i, C.setRGB(r, g, b));
      const u = (kind % COLS + e) / COLS, un = (1 - 2 * e) / COLS, v = (ROWS - 1 - Math.floor(kind / COLS) + e * .4) / ROWS, vn = (1 - 1.4 * e) / ROWS;
      cell.set(flip ? [u + un, v, -un, vn] : [u, v, un, vn], i * 4); ax += x; az += z;
    });
    geo.setAttribute('cell', new T.InstancedBufferAttribute(cell, 4));
    mesh.name = 'coast-thicket'; mesh.frustumCulled = false; city.add(mesh); meshes.push([mesh, ax / list.length, az / list.length]);
  }
  document.body.dataset.shonanThicket = count.low + ',' + count.pine;
  // 遠いかたまりは描かない
  return (camera) => { const { x, z } = camera.position; for (const [mesh, a, b] of meshes) mesh.visible = (a - x) ** 2 + (b - z) ** 2 < 900 * 900; };
}
