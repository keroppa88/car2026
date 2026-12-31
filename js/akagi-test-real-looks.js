// 実写風画面の「見た目の設定表」。マップごとに game-config.js の realLook で 1 つ選ぶ。
// 新しい季節・土地の見た目は、近い物を写して数字を変えるだけで作れる(画面処理 real-film.js は触らない)。
// 使い方と手順は docs/real-look.md。
// ★ 全マップ共通の明るさ。地面・建物・木・海・車に当たる光の強さ(1 = 元、1.2 = 20% 明るい)。空と夜は変わらない
export const BRIGHTNESS = 1.2;

export const LOOKS = {
  // 湘南: 夏の強い日差し、白っぽい路面、入道雲、90 年代のビデオ風
  summer: {
    sun: [-.47, .70, .53],                 // 太陽の向き(x=東, y=高さ, z=南)。動かない
    levels: [[540, 4], [540, 0], [450, 0], [380, 0]],   // 細かさの段階 [縦の本数, 輪郭のなめらかさ]。重いと自動で次の段へ。Chromebook は 2 段目から
    nightLines: 540,                       // 夜の縦の本数の上限
    sunlight: [1.06, .95, .79], sunPower: 2.55,       // 日なた
    skylight: [.44, .55, .74], skyPower: .92, skyLow: .55,   // 日陰(空からの光)。skyLow: 横を向いた面
    bounce: [.95, .82, .62], bouncePower: .34,        // 地面からの照り返し
    shadowSoft: [1.1, 2.2],                // 影のふちのぼけ [物, 木の葉]
    yellow: .85,                           // 緑を黄みに寄せる量
    turf: { colour: .84, tint: [.56, .53, .46], from: [-1, -.5] },   // 芝・草地: 色の残し方、掛ける色、効かせる明るさの範囲
    leaf: { colour: .74, tint: [.50, .49, .52], from: [.08, .24] },  // 木の葉
    road: 1.75,                            // 舗装の白っぽさ
    wallFoot: .72,                         // 壁の根元の汚れ(地面の高さが 0 のマップだけ。1 = なし)
    haze: [2100, .82],                     // かすみ [効きはじめる距離 m, 強さ]
    far: null,                             // 遠くを元の絵の色のまま残す(下の north を参照)
    sea: 'sky',                            // 海: 'sky' = 空の色を映す、'own' = 元の絵のまま
    horizon: [.72, 7.5],                   // 地平線の白さ [強さ, 上へ薄れる速さ]
    clouds: { kind: 'summer', shade: [.74, .80, .87], light: [.985, .98, .96], speed: .0020 },
    glow: .13, contrast: .22, grain: .035, smear: 1.4, crisp: 0,   // 明るい空のにじみ、明暗の強さ、ざらつき、色の横にじみ、細部の立て方
    car: { hemi: .70, sun: 1.25, colour: 0xfff3dc },  // 自車(画面へ直接、高画質で描く)に当てる光
  },
  // 榛名湖: 春。やわらかい日差し、若葉の明るい緑、春がすみ
  spring: {
    slope: 'all',                         // 地面の日当たりを材質から受け取る(harunako-light.js。粗い三角形の面が見えないように)
    sun: [-.526, .682, .508],              // 湖のきらめき(harunako-light.js)と同じ向き
    levels: [[800, 4], [720, 0], [630, 0], [560, 0]],
    nightLines: 630,                       // 夜から始まるマップなので、夜も細かめに
    sunlight: [1.07, .98, .86], sunPower: 2.05,
    skylight: [.55, .63, .74], skyPower: .95, skyLow: .60,
    bounce: [.86, .88, .66], bouncePower: .26,
    shadowSoft: [1.4, 2.6],
    yellow: .75,
    turf: { colour: .80, tint: [1.00, .95, .66], from: [.02, .10] },
    leaf: { colour: .82, tint: [1.12, 1.10, .80], from: [.02, .10] },
    road: 1.30,
    wallFoot: 1,
    haze: [2600, .60],
    far: null,
    sea: 'own',
    horizon: [.78, 5.5],
    clouds: { kind: 'summer', shade: [.78, .82, .87], light: [.97, .965, .95], speed: .0016 },
    glow: .10, contrast: .15, grain: .024, smear: 1, crisp: .30,
    car: { hemi: .62, sun: .74, colour: 0xfff4e2 },
  },
  // 富士スピードウェイ: 空気の澄んだ、晴れて乾いたレース日和
  circuit: {
    sun: [-.50, .66, .56],
    levels: [[800, 4], [720, 0], [630, 0], [560, 0]],
    nightLines: 630,
    sunlight: [1.07, .97, .83], sunPower: 1.95,
    skylight: [.48, .58, .76], skyPower: .80, skyLow: .56,
    bounce: [.90, .86, .72], bouncePower: .22,
    shadowSoft: [1.1, 2.2],
    yellow: .30,
    turf: { colour: .80, tint: [.27, .27, .19], from: [.08, .36] },    // もとの芝が蛍光色に近いので、しっかり落とす
    leaf: { colour: .82, tint: [.66, .68, .52], from: [.03, .14] },
    road: 1.05,
    wallFoot: 1,
    haze: [5200, .50],
    far: { all: [1500, 3200], hill: [1e5, 2e5] },    // 富士山は元の絵のまま
    sea: 'own',
    horizon: [.70, 6.5],
    clouds: { kind: 'summer', shade: [.76, .81, .87], light: [.985, .98, .965], speed: .0018 },
    glow: .10, contrast: .30, grain: .024, smear: 1, crisp: .30,
    car: { hemi: .56, sun: .78, colour: 0xfff3de },
  },
  // 阪神高速: 夜専用。街灯・窓・看板の光が空気ににじみ、川に映る。舗装は濃いグレーでざらざら(材質は osaka-map.js の opt.real)
  city: {
    nightOnly: true,                       // いつも夜の道すじで描く(昼の数字は使わない)
    sun: [-.50, .66, .56],
    levels: [[800, 4], [720, 0], [630, 0], [560, 0]],
    nightLines: 800,
    night: {
      bloom: .55, halo: .42,               // 光のにじみ: 近く、広く
      from: [.62, .98],                    // にじみ出す明るさ [はじめ, 全部]
      river: .85,                          // 川の映り込み(路面には付けない。つるつるに見えるため)
      air: [.030, .026, .034], airFrom: [120, 900],   // 遠くの、街明かりを含んだ空気の色と距離
      blur: 1 / 170,                       // 走る速さに応じて景色が流れるブレ(シャッターの秒数)。自車とほかの車はぶらさない
      sky: .067,                           // 曲で明るくなった空の色を、路面や街に乗せる強さ(0 = なし)
      contrast: .22, vignette: .22, grain: .030,
    },
    sunlight: [1, 1, 1], sunPower: 1, skylight: [1, 1, 1], skyPower: 1, skyLow: .6, bounce: [1, 1, 1], bouncePower: .2, shadowSoft: [1.1, 2.2],
    yellow: 0, turf: { colour: 1, tint: [1, 1, 1], from: [0, 1] }, leaf: { colour: 1, tint: [1, 1, 1], from: [0, 1] },
    road: 1, wallFoot: 1, haze: [5200, .3], far: null, sea: 'own', horizon: [.5, 5],
    clouds: { kind: 'winter', shade: [.5, .5, .5], light: [.6, .6, .6], speed: .002 },
    glow: 0, contrast: 0, grain: .030, smear: 1, crisp: 0,
    car: { hemi: .6, sun: .7, colour: 0xffffff },
  },
  // 稚内: 寒い季節の低くて弱い日差し、枯れ草、灰色の雲の層。湘南より細かい
  north: {
    domes: true,                           // 青緑の丸いドームの裾は、下を向いた面のまま影にする
    sun: [.42, .52, .74],
    levels: [[800, 4], [720, 0], [630, 0], [560, 0]],
    nightLines: 600,
    sunlight: [1.05, .96, .84], sunPower: 1.45,
    skylight: [.64, .71, .80], skyPower: .98, skyLow: .62,
    bounce: [.80, .78, .74], bouncePower: .16,
    shadowSoft: [1.9, 3.0],
    yellow: 0,
    turf: { colour: .46, tint: [1.02, .84, .60], from: [.035, .16] },
    leaf: { colour: .60, tint: [.62, .56, .50], from: [.035, .16] },
    road: 1.22,
    wallFoot: 1,
    haze: [5200, .55],
    far: { all: [450, 1300], hill: [150, 420] },   // [残しはじめ, 完全に残す] 距離 m。hill = 緑の山
    sea: 'own',
    horizon: [.80, 4.2],
    clouds: { kind: 'winter', shade: [.66, .71, .77], light: [.90, .915, .93], speed: .0020 },
    glow: .07, contrast: .12, grain: .024, smear: 1, crisp: .30,
    car: { hemi: .84, sun: .70, colour: 0xfff4e6 },
  },
  // TOKYO: 晩秋の晴れた都心。澄んだ青空、低めのあたたかい日差し、ビルの谷間の青い日陰。イチョウは黄色、ほかの木は緑
  metro: {
    lite: true,   // 映像処理の読み取り回数を減らす(見た目はほぼ同じ。TOKYO は描く物が多いので)
    sun: [-.50, .62, .60],
    levels: [[540, 4], [540, 0], [486, 0], [405, 0], [342, 0]],   // ほかのマップより 1 割低い(TOKYO は描く物が多い)。自車には効かない
    nightLines: 540,
    sunlight: [1.10, .96, .78], sunPower: 2.30,
    skylight: [.50, .60, .78], skyPower: .92, skyLow: .62,
    bounce: [.92, .86, .76], bouncePower: .26,
    shadowSoft: [1.1, 2.2],
    yellow: 0,
    turf: { colour: .72, tint: [.98, .92, .74], from: [.02, .10] },
    leaf: { colour: .82, tint: [.78, .80, .66], from: [.03, .14] },
    road: 1.55,
    wallFoot: .76,
    haze: [1500, .80],
    far: null,
    sea: 'own',
    horizon: [.78, 5.0],
    clouds: { kind: 'winter', shade: [.76, .81, .87], light: [.975, .97, .96], speed: .0014, amount: .45 },
    glow: .14, contrast: .20, grain: .034, smear: 1.4, crisp: .06,
    car: { hemi: .60, sun: .84, colour: 0xfff1da },
  },
  // 嵐が丘: イングランドの荒野。低い雲に覆われた、風の強い曇りの日。日差しはごく弱く、影はほとんど出ない
  moor: {
    sun: [.62, .56, .52],
    levels: [[800, 4], [720, 0], [630, 0], [560, 0]],
    nightLines: 600,
    skyBase: [[.323, .361, .381], [.638, .665, .658]],   // このマップのふだんの曇り空(上, 地平線)。曲で空がここから変わった分だけ、地上の色も変わる
    sunlight: [1.0, .98, .95], sunPower: .62,
    skylight: [.72, .745, .78], skyPower: .80, skyLow: .60,
    bounce: [.76, .74, .68], bouncePower: .16,
    shadowSoft: [5, 6],
    yellow: 0,
    turf: { colour: .90, tint: [1, 1, 1], from: [.02, .10] },
    leaf: { colour: .90, tint: [1, 1, 1], from: [.02, .10] },
    road: 1.10,
    wallFoot: 1,
    haze: [2100, .74],                     // 遠くの丘の重なりと色の区切りが見えるくらいの、うすいかすみ
    far: null,
    sea: 'own',
    horizon: [.90, 3.4],
    clouds: { kind: 'winter', shade: [.50, .54, .58], light: [.78, .80, .81], speed: .0060 },   // 風で速く流れる
    glow: .06, contrast: .16, grain: .028, smear: 1, crisp: .34,
    car: { hemi: .74, sun: .26, colour: 0xf8f8f6 },
  },
  // ルート66: モハベ砂漠。乾いた強い日差し、深い青空、うすい筋雲。遠くの山は青くかすむ(遠くの色は route66-map.js が付ける)
  desert: {
    sun: [-.50, .62, .60],
    levels: [[800, 4], [720, 0], [630, 0], [560, 0]],
    nightLines: 630,
    sunlight: [1.10, .98, .80], sunPower: 1.95,
    skylight: [.50, .58, .72], skyPower: .74, skyLow: .58,
    bounce: [1.0, .82, .58], bouncePower: .34,
    shadowSoft: [1.1, 1.8],
    yellow: 0,
    turf: { colour: .90, tint: [1, 1, 1], from: [.02, .10] },
    leaf: { colour: .90, tint: [1, 1, 1], from: [.02, .10] },
    road: 1.0,
    wallFoot: 1,
    haze: [9000, .5],
    far: { all: [420, 1100], hill: [1e5, 2e5] },
    sea: 'own',
    horizon: [.62, 5.5],
    clouds: { kind: 'summer', shade: [.80, .84, .89], light: [.985, .98, .965], speed: .0012, amount: .25 },
    glow: .10, contrast: .26, grain: .028, smear: 1, crisp: .36,
    car: { hemi: .56, sun: .82, colour: 0xfff0d8 },
  },
  // 赤城山: 夏の峠道。濃い緑の森、木もれ日、やや湿った空気(表面と木は akagi-real.js)
  touge: {
    sun: [-.526, .682, .508],
    levels: [[800, 4], [720, 0], [630, 0], [540, 0], [450, 0]],
    nightLines: 560, nightLevel: .85,      // 夜を 15% 暗く(利用者の指示)
    sunlight: [1.12, .99, .78], sunPower: 2.55,
    skylight: [.46, .57, .74], skyPower: .82, skyLow: .58,
    bounce: [.80, .86, .60], bouncePower: .24,
    shadowSoft: [1.6, 2.8],
    yellow: .20,
    turf: { colour: .92, tint: [1, 1, 1], from: [.02, .10], grit: 0 },
    leaf: { colour: .86, tint: [.46, .49, .42], from: [.03, .14] },
    road: 1.0,
    wallFoot: 1,
    slope: true,                           // 斜面の日当たりを材質から受け取る(akagi-real.js の bank)
    haze: [3400, .66],
    far: null,
    sea: 'own',
    horizon: [.76, 5.5],
    clouds: { kind: 'summer', shade: [.77, .82, .88], light: [.985, .98, .965], speed: .0016 },
    glow: .10, contrast: .20, grain: .024, smear: 1, crisp: .16,
    car: { hemi: .60, sun: .78, colour: 0xfff3de },
  },
};
