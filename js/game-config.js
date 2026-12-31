export const CAR_CONFIGS = {
  toyota86: {
    label: 'Toyota 86',
    preview: 'picture/toyota86.jpeg?v=2',
    model: 'vox/toyota86.vox',
    groundOffset: 0.02,
  },
  volvo240: {
    label: 'Volvo 240',
    preview: 'picture/volvo240.jpeg?v=2',
    model: 'vox/volvo240.vox',
    groundOffset: 0.02,
  },
  subarugc8: {
    label: 'Subaru GC8',
    preview: 'picture/subarugc8.jpeg?v=2',   // 利用者の写真
    model: 'vox/subaru05.vox',
    groundOffset: 0.02,
  },
  nissan180sx: {
    label: 'Nissan 180SX',
    preview: 'picture/nissan180sx.jpeg?v=4',   // 利用者の写真
    model: 'vox/nissan180sxz01.vox',           // 利用者の手作り
    nightModel: 'vox/nissan180sxz02.vox?v=2',      // ライトを点けた時(格納式ライトが開いた版)
    signalMinY: 0.45,                          // これより低い黄色(フォグランプ)は方向指示器にしない
    groundOffset: 0.02,
  },
};

// ルート66(driving_us_s)のループ順。108区間で1周。
// 3:青看板 8:黄看板 17:シェル 26:黄看板 35:マルボロ 44:青看板 53:ケンタッキー
// 59:黄看板 66:青看板 80:黄看板 89:バグダッドカフェ 101:軍事基地 108:ナイトホーク
// ルート66の地図の倍率。地図全体は元の寸法(1倍)。
export const ROUTE66_SCALE = 1;
// 道路だけ横に広げる: 中央線(元座標 x=2.25)から左右 half m(道路と少し外)を横へ k 倍。
// その外の建物・看板・電柱は大きさを変えず、広げた分だけ外へずらす(js/main.js の stretchRoadLaterally)。
export const ROUTE66_ROAD = { center: 2.25, half: 6, k: 1.17 };
// 元座標の x → 世界座標の x(道路の帯は k 倍、外はずらすだけ)、とその逆
export const route66WorldX = (x) => { const { center: c, half: W, k } = ROUTE66_ROAD, d = x - c, a = Math.abs(d); return c + (a <= W ? d * k : Math.sign(d) * (a + (k - 1) * W)); };
export const route66LocalX = (X) => { const { center: c, half: W, k } = ROUTE66_ROAD, d = X - c, a = Math.abs(d); return c + (a <= W * k ? d / k : Math.sign(d) * (a - (k - 1) * W)); };
const R66 = (meters) => +(meters * ROUTE66_SCALE).toFixed(3);   // 道に沿った長さ・高さ
const R66X = (x) => +route66WorldX(x).toFixed(3);               // 横の位置(元座標 x)
// ルート66の車線中心の、中央線からの距離(m)。元の2.9m×道路の横の倍率から0.6m内側。
const ROUTE66_LANE = +(2.9 * ROUTE66_ROAD.k - 0.6).toFixed(3);

const ROUTE66_GROUND_MATERIALS = [
  '[Formica Beige]', 'Formica Beige', 'M01_Silver_Fog', 'M01',
  '[Color M05]', 'M05', '[Blacktop Old 01]', 'Blacktop Old 01',
  '[Color M04]', 'M04', '97a8128a-f00f-4500-98e2-d94e18e18c43',
];

export const ROUTE66_SEQUENCE = [
  'sa01','sa01','sa01','sa02','sa01','sa01','sa01','sa01','sa03','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa06',
  'sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa03','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa05',
  'sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa02','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa04',
  'sa01','sa01','sa01','sa01','sa01','sa03','sa01','sa01','sa01','sa01','sa01','sa01','sa02','sa01','sa01','sa01','sa01','sa01',
  'sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa03','sa01','sa01','sa01','sa01','sa07',
  'sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa01','sa09','sa01','sa01','sa01','sa01','sa01','sa08',
];

const commonMap = {
  rotationY: 0,
  positionOffsetX: 0,
  positionOffsetY: 0,
  positionOffsetZ: 0,
  centerMapXZ: false,
  // 全マップ共通: シャドウマップを使用しない。
  renderShadows: false,
  edgeOutlines: false,
  edgeOutlineColor: 0x343b42,
  edgeOutlineOpacity: 0.28,
  edgeOutlineThresholdDegrees: 32,
  spawnSearchRadius: 20,
  spawnOffsetX: 0,
  spawnOffsetY: 0,
  spawnOffsetZ: 0,
  // 最終的な車の向きを基準にした右方向への相対オフセット（m）。
  spawnOffsetRight: 0,
  spawnHeading: 0,
  spawnHeadingOffset: 0,
  spawnReference: 'origin',
  spawnReferenceX: 0,
  spawnReferenceZ: 0,
  spawnExactReference: false,
  spawnDirectionMode: 'auto',
  spawnSurfaceMode: 'primaryRoad',
  // マップ複製と端部ワープはZ方向（縦）だけ。横方向には複製しない。
  loopMode: 'vertical',
  // 道路メッシュ間だけ前輪先行の高さ差を許可する。道路色以外の垂直障害物は
  // collideWalls() 側で車高1/4を越えると停止する。
  roadSeamAssistRatio: 1.25,
  // 全マップ共通: 高速時も0.25mごとに路面を追跡し、坂・曲線を飛び越えない。
  roadMotionStep: 0.25,
  // 全マップ共通: 道路色の急坂・バンク三角面を走行支持面として認識する。
  ignoreRoadTriangleWalls: true,
  roadMaterial: 'M08',
  // SketchUp の M08/F08 が、現在の glTF では ARGB 名へ変換されている。
  roadMaterialAliases: ['FF565656'],
  // 壁色を地図ごとに明示し、道路色と混同せず垂直衝突へ使用する。
  wallMaterialAliases: [],
  // 道路以外でも地表として通過でき、垂直壁判定から除外する材質。
  nonWallMaterialAliases: [],
  // true の地図は道路材質だけを車体支持面にし、路外では重力落下させる。
  fallOutsideRoad: false,
  // drivable の地図は、道路と明示された走行可能材質だけを車体支持面にする。
  supportSurfaceMode: 'all',
  // 走行可能面を外れた時、空中走行せず直前の有効位置で停止する。
  blockOutsideDrivableSurface: false,
  // 地図内の垂直面レイ衝突をすべて無効にするコース向け設定。
  ignoreMapWallCollisions: false,
  // 道路以外の走行可能面にも適用する段差追従量（車高比）。
  drivableSeamAssistRatio: null,
  // 地図固有の砂煙面・進入禁止面。
  sandMaterialAliases: [],
  blockedSurfaceMaterialAliases: [],
  // 白線・白地表・無彩色の路肩も、全マップ共通で走行可能面として扱う。
  drivableMaterialAliases: [
    'FFFFFFFF', 'FFF5F5F5', 'FFE2E2E2', 'FFC6C6C6',
    'FFACACAC', 'FFAAAAAA', 'FF8E8E8E', 'FF727272',
    'FF565656', 'FF3A3A3A', 'FF1E1E1E', 'CCCCCCCC',
    '[Color M00]', '[Color M01]', '[Color M02]', '[Color M03]',
    '[Color M04]', '[Color M05]', '[Color M06]', '[Color M07]',
    '[Color M08]', '[Color M09]', 'Ty_Gray1',
  ],
  treeSurfaceMaterial: 'F08',
  treeSurfaceMaterialAliases: ['FF4863A5'],
};

