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

const S = 384, PX = 512, COLS = 8, ROWS = 4;   // S: 絵を描く座標、PX: 1 こまの画素
const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(1)}%,${a})`;

// ---- 黒松 ----
// 防砂林の松。幹は細くうねり、枝は斜め上へ伸び、先の針葉の房が樹冠をすき間少なく覆う。
// bare: 枝が始まる高さ, spread: 樹冠の半幅, bend: 幹のうねり, lean: 傾き, form: 樹冠の形, fork: 二股になる高さ, ivy: つたの高さ
const FORMS = {
  cone: (k) => (1 - k) * 1.05 + .1,
  oval: (k) => Math.sin(Math.PI * Math.min(1, .16 + k * .84)) * .95 + .08,
  broad: (k) => k < .7 ? .62 + k * .5 : (1 - k) * 2.6 + .16,
  ragged: (k) => .5 + .38 * Math.sin(k * 9 + 1) * (1 - k) + (k < .8 ? .15 : -.2),
};
const PINES = [
  { bare: .3, spread: 118, bend: 14, lean: -10, form: 'oval' },
  { bare: .24, spread: 108, bend: 20, lean: 22, form: 'cone' },
  { bare: .38, spread: 126, bend: 26, lean: -30, form: 'broad' },
  { bare: .32, spread: 112, bend: 17, lean: 12, form: 'ragged' },
  { bare: .36, spread: 122, bend: 12, lean: 6, form: 'oval', fork: .42 },
  { bare: .08, spread: 112, bend: 7, lean: -5, form: 'cone' },      // 若木
  { bare: .05, spread: 124, bend: 9, lean: 8, form: 'oval' },       // 若木
  { bare: .42, spread: 114, bend: 30, lean: 34, form: 'broad' },
  { bare: .28, spread: 100, bend: 16, lean: -18, form: 'cone' },
  { bare: .34, spread: 120, bend: 22, lean: 4, form: 'broad', fork: .5 },
  { bare: .3, spread: 108, bend: 18, lean: -6, form: 'ragged', ivy: .5 },
  { bare: .4, spread: 116, bend: 24, lean: 18, form: 'oval', ivy: .36 },
];
function drawPine(g, R, v) {
  const hue = 82 + R() * 12, limbs = [], clumps = [], top0 = 40 + R() * 12;
  const stem = (foot, base, tip, lean, bend, phase) => (k) => [
    foot + lean * k * k + Math.sin(phase + k * 5.4) * bend * Math.sin(Math.PI * Math.min(1, k * 1.1)) * .8, base - (base - tip) * k];
  const stems = [{ at: stem(192 - v.lean * .55, S, top0, v.lean, v.bend, R() * 6), from: v.bare, w: 11, spread: v.spread }];
  if (v.fork) {
    const [x, y] = stems[0].at(v.fork), side = R() < .5 ? -1 : 1;
    stems.push({ at: stem(x, y, top0 + 30 + R() * 26, side * 58, 8, R() * 6), from: .2, w: 7, spread: v.spread * .62 });
  }
  // 葉の塊(枝の先と途中)。z: 奥 0 〜 手前 1
  const clump = (x, y, r, z) => { r = Math.min(r, x - 14, 370 - x); if (r > 9) clumps.push([x, Math.max(y, r * .8 + 13), r, z]); };
  for (const t of stems) {
    for (let i = 1; i <= 26; i++) { const a = t.at((i - 1) / 26), b = t.at(i / 26); limbs.push([a, b, Math.max(1.6, t.w * (1 - .82 * i / 26))]); }
    const n = t === stems[0] ? 17 : 9;
    for (let i = 0; i < n; i++) {
      const k = (i + R() * .8) / n, [x, y] = t.at(t.from + (1 - t.from) * k), side = (i % 2 ? 1 : -1) * (R() < .14 ? -1 : 1);
      const long = Math.max(8, t.spread * FORMS[v.form](k) * (.7 + R() * .4) - 14), rise = .12 + k * .34 + R() * .16;
      const u = Math.max(48, Math.min(336, x + side * long)), w = y - Math.abs(u - x) * rise, m = [x + (u - x) * .55, y - Math.abs(u - x) * rise * .32];
      limbs.push([[x, y], m, 3.4 * (1 - k * .5)], [m, [u, w], 2 * (1 - k * .4)]);
      const r = (25 + R() * 13) * (1.06 - k * .3), z = R();
      clump(u, w - 4, r, z);
      if (long > 34) clump(m[0] + (R() - .5) * 14, m[1] - 7, r * (.85 + R() * .3), z * .8);
      if (long > 70) clump((m[0] + u) / 2 + (R() - .5) * 10, (m[1] + w) / 2 - 9 - R() * 8, r * .9, R());
    }
    const [x, y] = t.at(1); clump(x, y + 8, 23 + R() * 6, .9); clump(x - 13 - R() * 8, y + 24, 25, .6); clump(x + 13 + R() * 8, y + 27, 26, .7);
  }
  const tuft = (x, y, dir, light, size) => {
    g.strokeStyle = hsl(hue - light * 7 + (R() - .5) * 8, 25 + light * 11 + R() * 5, 13 + light * 24 + (R() - .5) * 4); g.lineWidth = .55 + R() * .35;
    g.beginPath();
    for (let i = 0; i < 22; i++) {
      const a = -Math.PI / 2 + dir + (R() - .5) * 2.7, l = size * (.55 + R() * .6), u = x + (R() - .5) * 11, w = y + (R() - .5) * 8;
      g.moveTo(u, w); g.lineTo(u + Math.cos(a) * l, w + Math.sin(a) * l);
    }
    g.stroke();
  };
  const wood = () => { for (const [a, b, w] of limbs) {
    g.strokeStyle = hsl(30, 13, 15); g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
    if (w > 3) { g.strokeStyle = hsl(32, 15, 30); g.lineWidth = w * .3; g.beginPath(); g.moveTo(a[0] - w * .22, a[1]); g.lineTo(b[0] - w * .22, b[1]); g.stroke(); }
  } };
  // 塊ごとに、下の影 → 上の日なたの順に描き、奥から手前へ重ねる。暗い葉は塊の内側だけ(輪郭には出さない)
  const paint = ([x, y, r, z], dim) => {
    const depth = .74 + z * .26;
    for (let i = 0, n = Math.round(r * 2.5); i < n; i++) {
      const q = i / n, a = R() * 6.283, d = Math.sqrt(R()) * (q < .3 ? .66 : 1), X = Math.cos(a) * d, Y = Math.sin(a) * d * .74;
      const lit = q < .3 ? .12 : .3 - Y * .52 + (R() - .5) * .2 + q * .16;
      tuft(x + X * r, y + Y * r, X * .75, Math.max(.06, lit) * depth * dim, 8);
    }
  };
  clumps.sort((a, b) => a[3] - b[3]);
  const back = clumps.filter((q) => q[3] < .42), front = clumps.filter((q) => q[3] >= .42);
  for (const q of back) paint(q, .88);
  wood();
  if (v.ivy) for (let i = 0; i < 420; i++) {
    const k = Math.pow(R(), .8) * v.ivy, [x, y] = stems[0].at(k), w = 5 + 13 * (1 - k / v.ivy) + R() * 5;
    g.fillStyle = hsl(98 + R() * 16, 32, 15 + R() * 19); g.beginPath(); g.ellipse(x + (R() - .5) * 2 * w, y, 3 + R() * 2.4, 2.4 + R() * 2, R() * 3, 0, 6.283); g.fill();
  }
  front.sort((a, b) => a[1] + a[3] * 60 - b[1] - b[3] * 60);
  for (const q of front) paint(q, 1);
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
  ['shrub', (g, R) => { const t = outline(R, .16); mass(g, R, t, { n: 1500, leaf: 7, hue: 97, vary: 18, sat: 32, dark: 12, light: 36 }); }],
  ['shrub', (g, R) => { const t = outline(R, .24, .9); mass(g, R, t, { n: 1700, leaf: 5.4, hue: 92, vary: 18, sat: 34, dark: 14, light: 37 }); shoots(g, R, t, 9, 88, 36); }],
  ['shrub', (g, R) => { const t = outline(R, .3, .84); twigs(g, R, t, 16); mass(g, R, t, { n: 1200, leaf: 8.5, hue: 103, vary: 16, sat: 27, dark: 11, light: 32 }); }],
  ['shrub', (g, R) => { const t = outline(R, .2, .72); mass(g, R, t, { n: 1500, leaf: 5, hue: 80, vary: 20, sat: 33, dark: 16, light: 38 }); dots(g, R, t, 34, hsl(48, 46, 66), 2.6); }],
  ['vine', (g, R) => { const t = outline(R, .34, .92); mass(g, R, t, { n: 1900, leaf: 7.6, hue: 92, vary: 20, sat: 35, dark: 11, light: 41, long: 1.12, droop: 1 }); shoots(g, R, t, 12, 94, 37); }],
  ['vine', (g, R) => { const t = outline(R, .42, .8); twigs(g, R, t, 10); mass(g, R, t, { n: 2000, leaf: 6.8, hue: 86, vary: 22, sat: 34, dark: 11, light: 40, long: 1.15, droop: 1 }); shoots(g, R, t, 16, 84, 38); }],
  ['vine', (g, R) => { const t = outline(R, .25, .62); mass(g, R, t, { n: 1900, leaf: 6.4, hue: 98, vary: 20, sat: 32, dark: 11, light: 37, long: 1.1, droop: 1 }); shoots(g, R, t, 7, 100, 34); }],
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
  ['scrub', (g, R) => { const t = outline(R, .38, .94); twigs(g, R, t, 34, 6); mass(g, R, (x) => t(x) * .82, { n: 900, leaf: 7, hue: 100, vary: 18, sat: 26, dark: 11, light: 32 }); shoots(g, R, t, 6, 104, 32); }],
  ['mat', (g, R) => { const t = outline(R, .2, .34); mass(g, R, t, { n: 800, leaf: 6.5, hue: 100, vary: 22, sat: 32, dark: 14, light: 33 }); dots(g, R, t, 14, hsl(336, 34, 62), 2.8); }],
  ['mat', (g, R) => { const t = outline(R, .3, .4); mass(g, R, (x) => t(x) * .7, { n: 380, leaf: 6, hue: 88, vary: 20, sat: 30, dark: 14, light: 28 }); blades(g, R, t, { n: 230, arch: 1.7, width: 2.1, hue: 82, vary: 24, sat: 31, dark: 18, light: 38 }); }],
];
// 松林でない所の木: 赤城山などと同じ木の絵(sheet、6 種類)を土台に、陰影と細かい葉を足す。
// 後ろの 6 こまは、2 本を重ねて樹形を変えたもの。
function drawBroadleaf(g, R, i, sheet) {
  const one = (k, x, y, w, h) => { const c = sheet.height; g.drawImage(sheet, k * c + 3, 0, c - 6, c, x, y, w, h); };
  if (i < 6) one(i, 8, 6, S - 16, S - 6);
  else { const a = [3, 0, 5, 4, 1, 3][i - 6], b = [5, 3, 1, 0, 4, 2][i - 6], left = i % 2; one(a, left ? 118 : 4, 96, 262, S - 96); one(b, left ? 4 : 92, 16, 288, S - 16); }
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'hsla(84,26%,24%,.46)'; g.fillRect(0, 0, S, S);   // 絵の具のような緑を落ち着かせる
  const top = 10, low = S * .72, shade = g.createLinearGradient(0, top, 0, low);
  shade.addColorStop(0, 'hsla(70,42%,58%,.26)'); shade.addColorStop(.4, 'hsla(80,30%,40%,.04)'); shade.addColorStop(1, 'hsla(110,34%,7%,.52)');
  g.fillStyle = shade; g.fillRect(0, 0, S, low); g.fillStyle = 'hsla(60,14%,10%,.30)'; g.fillRect(0, low, S, S - low);
  g.globalCompositeOperation = 'source-over';
  // 葉の塊を、元の絵の樹冠の中に重ねる(松と同じ描き方)。輪郭もここで不ぞろいになる
  const m = 96, probe = document.createElement('canvas'); probe.width = probe.height = m;
  const c = probe.getContext('2d', { willReadFrequently: true });
  if (i < 6) c.drawImage(sheet, i * sheet.height + 3, 0, sheet.height - 6, sheet.height, 8 * m / S, 6 * m / S, (S - 16) * m / S, (S - 6) * m / S);
  else c.drawImage(g.canvas, (i % COLS) * PX, Math.floor(i / COLS) * PX, PX, PX, 0, 0, m, m);
  const D = c.getImageData(0, 0, m, m).data, solid = (x, y) => { const u = Math.round(x * m / S), v = Math.round(y * m / S); return u >= 0 && v >= 0 && u < m && v < m && D[(v * m + u) * 4 + 3] > 120; };
  const hue = 80 + R() * 14, clumps = [];
  for (let q = 0; q < 900 && clumps.length < 74; q++) {
    const x = 20 + R() * (S - 40), y = 14 + R() * S * .66, r = 15 + R() * 15;
    // 幹や細い枝の上には置かない: まわりも葉の所だけ
    if (solid(x, y) && solid(x - r * .5, y) && solid(x + r * .5, y) && x - r > 8 && x + r < S - 8 && y - r * .8 > 8) clumps.push([x, y, r, R()]);
  }
  clumps.sort((a, b) => b[1] - b[3] * 40 - a[1] + a[3] * 40);
  const highest = Math.min(...clumps.map((q) => q[1])), lowest = Math.max(...clumps.map((q) => q[1]));
  for (const [x, y, r, z] of clumps) {
    const high = 1 - (y - highest) / Math.max(1, lowest - highest);
    for (let n = Math.round(r * 5.5), q = 0; q < n; q++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * (q < n * .3 ? .7 : 1), X = Math.cos(a) * d, Y = Math.sin(a) * d * .82, size = 1.7 + R() * 2.1;
      const lit = q < n * .3 ? .1 : Math.max(0, Math.min(1, .28 - Y * .42 + high * .34 + (R() - .5) * .34));
      g.fillStyle = hsl(hue - lit * 8 + (R() - .5) * 14, 27 + lit * 9 + R() * 6, 9.5 + lit * 27 + z * 2);
      g.beginPath(); g.ellipse(x + X * r * 1.15, y + Y * r, size * 1.6, size, R() * 3.1, 0, 6.283); g.fill();
    }
  }
}
// 松林でない所の木: 赤城山と同じ、樹種ごとの絵(picture/akagi/trees.webp のます)。ミズナラ・コナラ・カエデ・クリ・サワグルミ
const WOODS = [0, 1, 4, 7, 8, 10, 6, 0, 3, 5, 1, 4];
function drawPhotoTree(g, i, photo) {
  const k = WOODS[i], c = photo.width / 4, wide = i === 7 || i > 9 ? -1 : 1;   // 同じ絵の 2 回目は左右逆
  g.save(); g.translate(S / 2, 0); g.scale(wide, 1); g.drawImage(photo, (k % 4) * c + 2, Math.floor(k / 4) * c + 2, c - 4, c - 3, -S / 2, 4, S, S - 4); g.restore();
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'hsla(122,20%,17%,.42)'; g.fillRect(0, 0, S, S);   // 夏の日差しで黄緑に飛ばないように
  const shade = g.createLinearGradient(0, S * .3, 0, S);   // 下ほど暗く(藪に沈む)
  shade.addColorStop(0, 'hsla(90,30%,8%,0)'); shade.addColorStop(1, 'hsla(90,30%,8%,.42)'); g.fillStyle = shade; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
}
export function thicketAtlas(seeded, sheet = null, photo = null) {
  const canvas = document.createElement('canvas'); canvas.width = PX * COLS; canvas.height = PX * ROWS;
  const g = canvas.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < COLS * ROWS; i++) {
    const R = seeded(1909 + i * 97);
    g.save(); g.scale(PX / S, PX / S); g.translate((i % COLS) * S, Math.floor(i / COLS) * S); g.beginPath(); g.rect(5, 5, S - 10, S - 5); g.clip();
    if (i < PINES.length) { if (photo) drawPhotoTree(g, i, photo); else if (sheet) drawBroadleaf(g, R, i, sheet); else drawPine(g, R, PINES[i]); } else { THICKET[i - PINES.length][1](g, R); foot(g, R); }
    g.restore();
  }
  return canvas;
}

// ---- 植える ----
const KIND = {}; THICKET.forEach(([name], i) => (KIND[name] ??= []).push(PINES.length + i));
// 植生ごとの [高さの下限, 上限, 幅の下限, 上限](m)
const SIZE = { shrub: [1.5, 3.2, 3, 5.6], vine: [1.9, 3.9, 3.8, 7], sasa: [1.1, 2.2, 2.4, 4.2], grass: [.9, 1.9, 1.8, 3.4], weed: [.9, 2, 1.6, 3], scrub: [1.6, 3.3, 2.6, 4.8], mat: [1.6, 2.9, 2.8, 5] };
// 走る間に景色が変わるよう、10〜40 m ごとに植生の組み合わせを替える。[植生, 割合] と松の密度。front: いちばん手前の草
const PLOTS = [
  { mix: [['vine', 7], ['shrub', 3]], front: [['grass', 3], ['weed', 2], ['mat', 1]], pine: 1 },
  { mix: [['vine', 5], ['scrub', 2], ['shrub', 2]], front: [['mat', 3], ['vine', 1], ['grass', 1]], pine: 1.15 },
  { mix: [['shrub', 6], ['vine', 2], ['weed', 1]], front: [['grass', 3], ['sasa', 2]], pine: .9 },
  { mix: [['sasa', 5], ['vine', 2], ['shrub', 2]], front: [['sasa', 4], ['weed', 1]], pine: 1.2 },
  { mix: [['weed', 3], ['mat', 3], ['vine', 1]], front: [['grass', 4], ['mat', 2]], pine: 1.25 },   // 低い下草だけ。松の幹が見える
  { mix: [['scrub', 4], ['vine', 3], ['sasa', 1], ['grass', 1]], front: [['weed', 3], ['grass', 2]], pine: .85 },
  { mix: [['shrub', 3], ['vine', 3], ['sasa', 1], ['weed', 1], ['scrub', 1]], front: [['grass', 1], ['weed', 1], ['mat', 1], ['shrub', 1]], pine: 1.05 },
];
const pick = (list, r) => { let s = 0; for (const [, w] of list) s += w; r *= s; for (const [k, w] of list) if ((r -= w) < 0) return k; return list[0][0]; };

// 指定の範囲に入る林(頂点の半分以上)
export const coastWoods = (woods) => new Set((woods || []).filter((w) => w.o.filter(([x, z]) => inArea(x, z)).length * 2 >= w.o.length));

// 歩道の外がこの藪の所か(車道と歩道の間の柵を途切れさせない所)。nx, nz: 車道から外への向き
export function thicketBeside(woods, pointIn) {
  const list = [...woods].map((w) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of w.o) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return { o: w.o, a, b, c, d }; });
  return (x, z, nx, nz) => [3, 5, 7, 9, 12].some((k) => { const X = x + nx * k, Z = z + nz * k; return list.some((w) => X > w.a && X < w.c && Z > w.b && Z < w.d && pointIn(w.o, X, Z)); });
}

function material(map) {
  const mat = new T.MeshLambertMaterial({ map, alphaTest: .42, side: T.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    // 板は「樹冠の四角 + 細い幹の四角」。shape: x 境目の高さ、y 幹の半幅。何もない幹の横を描かない
    sh.vertexShader = 'attribute vec4 cell; attribute vec2 shape;\n vec2 board(vec3 p){ return vec2(p.z > 1.5 ? sign(p.x) * shape.y : p.x, p.z == 1. || p.z == 3. ? shape.x : p.y); }\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = cell.xy + (board(position) + vec2(.5, 0.)) * cell.zw;')
      .replace('#include <project_vertex>', `
        vec4 bbC = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float bbW = length(instanceMatrix[0].xyz), bbH = length(instanceMatrix[1].xyz);
        vec3 bbR = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * vec3(1.0, 0.0, 1.0) + vec3(1e-5, 0.0, 0.0));
        vec2 bd = board(position); vec4 mvPosition = viewMatrix * vec4(bbC.xyz + bbR * bd.x * bbW + vec3(0.0, bd.y * bbH, 0.0), 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return mat;
}

