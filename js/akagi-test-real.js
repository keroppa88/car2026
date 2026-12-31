// 赤城山の実写風(real-looks.js の touge)で使う部品。道・ガードレール・木の位置や形は akagi-map.js のまま、表面と描く範囲だけを変える。
//   地面・道・斜面・ガードレールの表面 / 木(従来の 2D の木。近い所だけ、手前から順に 1 回で描く)/ 道の両端の先 / 地面の区画分け(見える所だけ描く)
// 絵は tools/akagi/make_real_textures.py で作る。
import * as THREE from '../lib/three.module.js';
import { loadArt, assignSpecies, unlike, tally, hash, CELL_GLSL } from './tree-art.js?v=4';
import { lighten } from './akagi-lighten.js?v=1';

const DAY_RANGE = 430, NIGHT_RANGE = 170;       // 木を描く距離 m(昼, 夜)
const TREE_SIZE = 1.0;                           // 木の大きさ(もとの高さに対して)
const BELT = 36;                                // 木を生やすのは道のふちからこの距離まで m。その先は山肌の模様に任せる(利用者の指示)
let TILE = 36;                                  // 地面の 1 区画(6m 升目の数)

// 木の絵: 0・1・5・11 ミズナラ, 4 コナラ, 6 クリ, 3・7・8・10 カエデ, 2・9 シラカンバ, 12・13 低木, 14・15 ササ
let art = null;
export const treeArt = loadArt('picture/akagi/trees.webp?v=11').then((a) => (art = a));

// 樹種の並べ方: ミズナラが主役(赤城山ではブナ林がほとんど発達しない)。標高の低い所・南と西向きの斜面にコナラとクリ、林のふちにカエデ。枝だけが突き出て目立つ絵は使わない(利用者の指示)。木の位置と高さは変えない
// 駐車場の金網のきわの木: 低い枝が金網を越えて駐車場へ出ないようにする(上から張り出すのはよい: 利用者の指示)。
// 絵を少し小さくする(0.8 まで)→ 低い枝の少ない絵に替える → それでも出る分だけ外へずらす
// SPREAD: ますごとの、根元から高さ LEVEL(木の高さに対する割合)までの、枝の張り出し(ますの幅 = 1)
const LEVEL = [.05, .10, .15, .20, .25, .30, .35, .40, .50], SPREAD = [
  [.03, .03, .03, .03, .04, .34, .38, .43, .48], [.02, .03, .04, .11, .16, .25, .25, .37, .37], [.02, .02, .02, .02, .17, .20, .25, .25, .29], [.02, .02, .03, .05, .23, .36, .37, .43, .46],
  [.03, .03, .03, .03, .04, .34, .38, .43, .48], [.03, .03, .03, .18, .45, .45, .45, .45, .47], [.05, .05, .05, .36, .41, .41, .48, .48, .49], [.02, .02, .03, .03, .26, .43, .49, .49, .49],
  [.02, .02, .02, .03, .29, .32, .32, .32, .40], [.03, .04, .04, .05, .21, .30, .30, .39, .46], [.03, .03, .04, .34, .36, .40, .46, .49, .49], [.02, .02, .02, .16, .31, .31, .37, .37, .41]];