const commonTrees = {
  enabled: false,
  density: 0.015,
  maxCount: 600,
  minDistance: 4,
  roadClearance: 1.5,
  spawnExclusionRadius: 15,
  maxSlopeDegrees: 35,
  scaleMin: 0.85,
  scaleMax: 1.2,
  seed: 12345,
};

export const MAP_CONFIGS = {
  tokyo: {
    ...commonMap,
    label: '首都高速',
    miniMapRoadMaterial: 'M06_Steel_Smoke',   // 走行中の地図(模式図)に描く高速の路面
    file: 'map/map_tokyo.glb',
    preview: 'picture/tokyo.png',
    scale: 0.002952755906,
    assetRevision: '20260728-tokyo-m06-1',
    spawnSearchRadius: 30,
    // 差し替え後のGLBでは濃いM06が道路、少し明るいM05が両側の垂直壁。
    roadMaterialAliases: ['FF565656', '[Color M06]'],
    wallMaterialAliases: ['FF727272', '[Color M05]'],
    // 新旧の地図は同じ大きさで原点だけが異なるため、旧版と同じくX/Z中央へ配置する。
    centerMapXZ: true,
    edgeOutlines: true,
    spawnReference: 'fixed',
    spawnReferenceX: -128.55,
    spawnReferenceZ: 1644,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI,
    treePlacement: { ...commonTrees, enabled: false, seed: 20260701 },
  },
  sea: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: '海岸線',
    file: 'map/searoad01.glb',
    preview: 'picture/sea.png',
    // 60%版から1.2倍。新海岸線の初期表示に対して72%。
    scale: 0.00011338582752,
    // 1.2倍後のM06路面高+0.01728mを相殺し、ゲーム内道路高を0に揃える。
    positionOffsetY: -0.01728,
    // M06道路、D02砂地、soil_04_1k草地は走行可能。H07海面は進入禁止。
    roadMaterial: '[Color M06]',
    roadMaterialAliases: ['M06', 'M06_Steel_Smoke', 'FF565656'],
    nonWallMaterialAliases: [
      '[Color D02]', 'D02', 'D02_Buttercup_Glow',
      // 現行GLBではD02砂地がこのD03名で書き出されている。
      '[Color D03]', 'D03', 'D03_Lemon_Mist',
      'soil_04_1k',
      // 海側路肩の草地が現行GLBではこの材質名で書き出されている。
      'Wood_Chips_01_1K',
      // 中央白線は高さ・三角面の向きに関係なく絶対に壁扱いしない。
      '[Color M00]', 'M00', 'M00_Soft_Cloud',
    ],
    drivableMaterialAliases: [
      '[Color D02]', 'D02', 'D02_Buttercup_Glow',
      '[Color D03]', 'D03', 'D03_Lemon_Mist',
      'soil_04_1k',
      'Wood_Chips_01_1K',
      '[Color M00]', 'M00', 'M00_Soft_Cloud',
    ],
    sandMaterialAliases: [
      '[Color D02]', 'D02', 'D02_Buttercup_Glow',
      '[Color D03]', 'D03', 'D03_Lemon_Mist',
    ],
    blockedSurfaceMaterialAliases: ['[Color H07]', 'H07'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    // 海岸線では段差・電柱など垂直オブジェクトに車を止められない。
    ignoreMapWallCollisions: true,
    // 道路・砂浜・草地の相互移動では高さのある境目も完全に無視する。
    // 対象材質を上の4種類へ限定しているため、建物上面へ吸着することはない。
    drivableSeamAssistRatio: 10,
    // 中央線は各素材マップ内で最も白い一意の材質。変換後の材質名が
    // ファイルごとに異なるため、読込時に明度から自動認識する。
    cpuCenterLineMode: 'brightestGrayPerSegment',
    // 白線から左右それぞれ約2mを左車線・対向車線の中心にする。
    cpuLaneOffset: 2.4,
    // 全区間が直線で、中央白線のゲーム内X座標も共通。
    // 建物などの別の白面を誤追跡しないよう座標を固定する。
    cpuCenterLineEntryX: 70.075,
    // 海側の左車線（同方向）と草地側の右車線（対向）を座標範囲で固定。
    cpuSameDirectionLaneRangeX: [66.6, 69.1],
    cpuOncomingLaneRangeX: [71.1, 73.8],
    // 01を6回走った後だけ02→03→04→06と順に切り替え、06の後は01を7回
    // 走ってから05で締める36区間をループ。
    segmentFiles: [
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad02.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad03.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad04.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad06.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad01.glb', 'map/searoad01.glb', 'map/searoad01.glb',
      'map/searoad01.glb',
      'map/searoad05.glb',
    ],
    cpuSameDirectionSpeedsKmh: [100, 120, 150],
    // 対向車は従来90/100/120km/hの約2/3。
    cpuOncomingSpeedsKmh: [60, 70, 80],
    autoDriveMode: 'seaCruise130',
    // 夜は車両の灯火だけ。白線・建物・路面自身は発光させない。
    mapWhiteGlow: false,
    roadNightEmissive: false,
    // 左側の海端でXを揃える。X方向の複製や接続は行わない。
    sequenceAnchorX: 'min',
    loopMode: 'sequence',
    spawnSearchRadius: 2000,
    spawnReference: 'origin',
    spawnExactReference: false,
    spawnDirectionMode: 'configured',
    // 元データY最小→最大はゲーム内でZ最大→最小。左側（海側）車線へ寄せる。
    spawnHeading: Math.PI,
    spawnOffsetRight: -2.4,
    // 開始地点では建物の屋根ではなく、必ず道路材質へ接地する。
    spawnSurfaceMode: 'roadSurface',
    // 海岸線の全素材マップ共通: 鮮やかな緑F07だけに樹木を配置する。
    treeSurfaceMaterial: '[Color F07]',
    treeSurfaceMaterialAliases: ['F07', 'F07_Moss_Shine'],
    treePlacement: { ...commonTrees, enabled: false, seed: 20260705 },
  },
  forest: {
    ...commonMap,
    label: '森林地帯',
    file: 'map/forest01.glb',
    preview: 'picture/forest.png',
    // 海岸線と同じSketchUp出力単位。4ファイルは縦横とも同寸なので
    // 個別のサイズ補正を一切かけず、同じ縮尺で接続する。
    // 初期森林サイズから、縦・横・高さを一様に75%へ縮小。
    scale: 0.00008503937064,
    assetRevision: '20260730-forest01-04-lite',
    // 元マップY最大端→次マップY最小端の順に、縦方向だけへ接続する。
    segmentFiles: [
      'map/forest01.glb',
      'map/forest02.glb',
      'map/forest04.glb',
      'map/forest02.glb',
      'map/forest01.glb',
      'map/forest03.glb',
    ],
    // 4ファイルは同寸。forest01のX最小端へ全区間の横端を揃えれば、
    // 同じ位置に作られた道路入口・出口も一致する。
    sequenceAnchorX: 'min',
    // 木の枝を含むGLB外形ではなく、Wood_Chips道路の入口・出口を直接接続する。
    // 新GLBは道路端の中心・幅・高さが一致するため、重複面や補間面は不要。
    sequenceConnectByRoad: true,
    sequenceOverlapMeters: 0,
    sequenceSeamBridges: false,
    loopMode: 'sequence',
    roadMaterial: 'Wood_Chips_01_1K',
    roadMaterialAliases: [
      'WOOD_CHIPS_01_1K',
      // SketchUp側の表記揺れ（数字1／英字I）も同じ道路として扱う。
      'WOOD_CHIPS_01_IK',
    ],
    // 草地と植樹地は地表。三角面の向きに関係なく壁扱いしない。
    nonWallMaterialAliases: [
      'Soil_04_1K',
      'F08_Forest_Shadow',
      // 道路両脇のオリーブ色路肩。微細な垂直面を障害物にしない。
      'E08_Lime_Depth',
    ],
    drivableMaterialAliases: [
      'Soil_04_1K',
      'F08_Forest_Shadow',
      'E08_Lime_Depth',
    ],
    // ウッドチップ路面は通常走行でも薄い土埃、ドリフトでは大量の土煙を出す。
    sandMaterialAliases: ['Wood_Chips_01_1K', 'Wood_Chips_01_ik'],
    dustNormalInterval: 0.06,
    dustHeavyInterval: 0.012,
    dustScale: 1.12,
    dustColor: [164, 133, 86],
    // 03・04の緩い起伏を高速でも飛び越えず、4輪で連続追跡する。
    roadMotionStep: 0.1,
    roadSeamAssistRatio: 10,
    drivableSeamAssistRatio: 10,
    ignoreRoadTriangleWalls: true,
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    spawnSearchRadius: 250,
    spawnReference: 'origin',
    spawnExactReference: false,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI,
    // 区間先頭の地表端から3m内側へ置き、開始直後も確実に道路へ接地する。
    spawnOffsetZ: -3,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'forestCruise130Drift',
    treeSurfaceMaterial: 'F08_Forest_Shadow',
    treeSurfaceMaterialAliases: ['F08_FOREST_SHADOW'],
    treePlacement: {
      ...commonTrees,
      enabled: true,
      density: 0.02,
      maxCount: 700,
      minDistance: 3.5,
      roadClearance: 1.8,
      // 従来の0.85～1.2倍を、そのまま全体的に1.5倍へ拡大。
      scaleMin: 1.275,
      scaleMax: 1.8,
      seed: 20260728,
    },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  gunma: {
    ...commonMap,
    label: 'ぐんまー',
    file: 'procedural:gunma',
    preview: 'picture/gunma-pixel.png',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaCenterLine', 'GunmaEdgeLine', 'GunmaGuardrail'],
    drivableMaterialAliases: [],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: true,
    loopMode: 'none',
    roadMotionStep: 0.15,
    spawnReference: 'fixed',
    spawnReferenceX: 0,
    spawnReferenceZ: 0,
    spawnExactReference: false,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI / 2,
    spawnOffsetRight: 1.68,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20260923 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  moor: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: '嵐が丘',
    realLook: 'moor',
    file: 'procedural:moor',
    preview: 'picture/arashigaoka.png',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaCenterLine', 'GunmaEdgeLine', 'GunmaGuardrail'],
    // 嵐が丘は路肩と草原にも入れる(草原の先はコード側で地面の高さを返す)。
    drivableMaterialAliases: ['GunmaShoulder', 'GunmaGrass'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: true,
    // 草原では森林地帯と同じ砂煙を車の後ろに出す。
    sandMaterialAliases: ['GunmaGrass'],
    dustScale: 1.12,
    dustColor: [164, 133, 86],
    loopMode: 'none',
    roadMotionStep: 0.15,
    spawnReference: 'fixed',
    spawnReferenceX: 0,
    spawnReferenceZ: 0,
    spawnExactReference: false,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI / 2,
    spawnOffsetRight: 1.68,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20260923 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 富士スピードウェイ(本コース)。コースの線と建物は OpenStreetMap、起伏は PLATEAU 小山町(2023)の地形。
  // tools/fuji/make_fuji.py → map/fuji-course.json → js/fuji-map.js
  fuji: {
    ...commonMap,
    label: '富士スピードウェイ',
    realLook: 'circuit',    // 実写風の画面(js/real-looks.js)。手順は docs/real-look.md
    file: 'procedural:fuji',
    preview: 'picture/fuji.png?v=20261114',
    courseData: 'map/fuji-course.json?v=20261114-5',
    // 地面の塗り分け(舗装 = 薄いグレー、芝生 = 薄い黄緑、木々 = 深い緑)。tools/fuji/make_landcover.py が空撮から作る
    landcoverImage: 'map/fuji-landcover-hd.png?v=20261114-4',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaEdgeLine'],
    // 縁石とランオフの芝にも入れる(その先の地面はコード側で高さを返す)。
    drivableMaterialAliases: ['GunmaShoulder', 'GunmaGrass'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: false,   // 建物・ガードレール・ピットの壁に当たる(js/fuji-map.js の colliders)
    loopMode: 'none',
    roadMotionStep: 0.15,
    // スタートはメインストレートの中ほど(コントロールライン)。1コーナーの方(北東)を向く。
    spawnReference: 'fixed',
    spawnReferenceX: 30.91,
    spawnReferenceZ: -194.29,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: 2.2429,
    spawnOffsetRight: 0,
    laneOffset: 0,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20261106 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 阪神高速1号環状線(大阪、時計回りの 1 周 約 10.3km の高架)。道の線は OpenStreetMap、建物は PLATEAU 大阪市(16m 以上)。
  // tools/osaka/make_osaka.py → map/osaka-course.json → js/osaka-map.js。走り方は富士と同じ閉じた輪(CPU は同じ向きだけ)
  osaka: {
    renderShadows: false,   // 影を受ける地図の物がないので、影の計算を止めて軽くする
    ...commonMap,
    label: '阪神高速1号環状線',
    realLook: 'city',       // 実写風の画面・夜専用(js/real-looks.js)。手順は docs/real-look.md
    file: 'procedural:osaka',
    preview: 'picture/osaka.png?v=20261206',
    courseData: 'map/osaka-course.json?v=20261229-87',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaEdgeLine'],
    drivableMaterialAliases: ['GunmaShoulder'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: false,   // 高欄(js/osaka-map.js の colliders)に当たる
    loopMode: 'none',
    roadMotionStep: 0.15,
    // スタートは北の辺(堂島〜北浜)、いちばん右の車線。東を向く
    spawnReference: 'fixed',
    spawnReferenceX: -231.61,   // 本コースが 4 車線になった所(前のスタートの 135m 先)
    spawnReferenceZ: -2257.93,   // いちばん右の車線のまん中(中心から右へ 5.25m)
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: 1.4874,
    spawnOffsetRight: 0,
    laneOffset: 0,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20261202 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 赤城山(県道4号 前橋赤城線、赤城山総合観光案内所の前 → 姫百合駐車場の前)。道の線は OpenStreetMap、起伏は PLATEAU 前橋市(2023)の地形。
  // tools/akagi/make_akagi.py → map/akagi-course.json → js/akagi-map.js
  akagi: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: '赤城山',
    realLook: 'touge',   // 実写風の画面。設定は real-looks.js、部品は akagi-real.js
    file: 'procedural:akagi',
    preview: 'picture/akagi.png?v=20261117',
    courseData: 'map/akagi-course.json?v=20261230-1',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaEdgeLine', 'GunmaCenterLine', 'GunmaGuardrail'],
    drivableMaterialAliases: ['GunmaShoulder', 'GunmaGrass'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: false,   // ガードレールに当たる(js/akagi-map.js の colliders)
    loopMode: 'none',
    roadMotionStep: 0.15,
    // スタートは案内所の前の左車線。下り(姫百合駐車場の方)を向く。
    // スタート地点はコース選択後に選ぶ。route の両端から座標と進行方向を取得する。
    starts: [
      { key: 'himeyuri', label: '姫百合駐車場（のぼり）', routeEnd: 'goal', reverse: true },
      { key: 'kankou', label: '赤城山観光案内所（くだり）', routeEnd: 'start', reverse: false },
    ],
    spawnReference: 'fixed',
    spawnReferenceX: 1.86,
    spawnReferenceZ: -0.42,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: -0.3302,
    spawnOffsetRight: 0,
    laneOffset: 1.8,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20261114 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },

  // 榛名山: 県道33号(渋川松井田線)の頂上側 〜 伊香保。赤城山と同じ作り(tools/haruna/make_haruna.py)
  haruna: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: '榛名山',
    file: 'procedural:haruna',
    preview: 'picture/haruna.png?v=20261126',
    courseData: 'map/haruna-course.json?v=20261230-2',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaEdgeLine', 'GunmaCenterLine', 'GunmaGuardrail'],
    drivableMaterialAliases: ['GunmaShoulder', 'GunmaGrass'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: false,   // ガードレールに当たる(js/akagi-map.js の colliders)
    loopMode: 'none',
    roadMotionStep: 0.15,
    // スタート地点はコース選択後に選ぶ。route の両端から座標と進行方向を取得する。
    starts: [
      { key: 'ikaho', label: '伊香保（のぼり）', routeEnd: 'goal', reverse: true },
      { key: 'sancho', label: '頂上側（くだり）', routeEnd: 'start', reverse: false },
    ],
    spawnReference: 'fixed',
    spawnReferenceX: 1.86,
    spawnReferenceZ: -0.42,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: -0.3302,
    spawnOffsetRight: 0,
    laneOffset: 1.8,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20261121 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 榛名湖: 湖を一周する道(県道33号と湖の東・北の道、約5.3km)。赤城山と同じ作りで、つなぎ目のない輪(tools/harunako/make_harunako.py)
  harunako: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: '榛名湖',
    realLook: 'spring',     // 実写風の画面(js/real-looks.js)。手順は docs/real-look.md
    file: 'procedural:haruna',
    preview: 'picture/harunako.png?v=1',
    courseData: 'map/harunako-course.json?v=20261231-1',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaGrass', 'GunmaEdgeLine', 'GunmaCenterLine', 'GunmaGuardrail'],
    drivableMaterialAliases: ['GunmaShoulder', 'GunmaGrass'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    ignoreMapWallCollisions: false,   // ガードレールに当たる(js/akagi-map.js の colliders)
    loopMode: 'none',
    roadMotionStep: 0.15,
    // スタート地点はコース選択後に選ぶ。route の両端から座標と進行方向を取得する。
    starts: [
      { key: 'lake', label: '南西の岸から（右回り）', anchor: { x: -545.1, z: -267.75 }, pos: { x: -545.1, z: -267.75 }, reverse: true },   // 右回り(道を逆向き)の左車線。pos: 車をこの点にそのまま置く(利用者の指示 2026-12-16 16:22)
    ],
    noStartScreen: true,   // スタート地点は 1 か所: コースを選んだらそのまま始める
    spawnReference: 'fixed',
    spawnReferenceX: 1.86,
    spawnReferenceZ: -0.42,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: -0.3302,
    spawnOffsetRight: 0,
    laneOffset: 1.8,
    spawnSurfaceMode: 'roadSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20261213 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  route66: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: 'ルート66',
    file: 'map/route66/sa01.glb',
    preview: 'picture/root66.png',
    // driving_us_s の砂漠マップ。GLBは1単位=1m。地図は元の寸法のまま、道路の帯だけ横に広げる。
    scale: ROUTE66_SCALE,
    roadLateralStretch: ROUTE66_ROAD,
    // ナイトホーク(sa08)の店だけ 1.5 倍(道に面した側はそのまま、奥と上へ大きく)。座標は区間の中の座標(道路を広げた後)
    segmentObjectScales: { sa08: { box: [-17, -371, -2.3, -358.5], pivot: [-2.4, -364.7], factor: 1.5 } },
    assetRevision: '20260927-route66-1',
    // sa01(ベース道路)の間に看板・店などの特殊マップが入る108区間を1周とする。
    segmentFiles: ROUTE66_SEQUENCE.map((name) => `map/route66/${name}.glb`),
    // 各GLBは595.76m。元ゲームは585m間隔で並べていたので、10.76m重ねる。
    sequenceOverlapMeters: R66(10.76),
    sequenceAnchorX: 'min',
    loopMode: 'sequence',
    // 元ゲームが非表示にしていた緑・青緑・マゼンタ系の装飾メッシュを隠す。
    hideVegetationMeshes: true,
    roadMaterial: 'M06_Steel_Smoke',
    roadMaterialAliases: ['M06'],
    // 砂漠(Formica Beige)と中央線は地表。壁扱いせず、どこでも走れる。
    // 地面の高さにある面の材質は区間ごとに違う(全9ファイルを下向きに走査して確認):
    // sa06 の道路 M05 とアスファルト、sa09 基地の M04、sa08 の小さな面。
    nonWallMaterialAliases: [...ROUTE66_GROUND_MATERIALS],
    // sa06(最初のガソリンスタンド)・sa08 のセンターラインは建物と同じ材質。
    // 乗って走れる面にだけ加え、壁判定からは外さない(建物の壁は壁のまま)。
    drivableMaterialAliases: [...ROUTE66_GROUND_MATERIALS, '[Color M00]', 'M00', '[Color M01]'],
    sandMaterialAliases: ['[Formica Beige]', 'Formica Beige'],
    dustScale: 1.12,
    dustColor: [164, 133, 86],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    drivableSeamAssistRatio: 10,
    // 元ゲームと同じく建物・看板には衝突しない。
    ignoreMapWallCollisions: true,
    // 右側通行。車線は中央線(元寸法でx=2.25)から左右へ約3.2m。
    // 元の2.9m(1.3倍で3.77m)は外側に寄りすぎたので、車体幅の1/3(約0.6m)中央へ寄せた。
    // 自動運転・同方向車・対向車・開始位置はすべてこの距離にそろえる。
    cpuCenterLineEntryX: R66X(2.25),
    cpuLaneOffset: -ROUTE66_LANE,
    cpuSameDirectionLaneRangeX: [R66X(3.6), R66X(6.3)],
    cpuOncomingLaneRangeX: [R66X(-1.8), R66X(0.9)],
    // CPU車は海岸線の速度の1/3。ただし同方向車は100〜150km/hに設定する。
    cpuSpeedScale: 1 / 3,
    cpuSameDirectionSpeedRangeKmh: [100, 150],
    // 対向車はさらに半分の速度にする。
    cpuOncomingSpeedScale: 0.5,
    // 砂漠を走ると画面を縦に小刻みに揺らす。
    desertShake: true,
    autoDriveMode: 'seaCruise130',
    spawnSearchRadius: 2000,
    spawnReference: 'fixed',
    spawnReferenceX: R66X(2.25),
    spawnReferenceZ: -20,
    spawnExactReference: false,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI,
    // Z減少方向を向くと、このゲームの「右」は-X。右車線(+X)へは負の値で寄せる。
    spawnOffsetRight: -ROUTE66_LANE,
    spawnSurfaceMode: 'roadSurface',
    treePlacement: { ...commonTrees, enabled: false, seed: 20260927 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  neoOriginal: {
    ...commonMap,
    label: '街並み',
    file: 'procedural:neo',
    preview: 'picture/japan.png',
    scale: 1,
    roadMaterial: 'GunmaRoad',
    roadMaterialAliases: [],
    nonWallMaterialAliases: ['GunmaShoulder', 'GunmaCenterLine', 'GunmaEdgeLine'],
    drivableMaterialAliases: ['GunmaShoulder'],
    supportSurfaceMode: 'drivable',
    blockOutsideDrivableSurface: true,
    // 建物は地図の外に置いてあり、当たり判定は nihon-town.js の isBlocked で行う。
    ignoreMapWallCollisions: true,
    loopMode: 'none',
    roadMotionStep: 0.15,
    // 開始位置はコンビニの駐車場(入口前の空き、歩道寄り)。車道(-z)を向く。
    // 店に近すぎると後ろのカメラが看板にめり込むので、店の正面(z=24)から離す。
    spawnReference: 'fixed',
    spawnReferenceX: -5,
    spawnReferenceZ: 12.5,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI,
    // 左側通行の左車線。中央線から車線の中央まで2.8m(外側線は5.6m)。
    // 自動運転・CPU車の車線はこの距離にそろえる(開始位置はずらさない)。
    laneOffset: 2.8,
    spawnOffsetRight: 0,
    spawnSurfaceMode: 'mapSurface',
    autoDriveMode: 'gunmaTouge',
    treePlacement: { ...commonTrees, enabled: false, seed: 20260928 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  monaco: {
    ...commonMap,
    label: 'モンテカルロ',
    file: 'map/map_monaco.glb',
    preview: 'picture/monaco.png',
    // 従来比1.7倍。開始位置の相対関係を保つため距離設定も同率で拡大。
    scale: 4.912598425,
    spawnSearchRadius: 85,
    // 濃灰色M08だけが道路。薄灰色M04は垂直壁として必ず衝突させる。
    roadMaterialAliases: ['FF3A3A3A', '[Color M08]'],
    wallMaterialAliases: ['FF8E8E8E', '[Color M04]'],
    // 面積の大きい暗緑は除外し、鮮やかな緑G07だけを植樹面にする。
    treeSurfaceMaterial: '[Color G07]',
    treeSurfaceMaterialAliases: ['G07'],
    // 高速時も短い急坂を飛び越えないよう、ぐんまーと同じ間隔で路面を追跡する。
    roadMotionStep: 0.25,
    // 道路メッシュ間だけ前輪先行の高さ差を許し、急坂での地中潜りを防ぐ。
    roadSeamAssistRatio: 1.25,
    ignoreRoadTriangleWalls: true,
    // 現在位置から車4台分（12.24m）左へ移した位置。
    spawnOffsetX: 0,
    // 開始位置は維持し、従来向きから180度反転した向きを明示指定する。
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI,
    // スタート地点は灰色面が上下に重なるため、画面上側の走行面へ置く。
    spawnSurfaceMode: 'topDrivable',
    // G07の直下に道路レイヤーが重なるため、下層道路による除外は行わない。
    treePlacement: { ...commonTrees, enabled: true, roadClearance: 0, seed: 20260703 },
  },
  indy: {
    ...commonMap,
    label: 'インディアナポリス',
    file: 'map/map_indy.glb',
    preview: 'picture/indy.png',
    scale: 0.225590551,
    assetRevision: '20260728-indy-materials-3',
    spawnSearchRadius: 100,
    // M06・M07が道路。D07砂地・E07草地は壁判定を持たない自由走行面。
    roadMaterial: '[Color M06]',
    roadMaterialAliases: [
      'FF565656', 'FF3A3A3A', '[Color M07]',
      'M06_Steel_Smoke', 'M07_Charcoal_Gleam',
    ],
    nonWallMaterialAliases: [
      '[Color D07]', '[Color E07]', 'D07', 'E07',
      'D07_Ochre_Flame', 'E07_Verdant_Light',
    ],
    drivableMaterialAliases: [
      '[Color M06]', '[Color M07]', 'M06', 'M07',
      'FF565656', 'FF3A3A3A',
      'M06_Steel_Smoke', 'M07_Charcoal_Gleam',
      '[Color D07]', '[Color E07]', 'D07', 'E07',
      'D07_Ochre_Flame', 'E07_Verdant_Light',
    ],
    // 建物や外周壁の上面を接地候補へ混ぜず、道路・砂地・草地だけを支持面にする。
    supportSurfaceMode: 'drivable',
    // 原点が内側ショルダー際にあるため、道路中央側へ微調整する。
    spawnOffsetX: -6.1,
    // 現在の開始位置から、最終進行方向を基準に車2台分（6.12m）左へ移す。
    spawnOffsetRight: -6.12,
    // 250km/h走行と横向きドリフトでも、粗いバンク分割面を連続路面として追う。
    roadMotionStep: 0.1,
    // インディアナポリスはファンタジー優先。道路材質である限り、車高を越える
    // 急なバンク分割でも同じ連続路面として扱い、上下方向とも引っ掛けない。
    roadSeamAssistRatio: 10,
    drivableSeamAssistRatio: 10,
    ignoreRoadTriangleWalls: true,
    // 道路材質だけのレイが上空の別面を拾うため、車の直下にある走行面へ接地する。
    spawnSurfaceMode: 'mapSurface',
    // インディアナポリスだけは単一マップ。表示用複製も端部ワープも行わない。
    loopMode: 'none',
    treeSurfaceMaterialAliases: ['FF4863A5', 'Ty_Green'],
    // インディアナポリスには自動樹木を配置しない。
    treePlacement: { ...commonTrees, enabled: false, seed: 20260704 },
    cpuSpeedsKmh: [100, 120, 150, 170],
    autoDriveMode: 'indyBankDrift',
    // 夜は車両灯火と外周街灯だけを発光させる。
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 東京駅〜日本橋(八重洲・日本橋の街並み)。元の地図は tools/prep_tokyoeki.py で 1単位=1m・Yが上に整えてある。
  tokyoeki: {
    ...commonMap,
    label: 'メトロポリス',
    file: 'map/map_tokyoeki.glb',
    preview: 'picture/tokyoeki.png',
    scale: 1,
    assetRevision: '20261022-tokyoeki-3',
    spawnSearchRadius: 40,
    // 赤い M06 が大通りの路面。灰色 M05 は街区の地面(細い道もここ)。どちらも走れる。
    roadMaterial: 'M06_Steel_Smoke',
    roadMaterialAliases: ['M06_Steel_Smoke'],
    drivableMaterialAliases: [
      ...commonMap.drivableMaterialAliases,
      'M05_Graphite_Haze', 'F08_Forest_Shadow', 'Asphalt_06_1K',
    ],
    nonWallMaterialAliases: ['M05_Graphite_Haze', 'F08_Forest_Shadow', 'Asphalt_06_1K'],
    // 建物・川の護岸など、道路と地面以外の縦の面はぶつかる。
    supportSurfaceMode: 'drivable',
    loopMode: 'none',
    spawnSurfaceMode: 'mapSurface',
    spawnReference: 'fixed',
    // 片側3車線の東西の大通りの真ん中の車線を東へ。
    spawnReferenceX: 0,
    spawnReferenceZ: -212.9,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: Math.PI / 2,
    treePlacement: { ...commonTrees, enabled: false, seed: 20261021 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 日本橋(八重洲〜日本橋〜茅場町)。OpenStreetMap のデータから組み立てる(tools/osm_to_city.py)。
  // 地図ファイルは読み込みの仕組みのために東京駅のものを使い、見た目と当たり判定は osm-city.js。
  nihonbashi: {
    ...commonMap,
    label: 'TOKYO',
    file: 'map/map_tokyoeki.glb',
    preview: 'picture/nihonbashi.png',
    cityData: 'map/nihonbashi-city.json?v=20261229-h6',
    demoRouteData: 'map/nihonbashi-demo-route.json?v=20261118-1',   // デモで周回する道すじ
    autoDriveMode: 'cityLoop',   // 道すじを周回(カーブの手前で減速)
    realLook: 'metro',      // 実写風の画面(js/real-looks.js)
    // 主な建物は PLATEAU(国土交通省 3D都市モデル)の本物の形に置き換える
    landmarkData: 'map/nihonbashi-landmarks.json?v=20261228-roof3',
    // 首都高・東京高速道路(KK線)は PLATEAU の橋梁モデルの形
    bridgeData: 'map/nihonbashi-bridges.json?v=20261217-dsm1',
    scale: 1,
    assetRevision: '20261022-tokyoeki-3',
    spawnSearchRadius: 40,
    roadMaterial: 'M06_Steel_Smoke',
    roadMaterialAliases: ['M06_Steel_Smoke'],
    supportSurfaceMode: 'drivable',
    loopMode: 'none',
    spawnSurfaceMode: 'mapSurface',
    spawnReference: 'fixed',
    // コレド日本橋の前(永代通り・大手町方面・一方通行3車線の真ん中の車線)
    spawnReferenceX: 398.4,
    spawnReferenceZ: -685.4,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: -2.035,
    treePlacement: { ...commonTrees, enabled: false, seed: 20261024 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  // 湘南(稲村ヶ崎〜大磯): 国道134号に沿った細長いステージ。OpenStreetMap から組み立てる
  wakkanai: {
    ...commonMap,
    label: '稚内',
    realLook: 'north',      // 実写風の画面(js/real-looks.js)。手順は docs/real-look.md
    tintedLights: true,     // 曲の空の色を、ゲーム側の明かりにも付けているマップ
    ignoreMapWallCollisions: true,
    file: null,
    surfaceData: 'map/wakkanai-land.bin',
    cityData: 'map/wakkanai-town.bin',
    preview: 'picture/wakkanai-city.webp',
    scale: 1,
    spawnSearchRadius: 40,
    roadMaterial: 'M06_Steel_Smoke',
    roadMaterialAliases: ['M06_Steel_Smoke'],
    supportSurfaceMode: 'drivable',
    loopMode: 'none',
    spawnSurfaceMode: 'mapSurface',
    spawnReference: 'fixed',
    starts: [
      { key: 'station', label: 'JR稚内駅', x: -4165.25, z: -1923, heading: -1.107149 },
      { key: 'saijo', label: 'スーパー西條', x: -2909.125, z: 305.25, heading: -0.223477 },
      { key: 'uronnai', label: 'ウロンナイ沢', x: -7259.375, z: -989.5, heading: -1.50194 },
      { key: 'koetoi', label: '声問岬', x: 1304.90, z: -1435.19, heading: -1.3868 },   // 自販機の正面 4m。自販機を 0 時として 9 時の方を向く(自販機は車の右)
    ],
    spawnReferenceX: -4165.25,
    spawnReferenceZ: -1923,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: -1.107149,
    treePlacement: { ...commonTrees, enabled: false, seed: 20261219 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
  shonan: {
    ...commonMap,
    dustNormalInterval: 0.04, dustHeavyInterval: 0.012,   // 砂煙の量(通常)。草地などの「少し」は main.js の groundDustAt
    label: '湘南',
    realLook: 'summer',     // 実写風の画面(js/real-looks.js)。手順は docs/real-look.md
    // 木・柵・街灯などの見た目の部品は当たり判定にしない(建物・水は osm-city の判定で止まる)
    ignoreMapWallCollisions: true,
    file: null,
    surfaceData: 'map/shonan-surfaces.json?v=20261228-1',
    preview: 'picture/shonan.png',
    cityData: 'map/shonan-city.json?v=20261228-1',
    scale: 1,
    assetRevision: '20261022-tokyoeki-3',
    spawnSearchRadius: 40,
    roadMaterial: 'M06_Steel_Smoke',
    roadMaterialAliases: ['M06_Steel_Smoke'],
    supportSurfaceMode: 'drivable',
    loopMode: 'none',
    spawnSurfaceMode: 'mapSurface',
    spawnReference: 'fixed',
    // スタート地点(コース選択の次に選ぶ)。向きは稲村ヶ崎・湘南大橋は大磯方面、大磯は稲村ヶ崎方面
    starts: [
      { key: 'inamuragasaki', label: '稲村ヶ崎', x: 9860.65, z: 822.78, heading: -1.762 },
      { key: 'shonanohashi', label: '湘南大橋', x: -3713.13, z: -1067.66, heading: -1.232 },
      { key: 'oiso', label: '大磯', x: -9751.81, z: 459.1, heading: 1.798 },   // 西湘バイパスの西の端
    ],
    // Y の自動運転: 行き先(大磯/稲村ヶ崎)まで国道134号を左側の車線で走る
    autoDriveMode: 'shonanRoute',
    routeData: 'map/shonan-routes.json?v=20261223-4',
    // 江の島だけ高低差(PLATEAU の地形 dem から)
    terrainData: 'map/shonan-terrain.json?v=20261222-1',
    spawnReferenceX: 9860.65,
    spawnReferenceZ: 822.78,
    spawnExactReference: true,
    spawnDirectionMode: 'configured',
    spawnHeading: -1.762,
    treePlacement: { ...commonTrees, enabled: false, seed: 20261025 },
    mapWhiteGlow: false,
    roadNightEmissive: false,
  },
};

// 榛名山(レトロ)は、実写風にする前の榛名山をそのまま残した版(メニューは Others。利用者の指示、2026-12-30)。haruna は実写風
MAP_CONFIGS.harunaRetro = { ...MAP_CONFIGS.haruna, label: '榛名山(レトロ)' };
MAP_CONFIGS.haruna = { ...MAP_CONFIGS.haruna, realLook: 'touge' };
// ルート66(初代)は元の区間 GLB の版をそのまま残す(メニューは Others)。route66 は作り直したリアル版(js/route66-map.js)
MAP_CONFIGS.route66Original = { ...MAP_CONFIGS.route66, label: 'ルート66(初代)' };
MAP_CONFIGS.route66 = {
  ...MAP_CONFIGS.moor,
  label: 'ルート66',
  realLook: 'desert',
  file: 'procedural:route66',
  preview: 'picture/route66.jpg',
  desertShake: true,
  dustTrail: true, dustColor: [40, 21, 11], dustColor2: [164, 133, 86],   // 砂漠を走ると、車の後ろに尾を引く砂煙。濃い茶色と従来の砂色の粒を半々(利用者の指示)。間の 1 色にすると地面と同じ色で見えない
  nonWallMaterialAliases: ['GunmaRoad'], drivableMaterialAliases: [],
  sandMaterialAliases: [],
  spawnReferenceX: 30,
  spawnReferenceZ: 0,
  // 右側通行。中央線から車線の中央まで 1.86m(進む向きの左が +)
  laneOffset: -1.86,
  spawnOffsetRight: -1.86,
};

// コース選択: まず分野(Cruising / Driving / Others)を選び、その分野のコースを選ぶ。desc はカードにマウスを重ねたときに出す紹介文
export const MENU_GROUPS = [
  { key: 'driving', label: 'Driving', desc: 'Enjoy Drift Driving.', courses: [
    ['akagi', 'あの漫画の舞台'],
    ['haruna', 'あの漫画の舞台'],
    ['harunako', 'あの漫画の舞台'],
    ['tokyo', '架空の都市コース'],
    ['fuji', 'あの有名サーキット'],
    ['indy', '適当オーバルコース'],
  ] },
  { key: 'cruising', label: 'Cruising', desc: 'Auto driving, chill and enjoy the music.', courses: [
    ['wakkanai', 'リアル・オープンワールド'],
    ['osaka', '夜の高速道路'],
    ['route66', 'アメリカの砂漠、過去の人力作品をリアル映像化'],
    ['shonan', '海辺の一本道'],
    ['sea', 'シンプルな一本道'],
    ['moor', 'イギリス・ヨークシャー'],
  ] },
  { key: 'others', label: 'Others', desc: 'Early works etc.', courses: [
    ['harunaRetro', 'あの漫画の舞台、初号作'],
    ['route66Original', 'アメリカの砂漠、初号作'],
    ['forest', '森のラリー＆ドリフト'],
    ['gunma', 'アップダウン＆ドリフトの試作品'],
    ['neoOriginal', '単なる一本道'],
    ['nihonbashi', 'オープンワールド、広すぎて開発放置中'],
  ] },
];
// コース選択のカードに「リアル映像」のシールを貼るコース(利用者の指示)
export const REAL_COURSES = new Set(['akagi', 'harunako', 'haruna', 'fuji', 'osaka', 'wakkanai', 'moor', 'route66', 'shonan', 'nihonbashi']);
// デモ: 1 マップ 2 分ずつ、ランダムに巡る(直近 5 回に出たマップは選ばない)。マップごとに曲・空・昼夜が決まっている
//  sky: 'default' = そのマップの初期の空のまま。sky: 'music' = musiclist.txt でその曲に紐づけた空(Music⇒Sky)。top / horizon = 空と地平線の色、clouds = 雲(1 / 2)、rain = 雨、night = 夜(星も出す)
export const DEMO_MAPS = [
  { course: 'sea', video: 'I7mI-HYHDbM', label: 'Elton John,Understanding Women (1992)', sky: 'music' },
  { course: 'moor', video: '1oUcmForp_E', label: 'Ryuichi Sakamoto,Wuthering Heights (1992)', sky: 'default' },
  { course: 'route66', video: 'N9JN4aqMduo', label: 'Jerry Wallace,Lovers Of The World マンダム～男の世界 (1970)', top: '8ecbef', horizon: 'eaf4fb', clouds: 1 },
  { course: 'neoOriginal', video: '2nywqC0LYtw', label: '薬師丸ひろ子,ステキな恋の忘れ方 (1985)', night: true },
  { course: 'tokyo', video: 'fNFzfwLM72c', label: "Bee Gees,Stayin' Alive (1977)", top: 'ca2f31', horizon: '7ba139', clouds: 1 },
  { course: 'indy', video: 'KRsg4sy9yqo', label: '井上陽水,今夜、私に (1988)', night: true },
  { course: 'fuji', video: '8SC7jU4kTRc', label: 'T-SQUARE,TRUTH (1987)', sky: 'default' },
  { course: 'akagi', video: 'fQxg16yG4oE', label: 'NIKO,Night of Fire (1997)', sky: 'default' },
  { course: 'nihonbashi', video: '3mIbWMIGkMM', label: '三善英史,雨 (1972)', top: '36789e', horizon: 'c1a450', rain: true, clouds: 2 },
  { course: 'shonan', video: '0P1FloeKyF0', label: 'サザンオールスターズ,真夏の果実 (1990)', top: 'd57e63', horizon: 'd2a252', clouds: 2 },
  { course: 'osaka', video: '0ynG0pWQIkg', label: '上田正樹,悲しい色やね (1983)', sky: 'default' },
  { course: 'harunako', video: 'IthrMLDxoCQ', label: 'Akira Senju,The Mystery Of Rampo (1995)', night: true },   // 榛名湖: マップの最初の曲。夜(このマップは夜間モードで始まる)
  { course: 'wakkanai', video: 'Jo5edOMBpmk', label: '手嶌葵,雪の降るまちを (2010)', sky: 'default' },   // 稚内: Y の自動運転と同じ一周の道を走る
  { course: 'haruna', video: 'NNaJxMutEIE', label: "Max Coveri,Running In The 90's (1998)", night: true },
  { course: 'gunma', video: '2T7TXVtGGFc', label: 'Yellow Magic Orchestra,Tong Poo (1978)', sky: 'default' },
  { course: 'route66Original', video: 'TMQeYF_xOxE', label: 'David Ferguson,The Housebuilding Song (2021)', sky: 'default' },
  { course: 'forest', video: 'AgHaGrZkkv4', label: 'The Doors,People Are Strange (1967)', sky: 'music' },
];
// メニューに出すコース。モンテカルロ(monaco)・メトロポリス(tokyoeki)は設定だけ残してメニューには出さない
export const COURSE_ORDER = MENU_GROUPS.flatMap((g) => g.courses.map(([key]) => key));