// ---- 金網(黒、高さ 1.8 m) ----
// 道路に面した林の縁の FENCE_IN m 内側に立てる。網は半透明の絵なので、遠くでは黒っぽく透けて見える。
const FENCE_IN = .5, FENCE_H = 1.8, POST = 2;
function meshTexture() {
  const c = document.createElement('canvas'), n = 256, k = 4; c.width = c.height = n;   // 0.24 m 四方に、ひし形 4 つ
  const g = c.getContext('2d'); g.strokeStyle = '#000'; g.lineWidth = 8;
  for (let i = -k; i <= k * 2; i++) { const x = i * n / k; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + n, n); g.moveTo(x + n, 0); g.lineTo(x, n); g.stroke(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
function plantFence(woods, city, h) {
  const { onRoad, blocked, onRail, ground, pointIn } = h, tiles = new Map(); let length = 0;
  const net = new T.MeshLambertMaterial({ color: 0x15181a, map: meshTexture(), transparent: true, depthWrite: false, side: T.DoubleSide });
  const steel = new T.MeshLambertMaterial({ color: 0x24282b, side: T.DoubleSide });
  const list = [...woods];
  const tile = (x, z) => { const k = Math.floor(x / 160) + ',' + Math.floor(z / 160); if (!tiles.has(k)) tiles.set(k, { net: [[], [], []], steel: [[], [], []], x, z }); return tiles.get(k); };
  const quad = ([P, N, U], a, b, c, d, n, u) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...[a, b, c, d][i]); N.push(...n); U.push(...u[i]); } };
  const flat = [[0, 0], [0, 0], [0, 0], [0, 0]], up = [0, 1, 0];
  for (const w of list) {
    let o = w.o; const last = o.at(-1); if (Math.hypot(last[0] - o[0][0], last[1] - o[0][1]) < .01) o = o.slice(0, -1);
    let area = 0; o.forEach(([x, z], i) => { const [a, b] = o[(i + 1) % o.length]; area += x * b - z * a; });
    const inward = area > 0 ? 1 : -1, N = o.length;
    const normal = o.map(([x, z], i) => { const [a, b] = o[(i + 1) % N], l = Math.hypot(a - x, b - z) || 1; return [-(b - z) / l * inward, (a - x) / l * inward]; });
    const line = o.map(([x, z], i) => { const p = normal[(i + N - 1) % N], q = normal[i], d = Math.max(.35, 1 + p[0] * q[0] + p[1] * q[1]); return [x + (p[0] + q[0]) / d * FENCE_IN, z + (p[1] + q[1]) / d * FENCE_IN]; });
    let walked = 0, nextPost = 0;
    for (let i = 0; i < N; i++) {
      const [x, z] = line[i], [u, v] = line[(i + 1) % N], len = Math.hypot(u - x, v - z), [nx, nz] = normal[i];
      if (len < .05) continue;
      const dx = (u - x) / len, dz = (v - z) / len, parts = Math.max(1, Math.round(len / POST));
      for (let j = 0; j < parts; j++) {
        const s0 = len * j / parts, s1 = len * (j + 1) / parts, m = (s0 + s1) / 2, mx = x + dx * m, mz = z + dz * m;
        // 外側のすぐ近くに道路(歩道をふくむ)があり、となりの林の中でない所だけ
        let road = false; for (let d = 1; d <= 9 && !road; d += 1) road = onRoad(mx - nx * d, mz - nz * d);
        if (!road || list.some((q) => q !== w && pointIn(q.o, mx - nx * 1.2, mz - nz * 1.2))) { walked += s1 - s0; nextPost = walked; continue; }
        if ([s0, m, s1].some((s) => onRoad(x + dx * s, z + dz * s) || onRail?.(x + dx * s, z + dz * s, 1) || blocked.hitsBuilding?.(x + dx * s, z + dz * s, .2))) { walked += s1 - s0; nextPost = walked; continue; }
        const a = [x + dx * s0, z + dz * s0], b = [x + dx * s1, z + dz * s1], ya = ground(...a), yb = ground(...b), t = tile(mx, mz);
        const u0 = walked / .24, u1 = (walked + s1 - s0) / .24, V = FENCE_H / .24;
        quad(t.net, [a[0], ya + .04, a[1]], [b[0], yb + .04, b[1]], [b[0], yb + FENCE_H, b[1]], [a[0], ya + FENCE_H, a[1]], up, [[u0, 0], [u1, 0], [u1, V], [u0, V]]);
        // 上下の横棒
        for (const y of [.05, FENCE_H]) quad(t.steel, [a[0], ya + y - .025, a[1]], [b[0], yb + y - .025, b[1]], [b[0], yb + y + .02, b[1]], [a[0], ya + y + .02, a[1]], up, flat);
        const post = (q, y) => { for (const [ex, ez] of [[dx, dz], [nx, nz]]) quad(t.steel, [q[0] - ex * .03, y - .1, q[1] - ez * .03], [q[0] + ex * .03, y - .1, q[1] + ez * .03], [q[0] + ex * .03, y + FENCE_H + .06, q[1] + ez * .03], [q[0] - ex * .03, y + FENCE_H + .06, q[1] - ez * .03], up, flat); };
        if (walked >= nextPost - 1e-6) { post(a, ya); nextPost = walked + POST * .75; }
        walked += s1 - s0; length += s1 - s0;
      }
    }
  }
  for (const t of tiles.values()) for (const [name, mat] of [['net', net], ['steel', steel]]) {
    const [P, N, U] = t[name], geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    const mesh = new T.Mesh(geo, mat); mesh.name = 'coast-fence'; mesh.userData.range = name; mesh.matrixAutoUpdate = false; if (name === 'net') mesh.renderOrder = 2; city.add(mesh);
  }
  document.body.dataset.shonanFence = length.toFixed(0);
}