function keepBehindFence(course, all, scenery, box) {
  const net = scenery.children.find((o) => o.name === 'akagi-parking-fence'); if (!net) return;
  const p = net.geometry.attributes.position, lines = []; for (let i = 0; i < p.count; i += 6) lines.push([p.getX(i), p.getZ(i), p.getX(i + 1), p.getZ(i + 1), p.getY(i)]);
  const lots = course.source.parkings || [], inside = (x, z) => lots.some((P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [u, v] = P[j]; if ((b > z) !== (v > z) && x < (u - a) * (z - b) / (v - b) + a) c = !c; } return c; });
  const low = (kind, f) => { const k = LEVEL.findIndex((q) => q >= f); return SPREAD[kind][k < 0 ? 8 : k]; };
  let changed = 0;
  for (const t of all) {
    let d = 1e9, y = 0, nx = 0, nz = 0;
    for (const [a, b, u, v, h] of lines) { if (Math.abs(a - t.x) > 20 || Math.abs(b - t.z) > 20) continue; const dx = u - a, dz = v - b, s = Math.max(0, Math.min(1, ((t.x - a) * dx + (t.z - b) * dz) / (dx * dx + dz * dz || 1))), x = t.x - a - dx * s, z = t.z - b - dz * s, q = Math.hypot(x, z); if (q < d) { d = q; y = h; nx = x / (q || 1); nz = z / (q || 1); } }
    if (d > 12 || inside(t.x, t.z)) continue;
    const mine = Math.floor(t.kind), over = (kind, k) => {   // 金網から出る長さ m: 高さ 3 m までの枝は 0.2 m まで、上の枝は 2.5 m まで
      if (t.shrub) return .5 * t.size * k * t.w - d - .1;
      const h = t.h * k, wide = h / box[kind][3] * t.w; return Math.max(low(kind, (y + 3 - t.y) / h) * wide - d - .2, SPREAD[kind][8] * wide - d - 2.5);
    };
    if (over(mine, 1) <= 0) continue; changed++;
    let best = [mine, .8, over(mine, .8)];
    if (t.shrub) best = [mine, .7, over(mine, .7)];
    else { const others = [0, 11, 1, 8, 5, 3, 7].sort((a, b) => hash(t.x + a, t.z, 81) - hash(t.x + b, t.z, 81)); find: for (const k of [.9, .8]) for (const kind of [mine, ...others]) { const o = over(kind, k); if (o < best[2] - .05) best = [kind, k, o]; if (o <= 0) break find; } }
    const [kind, k, out] = best; t.kind = kind + (t.kind % 1); t.h *= k; t.size = t.shrub ? t.size * k : t.h / box[kind][3];
    if (out > 0) { t.x += nx * out; t.z += nz * out; t.y = Math.min(t.y, course.groundHeightAt(t.x, t.z) - .05); }
  }
  // 長い草: 金網を突き抜ける株は生やさない
  const G = course.longGrass; for (let i = G.length - 1; i >= 0; i--) {
    const [x, , z, h] = G[i]; if (h < .3) continue;
    if (lines.some(([a, b, u, v]) => { if (Math.abs(a - x) > 4 || Math.abs(b - z) > 4) return false; const dx = u - a, dz = v - b, k = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a + dx * k - x, b + dz * k - z) < h * .75; })) G.splice(i, 1);
  }
  document.body.dataset.akagiFenceTrees = changed;
}
function plantSpecies(course, all) {
  const { route, tangents, roadHalf } = course, step = THREE.MathUtils.smoothstep, H = course.groundHeightAt, used = [], walls = [];
  // ---- シラカンバの群れ ---- コンクリート壁の上に 3 か所だけ、10〜20 本ずつ(利用者の指示)
  for (let i = 12; i < route.length - 12; i += 4) for (const side of [-1, 1]) {
    const p = route[i], n = tangents[i], at = (d) => [p.x + n.x * side * (roadHalf + d), p.z + n.z * side * (roadHalf + d)]; let wall = 0, top = 0;
    for (let d = 3; d < 14; d += 1) { const rise = H(...at(d + 1)) - H(...at(d)); if (rise > 1.5) { wall += rise; top = d + 1; } }
    if (wall > 3 && wall < 11) { const [x, z] = at(top + 6); walls.push({ x, z, foot: p.y + wall * .6, s: hash(i, side, 4) }); }
  }
  walls.sort((a, b) => b.s - a.s);
  for (const s of walls) {
    if (used.length >= 3) break; if (used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 500)) continue;
    const want = 12 + Math.floor(hash(s.x, s.z, 6) * 9), near = all.filter((t) => t.y > s.foot && Math.abs(t.x - s.x) < 20 && Math.abs(t.z - s.z) < 20).map((t) => [Math.hypot(t.x - s.x, t.z - s.z), t]).filter(([d]) => d < 20).sort((a, b) => a[0] - b[0]).slice(0, want); if (near.length < 12) continue;
    used.push(s); for (const [, t] of near) { t.kindOf = 'シラカンバ'; t.kind = (hash(t.x, t.z, 7) < .5 ? 9 : 2) + (hash(t.x, t.z, 8) < .5 ? .5 : 0); }
  }
  for (const t of all) { const y = H(t.x, t.z), gx = (H(t.x + 6, t.z) - y) / 6, gz = (H(t.x, t.z + 6) - y) / 6, l = Math.hypot(gx, gz) + 1e-3; t.alt = t.y + course.baseHeight; t.warm = Math.max(0, -gz / l, gx / l) * step(l, .05, .25); }   // x = 東, z = 南。warm: 南・西向き
  assignSpecies(all, [
    { name: 'ミズナラ', share: .67, cells: [[0, .44], [11, .20], [5, .18], [1, .18]] },
    { name: 'コナラ', share: .14, cells: [[4, 1]], fit: (t) => (1 - step(t.alt, 1080, 1230)) * (.5 + t.warm) + .03 },
    { name: 'クリ', share: .05, cells: [[6, 1]], fit: (t) => (1 - step(t.alt, 1060, 1200)) * (.4 + t.warm) + .02 },
    { name: 'カエデ', share: .14, cells: [[7, 1], [8, 1], [10, 1], [3, 1]], fit: (t) => .35 + (1 - t.deep) },
  ]);
  // 巨木(幹の太いミズナラの絵)は使わない。幹が見える道ぎわでは、同じ絵を並べない(利用者の指示)。0 と 4 は色ちがいの同じ形。幹が太めのクリ(6)は、道のすぐわきには立てない
  unlike(all.filter((t) => t.kindOf !== 'シラカンバ'), { cells: [0, 1, 3, 4, 5, 6, 7, 8, 10, 11], twins: [[0, 4]], away: (t) => t.off, edge: 14, apart: 28, thick: [6] });
  for (const t of all) if (t.kindOf !== 'シラカンバ') t.w = .90 + hash(t.x, t.z, 18) * .2;
  document.body.dataset.akagiSpecies = JSON.stringify({ ...tally(all), 群れ: used.map((u) => [Math.round(u.x), Math.round(u.z)]) });
}