// 植え方。coast: 国道134号の松林(金網つき)。grove: それ以外の林(赤城山と同じ木。高さは元の約 0.7 倍)
const STYLES = {
  coast: { fence: true, low: 1, inset: FENCE_IN, rows: [[3.4, 6.5, .11, 5, 10], [6, 11, .125, 8.5, 12.2], [11, 17, .025, 10, 13.2]] },
  grove: { fence: false, low: .8, inset: .15, rows: [[2.6, 5.4, .13, 5, 7.8], [5, 10, .12, 7.2, 10], [10, 15, .025, 8.4, 11.2]] },
};
export function plantThicket(woods, city, h, styleName = 'coast') {
  const style = STYLES[styleName], grove = styleName === 'grove';
  const { seeded, inPoly, onRoad, blocked, onRail, ground } = h;
  const tiles = new Map(), count = { pine: 0, low: 0 };
  function put(w, x, z, kind, width, height, R, deep) {
    if (!inPoly(w.o, w.h || [], x, z)) return false;
    const r = width * (kind < PINES.length ? .2 : .3);
    if (onRoad(x, z) || onRoad(x + r, z) || onRoad(x - r, z) || onRoad(x, z + r) || onRoad(x, z - r)) return false;
    if (onRail?.(x, z, width * .45) || blocked.hitsBuilding?.(x, z, r)) return false;
    const key = Math.floor(x / 160) + ',' + Math.floor(z / 160) + (kind < PINES.length ? w.t ? ',island' : ',pines' : ',thicket');
    if (!tiles.has(key)) tiles.set(key, []);
    // 色: 明るさに加えて、黄み・青みにも振る
    const l = (.8 + R() * .34) * (1 - deep * .15), warm = (R() - .5) * (kind < PINES.length ? .1 : .18);
    tiles.get(key).push([x, ground(x, z) - .06 - (kind < PINES.length ? .1 : 0), z, width, height, kind, R() < .5, l * (1 + warm), l, l * (1 - warm * .9)]);
    count[kind < PINES.length ? 'pine' : 'low']++;
    return true;
  }
  for (const w of woods) {
    const o = w.o, R = seeded(Math.round(o[0][0] * 7 + o[0][1] * 11));
    let area = 0; o.forEach(([x, z], i) => { const [a, b] = o[(i + 1) % o.length]; area += x * b - z * a; });
    const inward = area > 0 ? 1 : -1;
    let plot = PLOTS[Math.floor(R() * PLOTS.length)], left = 8 + R() * 26, next = 0, gap = 0, seen = 0;
    const trunks = [];
    for (let i = 0; i < o.length; i++) {
      const [x, z] = o[i], [u, v] = o[(i + 1) % o.length], len = Math.hypot(u - x, v - z);
      if (len < .05) continue;
      const dx = (u - x) / len, dz = (v - z) / len, nx = -dz * inward, nz = dx * inward;
      const at = (s, d) => [x + dx * s + nx * d, z + dz * s + nz * d];
      for (let s = next; s < len; s += .5) {
        next = s + .5 - len;
        if ((left -= .5) < 0) { plot = PLOTS[Math.floor(R() * PLOTS.length)]; left = 9 + Math.pow(R(), 1.6) * 34; }
        // 道路から見える縁(外へ 30 m 以内に道路)は厚く。砂浜・空き地など、ほかの開けた所に面した縁は薄く。
        // となりの林と接する縁と、林の内側には植えない
        if ((gap -= .5) < 0) {
          gap = 3; seen = 0; for (let d = 1; d <= 30 && !seen; d += 2) if (onRoad(...at(s, -d))) seen = 1;
          if (!seen && ![...woods].some((q) => q !== w && h.pointIn(q.o, ...at(s, -1.5)))) seen = .3;
        }
        if (!seen) continue;
        // 低い所: 手前ほど低く、奥ほど高い藪を 4 列。並ばないよう前後左右にずらす
        for (const [d0, d1, chance, tall] of [[.4, 1.7, .3, .55], [1.5, 3.4, .28, .85], [3.2, 6, .2, 1.12]]) {
          if (R() > chance * seen) continue;
          const name = pick(d0 < 1 ? plot.front : plot.mix, R()), list = KIND[name], q = SIZE[name], k = R();
          const height = (q[0] + (q[1] - q[0]) * k) * tall * (.8 + R() * .4) * style.low, width = (q[2] + (q[3] - q[2]) * (k * .5 + R() * .5)) * (.72 + tall * .28) * (.4 + .6 * style.low);
          put(w, ...at(s + (R() - .5) * 1.6, style.inset + Math.max(width * (grove ? .3 : .44), d0 + (d1 - d0) * R())), list[Math.floor(R() * list.length)], width, height, R, d1 / 9);
        }
        // 金網の外の足元に、小さい雑草をまばらに
        if (style.fence && R() < .06 * (seen === 1)) put(w, ...at(s, FENCE_IN * .4), KIND[R() < .5 ? 'grass' : 'mat'][Math.floor(R() * 2)], .6 + R() * .7, .4 + R() * .45, R, 0);
        // 林のふち: 歩道・道との境目が一直線に見えないように、短い草を不ぞろいに
        if (grove && R() < .34 * (seen === 1)) put(w, ...at(s + R() * .4, .10 + R() * .45), KIND[R() < .75 ? 'grass' : 'mat'][Math.floor(R() * 2)], .6 + R() * .9, .28 + R() * .42, R, 0);
        // 高い所: 松。手前は若木と低い松、奥に大きい松。かたまりと切れ目を作る
        for (const [d0, d1, chance, low, high] of style.rows) {
          if (R() > chance * plot.pine * (seen === 1 ? 1 : .5)) continue;
          const depth = d0 + (d1 - d0) * R(), [px, pz] = at(s, depth);
          if (trunks.some(([a, b, g]) => (a - px) ** 2 + (b - pz) ** 2 < g * g)) continue;
          const height = (low + (high - low) * R()) * (R() < .05 && !grove ? 1.2 : 1), young = !grove && (height < 6.4 || R() < .07);
          const kind = grove ? Math.floor(R() * PINES.length) : young ? 5 + Math.floor(R() * 2) : [0, 1, 2, 3, 4, 7, 8, 9, 10, 11][Math.floor(R() * 10)];
          const width = height * (grove ? (kind === 2 ? .8 : .98) + R() * .34 : young ? .8 + R() * .3 : .86 + R() * .36);
          if (put(w, px, pz, kind, width, height, R, Math.min(1.3, depth / 18))) trunks.push([px, pz, 1.5 + R() * 1.6]);
        }
      }
      if (next < 0) next = 0;
    }
    if (w.t) {   // 江の島: 斜面の林は遠くから中まで見えるので、内側にも植える
      const xs = o.map((p) => p[0]), zs = o.map((p) => p[1]), x1 = Math.max(...xs), z1 = Math.max(...zs);
      for (let x = Math.min(...xs) + 2; x < x1; x += 7.4) for (let z = Math.min(...zs) + 2; z < z1; z += 7.4) {
        const px = x + (R() - .5) * 5, pz = z + (R() - .5) * 5, height = 7.2 + R() * 3.6;
        if (trunks.some(([a, b]) => (a - px) ** 2 + (b - pz) ** 2 < 9)) continue;
        put(w, px, pz, Math.floor(R() * PINES.length), height * (1.05 + R() * .4), height, R, .5);
      }
    }
  }
  const sheet = thicketAtlas(seeded, grove && !h.photo ? h.trees().image : null, grove ? h.photo : null);
  // こまごとの、絵のある範囲 [横の半幅, 下, 上](0..1)。板をこの大きさに切り詰めて、余白を描かない
  const probe = document.createElement('canvas'), m = 64; probe.width = m * COLS; probe.height = m * ROWS; const pc = probe.getContext('2d', { willReadFrequently: true }); pc.drawImage(sheet, 0, 0, probe.width, probe.height);
  const pd = pc.getImageData(0, 0, probe.width, probe.height).data;
  const frames = Array.from({ length: COLS * ROWS }, (_, k) => {
    let half = 0, low = 1, high = 0; const cx = (k % COLS) * m, cy = Math.floor(k / COLS) * m;
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) if (pd[((cy + y) * probe.width + cx + x) * 4 + 3] > 12) { half = Math.max(half, Math.abs(x + .5 - m / 2) / m); low = Math.min(low, 1 - (y + 1) / m); high = Math.max(high, 1 - y / m); }
    half = Math.min(.5, half + 1.5 / m); low = Math.max(0, low - 1 / m); high = Math.min(1, high + 1 / m);
    // 下から見て、絵が細い(中心から .2 以内)うちは幹
    let cut = 0;
    if (k < PINES.length) for (let y = m - 1; y >= 0; y--) { let wide = 0; for (let x = 0; x < m; x++) if (pd[((cy + y) * probe.width + cx + x) * 4 + 3] > 12) wide = Math.max(wide, Math.abs(x + .5 - m / 2) / m); if (wide > .2) break; cut = 1 - (y + 2) / m; }
    return [half, low, high, Math.max(0, (cut - low) / (high - low)), Math.min(.5, .5 * .225 / half)];
  });
  const map = new T.CanvasTexture(sheet); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const mat = material(map), M = new T.Matrix4(), C = new T.Color();
  for (const [key, list] of tiles) {
    // 1 枚の板。下端が原点
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 1, .5, 0, 1, .5, 1, 0, -.5, 1, 0, -.5, 0, 2, .5, 0, 2, .5, 0, 3, -.5, 0, 3], 3));   // z は印(1 境目、2 幹の下、3 幹の上)
    geo.setAttribute('normal', new T.Float32BufferAttribute(new Array(8).fill([0, 1, 0]).flat(), 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Array(16).fill(0), 2)); geo.setIndex(key.endsWith(',thicket') ? [0, 1, 2, 0, 2, 3] : [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const cell = new Float32Array(list.length * 4), shape = new Float32Array(list.length * 2), mesh = new T.InstancedMesh(geo, mat, list.length), e = 3 / S;
    list.forEach(([x, y, z, width, height, kind, flip, r, g, b], i) => {
      const [half, low, high, cut, trunk] = frames[kind]; shape[i * 2] = cut; shape[i * 2 + 1] = trunk;
      mesh.setMatrixAt(i, M.makeScale(width * half * 2, height * (high - low), width).setPosition(x, y + height * low, z)); mesh.setColorAt(i, C.setRGB(r, g, b));
      const u = (kind % COLS + Math.max(e, .5 - half)) / COLS, un = (Math.min(1 - 2 * e, half * 2)) / COLS, v = (ROWS - 1 - Math.floor(kind / COLS) + Math.max(e * .4, low)) / ROWS, vn = (Math.min(1 - e, high) - Math.max(e * .4, low)) / ROWS;
      cell.set(flip ? [u + un, v, -un, vn] : [u, v, un, vn], i * 4);
    });
    geo.setAttribute('cell', new T.InstancedBufferAttribute(cell, 4)); geo.setAttribute('shape', new T.InstancedBufferAttribute(shape, 2));
    mesh.name = 'coast-thicket'; mesh.userData.range = key.split(',')[2]; city.add(mesh);
  }
  if (style.fence) plantFence(woods, city, h);
  document.body.dataset[grove ? 'shonanGrove' : 'shonanThicket'] = count.low + ',' + count.pine;
}