export function dressAkagi(course, scene, sun) {
  const { route, routeS, tangents, ground, group, scenery, roadHalf } = course, n = route.length;
  TILE = course.isAkagi ? 36 : 60;   // 広いコースは区画を大きくして、描く回数を減らす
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
#ifdef BANK
        g = mix(g, vec3(.078, .068, .045), (1. - smoothstep(.0, .42, vExtra.z + (tuft - .5) * .55)) * .45);   // 道ぎわは土がのぞく
#endif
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
      float rim = smoothstep(H - .05, H + .95, x + (mid - .5) * .7); c = mix(c, mix(vec3(.066, .052, .032), vec3(.050, .062, .024), big) * mix(.5, 1.5, texture2D(akA, w / 3.1).b), rim * mix(.15, .62, vExtra.z));   // 路肩にたまった落ち葉と土
      // 草地とのさかい目: まっすぐ切らず、土をはさんで草の色へぼかす。ところどころ草が路肩へはみ出す。vExtra.z: となりが草地(1)か、舗装(0)か
      float into = x - H; if (into > .02 && vExtra.z > .01) {
        float a1 = texture2D(akB, w / 4.3).b - .5, a2 = texture2D(akA, w.yx / 2.1).b - .5, reach = texture2D(akB, w / 19.).b;   // こまかい乱れと、大きなはみ出し
        float fringe = .90 - (.16 + .62 * smoothstep(.50, .74, reach)) * vExtra.z + a1 * .34 + a2 * .22, soil = smoothstep(fringe - .34, fringe + .02, into) * vExtra.z, turf = smoothstep(fringe - .07, fringe + .11, into) * vExtra.z;
        float m2 = texture2D(akB, w / 23.).b, tuft = texture2D(akB, w / 5.3).g * .5 + texture2D(akA, w / 8.3).b * .5, blade = texture2D(akB, w / 1.9).r * .5 + texture2D(akB, w.yx / 3.3).g * .5;
        vec3 g = mix(vec3(.034, .062, .014), vec3(.074, .098, .026), smoothstep(.25, .80, m2)); g = mix(g, vec3(.128, .116, .050), smoothstep(.52, .84, texture2D(akB, w.yx / 9.7).b) * .55);
        g *= mix(.50, 1.45, tuft) * mix(1., mix(.45, 1.55, blade), 1. - smoothstep(25., 70., d));
        c = mix(mix(c, vec3(.074, .062, .040) * mix(.6, 1.4, blade), soil * .62), g, turf);
      }
      diffuseColor.rgb = c;`,
    lot: `
      vec2 w = vAt.xz; float d = length(vViewPosition), big = texture2D(akB, w / 33.).b, mid = texture2D(akB, w.yx / 7.7).b, grit = mix(texture2D(akB, w / 1.9).r, .5, smoothstep(18., 60., d));
      vec3 c = vec3(.128, .127, .122) * mix(.72, 1.26, grit) * mix(.76, 1.20, big) * mix(.88, 1.10, mid);
      c *= 1. - .34 * smoothstep(.70, .84, mid * .5 + big * .5) ;
      diffuseColor.rgb = c;`,
    // 脇道: 駐車場と同じ明るい舗装。vExtra.x: 中心からの横の位置(幅 6m), vExtra.y: 本線の舗装のふちからの距離。両わきは土をはさんで草の色へ、始まりは本線の舗装の色へぼかす
    lane: `
      vec2 w = vAt.xz; float d = length(vViewPosition), big = texture2D(akB, w / 33.).b, mid = texture2D(akB, w.yx / 7.7).b, grit = mix(texture2D(akB, w / 1.9).r, .5, smoothstep(18., 60., d));
      vec3 c = vec3(.128, .127, .122) * mix(.72, 1.26, grit) * mix(.76, 1.20, big) * mix(.88, 1.10, mid); c *= 1. - .34 * smoothstep(.70, .84, mid * .5 + big * .5);
      float a1 = texture2D(akB, w / 4.3).b - .5, a2 = texture2D(akA, w.yx / 2.1).b - .5;
      c = mix(vec3(.074, .076, .079) * mix(.70, 1.28, grit), c, smoothstep(.1, 2.2, vExtra.y + a1 * 1.6 + a2 * .8));
      float into = abs(vExtra.x) - 3., fringe = a1 * .60 + a2 * .34, soil = smoothstep(fringe - .55, fringe + .05, into), turf = smoothstep(fringe - .10, fringe + .30, into);
      float m2 = texture2D(akB, w / 23.).b, tuft = texture2D(akB, w / 5.3).g * .5 + texture2D(akA, w / 8.3).b * .5, blade = texture2D(akB, w / 1.9).r * .5 + texture2D(akB, w.yx / 3.3).g * .5;
      vec3 g = mix(vec3(.034, .062, .014), vec3(.074, .098, .026), smoothstep(.25, .80, m2)); g = mix(g, vec3(.128, .116, .050), smoothstep(.52, .84, texture2D(akB, w.yx / 9.7).b) * .55);
      g *= mix(.50, 1.45, tuft) * mix(1., mix(.45, 1.55, blade), 1. - smoothstep(25., 70., d));
      c = mix(mix(c, vec3(.074, .062, .040) * mix(.6, 1.4, blade), soil * .70), g, turf);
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
    if (g.userData.band) return true; const p = g.getAttribute('position'); const more = g.userData.fineAt || []; if (p.count !== n * 2 + more.length) return false;
    extra(g, (a, i) => { const f = more[i - n * 2], r = f ? f[0] : i >> 1, q = route[r], t = tangents[r]; a[i * 3] = f ? f[2] : (p.getX(i) - q.x) * t.x + (p.getZ(i) - q.z) * t.z; a[i * 3 + 1] = f ? routeS[r] + (routeS[r + 1] - routeS[r]) * f[1] : routeS[r];
      const side = Math.sign(a[i * 3]), o = roadHalf + 1.7; a[i * 3 + 2] = name === 'GunmaShoulder' && course.softGroundAt(q.x + t.x * side * o, q.z + t.z * side * o) ? 1 : 0; }); return true;
  };
  const surface = (o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.isInstancedMesh && o.name !== 'GunmaGuardrail') return;
    const name = o.material.name;
    if (name === 'GunmaRoad' || name === 'GunmaShoulder') { const band = lanes(o.geometry, name); if (!band) extra(o.geometry, flat(0)); o.material = dress(o.material, o.geometry.userData.side ? 'lane' : band ? 'road' : 'lot'); }
    else if (name === 'GunmaCenterLine' || name === 'GunmaEdgeLine') { extra(o.geometry, flat(0)); o.material = dress(o.material, 'line'); }
    else if (name === 'GunmaGrass' && o.geometry.getAttribute('bank')) o.material = dress(o.material, 'bank');
    else if (name === 'GunmaGrass') { extra(o.geometry, flat(1)); o.material = dress(o.material, 'ground'); }
    else if (name === 'GunmaGuardrail' && o.material.visible !== false) { const h = [0, 0, 1, 0, 1, 1]; extra(o.geometry, o.isInstancedMesh ? flat(-1) : (a, i) => { a[i * 3] = h[i % 6]; }); o.material = dress(o.material, 'rail'); o.material.emissive.setHex(0x0c0c0c); }
    else if (o.name === 'AkagiFarGround') { extra(o.geometry, (a, i) => { a[i * 3] = 1; a[i * 3 + 2] = 999; }); o.material = dress(o.material, 'ground'); o.renderOrder = .6; }
  };
  scenery.traverse((o) => { if (o.name === 'haruna-shade-area') o.visible = false; });   // 模様の木もれ日は使わず、本当の木の影を映す
  smoothBanks(course);
  group.traverse(surface); scenery.traverse(surface);
  scenery.traverse((o) => { if (o.name === 'akagi-roadside') o.renderOrder = .4; });

  scenery.traverse((o) => { if (o.name === 'akagi-grass-tufts') o.material.color.setRGB(...(course.isAkagi ? [.50, .52, .40] : [.50, .42, .30])); });   // 草の株の色を、地面に合わせて落ち着かせる

  // ---- 駐車場の部品は、近い時だけ ----
  const parts = []; { const s = new THREE.Sphere(); for (const o of scenery.children) if (/^akagi-(parking-fence|toilet|himeyuri|shinsaka|vending)/.test(o.name) && o.name !== 'akagi-parking-fence-wall') { new THREE.Box3().setFromObject(o).getBoundingSphere(s); if (o.name === 'akagi-parking-fence-posts') { s.center.set(-1540, 5, 1795); s.radius = 90; } parts.push([o, s.center.x, s.center.z, s.radius]); } }

  // ---- 木 ---- 位置・高さ・本数は今のまま。近い木だけを選び、手前から順に並べて 1 回で描く
  for (const o of course.treesOn) { scenery.remove(o); o.dispose?.(); }
  const exact = new Set(course.treesExact.map(([x, z]) => x + ',' + z));   // 座標で決めた木は、いつも残す
  const all = course.treePts.concat(course.treeFill).filter(([x, , z, , d]) => (d ?? 0) < BELT || exact.has(x + ',' + z)).map(([x, y, z, h, d, wide, deep]) => ({ x, y, z, h: h * TREE_SIZE, wide, w: 1, off: d ?? 0, deep: deep ?? THREE.MathUtils.smoothstep(d ?? 0, 2.5, 8) }));   // deep: 森の奥(0 = 道ぎわ, 1 = 奥)
  let pushed = 0;
  // 絵の種類の選び方と明るさのばらつきも、もとの treeBillboards(osm-city.js)と同じ
  for (const t of all) t.tone = .85 + hash(t.x, t.z, 5) * .2;
  // 道のきわ: 木は少し低め(幹も細くなる)にし、幹がガードレールに重ならない所まで外へずらす(利用者の指示)
  for (const t of all) {
    if (t.off < 6 && t.h > 12) t.h = 12 + (t.h - 12) * .4;
    if (t.off > 3.5) continue; let near = null, reach = 1e9; for (let i = 0; i < n; i++) { const r = (route[i].x - t.x) ** 2 + (route[i].z - t.z) ** 2; if (r < reach) { reach = r; near = i; } }
    const p = route[near], q = tangents[near], side = (t.x - p.x) * q.x + (t.z - p.z) * q.z, short = course.roadHalf + 2.4 - Math.abs(side); if (short <= 0) continue;
    t.x += q.x * Math.sign(side) * short; t.z += q.z * Math.sign(side) * short; t.y = Math.min(t.y, course.groundHeightAt(t.x, t.z)); pushed++;
  }
  plantSpecies(course, all); document.body.dataset.akagiPushed = pushed;
  for (const t of all) { const b = art.box[Math.floor(t.kind)]; t.size = t.h / b[3]; if (t.wide) t.w = Math.max(.62, Math.min(t.w, t.wide / (t.size * (b[1] - b[0])))); }   // size: ますの大きさ(絵の高さが h になるように)
  for (const [x, y, z, h, w, kind, d, gx, gz] of course.undergrowth) all.push({ x, y, z, h, w: 1.12, size: h / art.box[12 + kind][3], gx, gz, shrub: true, kind: 12 + kind + (kind === 2 && hash(x, z, 7) < .5 ? 1 : 0) + (hash(x, z, 8) < .5 ? .5 : 0), tone: (kind === 2 ? .50 : .62) + hash(x, z, 5) * .22, deep: THREE.MathUtils.smoothstep(d, 1.5, 7) * .85 });
  keepBehindFence(course, all, scenery, art.box);
  const leafMap = art.map;
  const shape = { value: 1 };
  const leaf = new THREE.MeshLambertMaterial({ map: leafMap, alphaTest: .5, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (sh) => {
    sh.uniforms.sun = { value: sun }; sh.uniforms.shape = shape; sh.uniforms.box = { value: art.box.map((b) => new THREE.Vector4(...b)) };
    sh.vertexShader = 'attribute vec3 look; uniform vec4 box[16]; uniform vec3 sun; varying float vTone, vDeep; varying vec3 vSun; varying vec2 vPart;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n ' + CELL_GLSL + '   // 4 × 4 ます。小数 .5 は左右逆')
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
  // 木を 64m の升目に分けておき、近くの升だけ見る。手前から順は、1m ごとの箱に入れて並べる(sort より速い)
  const FIELD = 64, field = new Map(); for (const t of all) { const k = Math.floor(t.x / FIELD) * 8192 + Math.floor(t.z / FIELD); let l = field.get(k); if (!l) field.set(k, l = []); l.push(t); }
  const relay = (x, z) => {
    const R = lastRange, pick = [], small = R * .32, W = R < 5000, x1 = Math.floor((x + R) / FIELD), z0 = Math.floor((z - R) / FIELD), z1 = Math.floor((z + R) / FIELD);
    const look = (l) => { for (const t of l) { const u = t.x - x, w = t.z - z, d = Math.sqrt(u * u + w * w); if (d < (t.shrub ? small : R)) { t.d = d; pick.push(t); } } };
    if (W) for (let a = Math.floor((x - R) / FIELD); a <= x1; a++) for (let b = z0; b <= z1; b++) { const l = field.get(a * 8192 + b); if (l) look(l); } else look(all);
    const most = W ? Math.ceil(R) + 1 : 9000, start = new Uint32Array(most + 1); for (const t of pick) start[Math.min(most - 1, t.d | 0) + 1]++; for (let q = 1; q <= most; q++) start[q] += start[q - 1];
    const L = looks.array, m = pick.length;
    for (const t of pick) {   // 遠くの端では小さく(急に出ない)
      const s = t.size * Math.min(1, t.shrub ? .15 + (small - t.d) / 25 : .15 + (R - t.d) / 50), i = start[Math.min(most - 1, t.d | 0)]++, o = i * 16;
      M[o] = s * t.w; M[o + 1] = M[o + 2] = M[o + 3] = M[o + 4] = M[o + 6] = M[o + 7] = M[o + 11] = 0; M[o + 5] = M[o + 10] = s; M[o + 8] = t.gx || 0; M[o + 9] = t.gz || 0; M[o + 12] = t.x; M[o + 13] = t.y; M[o + 14] = t.z; M[o + 15] = 1; L[i * 3] = t.kind; L[i * 3 + 1] = t.tone; L[i * 3 + 2] = t.deep;
    }
    trees.count = m; trees.instanceMatrix.updateRange.offset = looks.updateRange.offset = 0; trees.instanceMatrix.updateRange.count = m * 16; looks.updateRange.count = m * 3; trees.instanceMatrix.needsUpdate = looks.needsUpdate = true;   // 送るのは使う分だけ
  };

  // 道わきの霧など、すける物が重なっても、斜面から画面処理へ渡す日当たり(不透明度)を書き換えない
  let clear = false; const keepAlpha = () => scene.traverse((o) => { const m = o.name === 'MoorGroundFog' && o.material; if (!m) return; clear = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.needsUpdate = true; });
  let night = false;
  // ---- 長い草 ---- 従来の 2D の草の株(akagi-grass-tufts)と同じ絵を長くした物。道のふちから 1.5m より奥の森の足元に(利用者の指示)。40m 四方ごとに、近くだけ描く
  const meadow = [];
  // 道のふちの短い草: かたまりごとに、ところどころ路肩へはみ出す。塗った舗装(駐車場への道)のふちにも(利用者の指示)
  {
    const H = course.groundHeightAt, put = (x, z, lift, tall) => { if (course.softGroundAt(x, z) || lift) course.longGrass.push([x, H(x, z) - .03, z, tall, 0]); };
    for (let i = 1; i < n - 1; i++) for (const side of [-1, 1]) {
      const p = route[i], q = route[i + 1], t = tangents[i], o1 = roadHalf + 1.7; if (!course.softGroundAt(p.x + t.x * side * o1, p.z + t.z * side * o1)) continue;
      const many = 5 * Math.max(0, hash(Math.floor(i / 4), side, 21) - .30);   // 12 m ごとに、多い所と少ない所
      for (let k = 0; k < many; k++) { const f = hash(i, side, 22 + k), o = roadHalf + .62 + hash(i, side, 32 + k) * .62; put(p.x + (q.x - p.x) * f + t.x * side * o, p.z + (q.z - p.z) * f + t.z * side * o, true, .13 + hash(i, side, 42 + k) * .17); }
    }
    for (const A of course.source.paintAreas || []) for (let e = 0; e < A.pts.length; e++) {
      const [ax, az] = A.pts[e], [bx, bz] = A.pts[(e + 1) % A.pts.length], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l;
      for (let s = 0; s < l; s += .55) { const f = (s + hash(ax + s, az, 51) * .5) / l, x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (hash(x, z, 52) < .30) continue;
        const a = course.softGroundAt(x + nx * .8, z + nz * .8), b = course.softGroundAt(x - nx * .8, z - nz * .8); if (a === b) continue; const o = (hash(x, z, 53) * .5 - .18) * (a ? 1 : -1); let road = 1e9; for (let i = 0; i < n; i += 2) road = Math.min(road, Math.hypot(route[i].x - x, route[i].z - z)); if (road < roadHalf + 4) continue; put(x + nx * o, z + nz * o, true, .15 + hash(x, z, 54) * .20); }
    }
  }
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
  const near = course.isAkagi ? null : lighten(course);   // 長いコースは、見えない物を描かない
  return {
    trees, land,
    update(camera, isNight) {   // 開発ツール(U)を開いている間は、全部の木を出す
      if (!clear) { keepAlpha(); clear = true; }
      const p = camera.position, all = !!globalThis.__devTool?.on, R = all ? 1e6 : isNight ? NIGHT_RANGE : DAY_RANGE; if (night !== isNight || !lastRange) for (const [m, k] of glows) m.emissiveIntensity = isNight ? 0 : k; night = isNight; shape.value = night ? .35 : 1;
      if (!all && Math.hypot(p.x - last.x, p.z - last.z) > 10 || lastRange !== R) { last.copy(p); lastRange = R; relay(p.x, p.z); }
      near?.(p.x, p.z, night, all);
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
    const bare = e && course.source.roadside?.clear;   // 榛名山のふもと側: まわりを平らな草地にしたので、道だけをまっすぐに(ガードレールも山もなし)
    const A = route[e], B = route[q], l = Math.hypot(A.x - B.x, A.z - B.z), fx = (A.x - B.x) / l, fz = (A.z - B.z) / l, slope = (A.y - B.y) / l, sx = fz, sz = -fx;
    const at = (k, o) => [A.x + fx * k * STEP + sx * o, A.z + fz * k * STEP + sz * o];
    if (bare) scenery.traverse((o) => { if (o.name !== 'akagi-roadside') return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const s = (p.getX(i) - A.x) * fx + (p.getZ(i) - A.z) * fz, w = (p.getX(i) - A.x) * sx + (p.getZ(i) - A.z) * sz; if (s > .3 && Math.abs(w) < EDGE + .4) p.setY(i, Math.min(p.getY(i), A.y + slope * s - .4)); } });   // 終わりから先へ少し出ている草の面が、道の上に出ないように
    // 道の高さ: 同じ傾きで続け、地面にもぐる所は地面の上へ
    const want = Array.from({ length: N + 1 }, (_, k) => k ? Math.max(A.y + slope * k * STEP, ...[-RAIL, -2.4, 0, 2.4, RAIL].map((o) => course.groundHeightAt(...at(k, o)) + .25)) : A.y), y = bare ? want.map((_, k) => A.y + slope * k * STEP) : want.map((_, k) => { let s = 0, m = 0; for (let d = -4; d <= 4; d++) { s += k + d < 0 ? A.y + slope * (k + d) * STEP : want[Math.min(N, k + d)]; m++; } return Math.max(s / m, want[k]); }); y[0] = A.y;
    const ribbon = (offs, height, colour) => {
      const p = [], c = [], idx = [], w = offs.length;
      for (let k = 0; k <= N; k++) offs.forEach((o, i) => { const [x, z] = at(k, o); p.push(x, height(k, o, x, z), z); if (colour) c.push(...colour(o)); if (k < N && i + 1 < w) { const a = k * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const track = (g) => { const p = g.getAttribute('position'), a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = (p.getX(i) - A.x) * sx + (p.getZ(i) - A.z) * sz; a[i * 3 + 1] = course.routeS[e] + (e ? 1 : -1) * (i >> 1) * STEP; a[i * 3 + 2] = 1; } g.setAttribute('extra', new THREE.BufferAttribute(a, 3)); g.userData.band = true; return g; };
    const add = (name, g, material, to = group) => { const m = new THREE.Mesh(g, material); m.name = name; to.add(m); };
    const flat = (lift) => (k) => y[k] + lift;
    add('GunmaRoad', track(ribbon([-R, R], flat(0))), look.GunmaRoad);
    for (const s of [-1, 1]) { const sort = (a, b) => [a * s, b * s].sort((u, v) => u - v);
      add('GunmaShoulder', track(ribbon(sort(R, EDGE), flat(-.01))), look.GunmaShoulder); add('GunmaEdgeLine', ribbon(sort(R - .25, R - .1), flat(.02)), look.GunmaEdgeLine);
      if (bare) continue;
      const v = [], P = (k, h) => { const [x, z] = at(k, RAIL * s); return [x, y[k] + h, z]; };
      for (let k = 0; k < N; k++) v.push(...P(k, .45), ...P(k + 1, .45), ...P(k + 1, .8), ...P(k, .45), ...P(k + 1, .8), ...P(k, .8));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); add('GunmaGuardrail', g, look.GunmaGuardrail, scenery);
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 1.2, .12), look.GunmaGuardrail, N / 2), M = new THREE.Matrix4(); for (let k = 0; k < N / 2; k++) { const [x, z] = at(k * 2 + 1, (RAIL + .08) * s); posts.setMatrixAt(k, M.makeTranslation(x, y[k * 2 + 1] + .2, z)); } posts.computeBoundingSphere(); posts.name = 'GunmaGuardrail'; scenery.add(posts);
    }
    const line = (course.source.whiteCenter || []).some((w) => w.to === e) ? 'GunmaEdgeLine' : 'GunmaCenterLine';   // 白い直線の先は、白のまま続ける
    add(line, ribbon([-.075, .075], flat(.02)), look[line]);
    // 土手: ガードレールの外 60cm までは平ら(柱が浮いて見えないように)、その先はゆるく、まわりの地面へ下りる
    const VERGE = RAIL + .6, offs = [-34, -24, -16, -11, -VERGE - 1.5, -VERGE, -EDGE, EDGE, VERGE, VERGE + 1.5, 11, 16, 24, 34], grass = [.17, .26, .08], wood = [.02, .035, .015];
    add('akagi-roadside', ribbon(offs, (k, o, x, z) => { const d = Math.abs(o) - VERGE, h = course.groundHeightAt(x, z); if (d <= 0) return y[k] - .06; const down = Math.max(h - .15, y[k] - .06 - (d < 1.6 ? .25 * d : .375 + .5 * (d - 1.5))); return Math.abs(o) >= 34 ? Math.min(h, down) - .6 : down; }, (o) => (bare || Math.abs(o) < 9 ? grass : wood)), soil, scenery);
  }
}

// 従来の 2D の木の絵(6 種)を元に: 幹だけの部分を 6 割に縮めて葉の茂みを低い所まで下げる(枝は足さない。木の高さは変えない)。
// 丸い輪郭は、ふちから飛び出す葉で崩す(利用者の指示)。元の絵(osm-city.js)とほかのマップは変えない
const CROWNS = [[.92, .06, .55, .27], [.80, .03, .62, .25], [.55, .03, .70, .22], [.95, .14, .55, .29], [.70, .05, .66, .30], [.85, .08, .58, .24]];   // [幅, 上, 下, 色あい]: osm-city.js の TREE_KINDS と同じ

// 榛名山のコンクリートの範囲(利用者の指示): 急な崖は、下から「木が生えている手前」まで全部コンクリート、その上は草地と木。
// 低い所(80cm 未満)から木が生えている斜面・低い段・ゆるい斜面・短い物は、下から上まで草地。bankGrass(座標の線)で決めた所も草地。
// T(道の点 × 左右ごとの「コンクリートは道の端から何 m まで」)を書き換え、その場所がコンクリートの崖の所かを答える関数を返す
function byTrees({ T, at, off, row, n, course }) {
  const G = 8, LOW = .8, trees = new Map(); for (const [x, , z] of [...course.treePts, ...course.treeFill]) { const k = Math.floor(x / G) * 8192 + Math.floor(z / G); if (!trees.has(k)) trees.set(k, []); trees.get(k).push([x, z]); }
  const reach = (x, z, [[ax, az], [bx, bz]]) => { const u = bx - ax, w = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * u + (z - az) * w) / (u * u + w * w))); return Math.hypot(ax + u * t - x, az + w * t - z); };
  const face = Array.from({ length: 2 * n }, (_, s) => {
    if (T[s] <= .6) return null; const g = s * row, X = (k) => at[(g + k) * 3], Y = (k) => at[(g + k) * 3 + 1], Z = (k) => at[(g + k) * 3 + 2], O = (k) => off(g + k); let k = 0, foot = 0;
    for (let q = 0; q < 6; q++) for (const l of course.bankGrass) if (reach(X(q), Z(q), l) < 3) return null;
    while (k + 1 < row && O(k) < T[s] - .05) k++; for (let q = 1; q <= k; q++) if (Y(q) < Y(foot)) foot = q;
    const cut = Y(k) - Y(foot), angle = Math.atan2(cut, Math.max(.1, O(k) - O(foot))) * 180 / Math.PI, y1 = Y(k) + 6;
    while (k + 1 < row && O(k + 1) > O(k) && Y(k + 1) < y1 && Y(k + 1) - Y(k) > .7 * (O(k + 1) - O(k))) k++;   // 削った所の上へ、急な斜面が続く所まで
    const ax = X(foot), az = Z(foot), L = Math.hypot(X(k) - ax, Z(k) - az) || 1, u = (X(k) - ax) / L, w = (Z(k) - az) / L, cx = (ax + X(k)) / 2, cz = (az + Z(k)) / 2, R = L / 2 + 6; let low = L;
    for (let a = Math.floor((cx - R) / G); a <= (cx + R) / G; a++) for (let b = Math.floor((cz - R) / G); b <= (cz + R) / G; b++) for (const [x, z] of trees.get(a * 8192 + b) || []) { const e = (x - ax) * u + (z - az) * w; if (e > -1 && e < low && Math.abs((x - ax) * w - (z - az) * u) < 4.5) low = e; }   // いちばん下の木
    const top = Math.max(0, low - (low < L ? .8 : 0)); let h = Y(k) - Y(foot); for (let q = foot; q < k; q++) { const e = O(q + 1) - O(foot); if (e >= top) { const e0 = O(q) - O(foot); h = Y(q) + (Y(q + 1) - Y(q)) * (top - e0) / Math.max(.01, e - e0) - Y(foot); break; } }
    return { h, angle, top: O(foot) + top, x: ax + u * top, z: az + w * top, fx: ax, fz: az };
  });
  const spots = [];
  for (const side of [0, n]) {
    const on = Array.from({ length: n }, (_, i) => { const f = face[side + i]; return !!f && f.h >= LOW && f.angle >= 22; }), run = (v, i) => { let j = i; while (j < n && on[j] === v) j++; return j; };
    for (let i = 0; i < n;) { const j = run(on[i], i); if (!on[i] && i && j < n && j - i <= 4 && face.slice(side + i, side + j).every(Boolean)) on.fill(true, i, j); i = j; }
    for (let i = 0; i < n;) { const j = run(on[i], i); if (on[i] && j - i < 6) on.fill(false, i, j); i = j; }
    for (let i = 0; i < n; i++) { const f = face[side + i]; T[side + i] = on[i] ? f.top + .3 : .6; if (on[i]) spots.push([f.x, f.z], [f.fx, f.fz]); }
  }
  document.body.dataset.concrete = String(spots.length / 2 * 3);
  return (x, z) => spots.some(([a, b]) => Math.hypot(a - x, b - z) < 8);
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
  const hard = course.isAkagi ? null : byTrees({ T, at, off, row, n, course });   // 榛名山: 木のある斜面は草、木のない急な崖は上から下までコンクリート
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
    for (let i = 0; i < m; i++) { bank[i * 4] = r.getX(i); bank[i * 4 + 1] = r.getY(i); bank[i * 4 + 2] = r.getZ(i); bank[i * 4 + 3] = W[i] && (!hard || hard(p.getX(i), p.getZ(i))) ? 3 : -3; extra[i * 3 + 2] = 9; extra[i * 3] = 1; extra[i * 3 + 1] = p.getX(i) * .7 + p.getZ(i) * .7; }
    g.setAttribute('bank', new THREE.BufferAttribute(bank, 4)); g.setAttribute('extra', new THREE.BufferAttribute(extra, 3)); });
}