// 中央分離帯の植え込み: のっぺりした箱に、刈りこんだ葉のむらを付ける(形・色・位置はそのまま)
export function leafyHedges(city, seeded) {
  const n = 256, c = document.createElement('canvas'), R = seeded(4401); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#6c6c6c'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { const x = R() * n, y = R() * n, r = 2.2 + R() * 3.4, a = R() * 3, l = Math.round(70 + i / 2600 * 110 + R() * 60); g.fillStyle = `rgb(${l},${l},${Math.round(l * .92)})`; for (const u of [-n, 0, n]) for (const v of [-n, 0, n]) if (x + u > -9 && x + u < n + 9 && y + v > -9 && y + v < n + 9) { g.beginPath(); g.ellipse(x + u, y + v, r * 1.5, r * .8, a, 0, 6.283); g.fill(); } }
  const leaf = new T.CanvasTexture(c); leaf.wrapS = leaf.wrapT = T.RepeatWrapping; leaf.anisotropy = 4;
  city.traverse((m) => {
    if (m.name !== 'median-hedges') return;
    m.material.onBeforeCompile = (sh) => {
      sh.uniforms.leaf = { value: leaf };
      sh.vertexShader = 'varying vec2 leafAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nleafAt = (abs(normal.y) > .5 ? position.xz : vec2(position.x * abs(normal.z) + position.z * abs(normal.x), position.y)) * .62;');
      sh.fragmentShader = 'varying vec2 leafAt; uniform sampler2D leaf;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .30 + 1.35 * texture2D(leaf, leafAt).r;');
    };
    m.material.customProgramCacheKey = () => 'leafy-hedge'; m.material.needsUpdate = true;
  });
}
