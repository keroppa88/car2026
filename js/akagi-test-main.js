/*
 * VOX DRIVE — drive a voxel Toyota 86 around a plane scattered with voxel trees,
 * while AI cars discovered from the vox folder cruise on loops.
 *
 *   A: brake  S: accel  Space or Z: handbrake (drift)
 *   Up/Down: shift  Left/Right: steer  Mouse drag: camera
 */
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { decorateTokyoEki } from './tokyoeki-city.js?v=20261024-eki-29';
import { decorateOsmCity } from './osm-city.js?v=20270101-tk56';
import { realFilm } from './akagi-test-real-film.js?v=1';
import { LOOKS } from './akagi-test-real-looks.js?v=1';
import { autoCasters, groundLast } from './real-range.js?v=4';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';
import { VOX } from './vox.js';
import { silverPaint } from './silver-paint.js?v=2';
import { AUDIO } from './audio.js?v=20261224-furnace1';
import { buildSuzukaMap } from './suzuka-map.js?v=20260717-15';
import { CAR_CONFIGS, DEMO_MAPS, route66LocalX } from './game-config.js?v=20270101-a2';
import { CAR2_CPU_ROUTE } from './car2-route.js';
import { buildGunmaMap } from './gunma-map.js?v=20260927-moor-1';
import { createMountainAtmosphere, createCanopyShade } from './gunma-atmosphere.js?v=20261216-1';
import { createGunmaRoadsideForest } from './gunma-forest.js?v=20260925-endless-1';
import { buildGunmaTrafficPaths, sampleGunmaTrafficPath } from './gunma-traffic.js?v=20260925-endless-1';
import { buildMoorMap } from './moor-map.js?v=20261227-lean1';
import { buildFujiMap } from './fuji-map.js?v=20261226-woods';
import { buildOsakaMap } from './osaka-map.js?v=20261229-1';
import { createTailTrail } from './tail-trail.js?v=1';
import { createOsakaMob, placeParkedMobCars, buildMobCarGeos } from './osaka-mob.js?v=20261228-tk2';
import { buildAkagiMap } from './akagi-test-map.js?v=1';
import { buildNeoMap as buildOriginalMap, NEO_DRIVABLE_HALF, NIHON_CROSSINGS } from './neo-original-map.js';
import { createNeoCity as createOriginalCity } from './neo-original-city.js';
import { createMoorScenery } from './moor-scenery.js?v=20261227-lean1';
import { createMoorGrass } from './moor-real.js?v=7';
import { createMoorFog } from './moor-fog.js?v=thin3';
import { buildRoute66Map, createRoute66Desert } from './route66-map.js?v=28';
import { createRoute66Scenery } from './route66-scenery.js?v=20261202-1';

(function () {
  'use strict';

  // スマホ判定: スマホは PC PLAY ONLY(デモ観賞のみ)。
  const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const pageQuery = new URLSearchParams(location.search);
  // 同名のGLBを差し替えた場合も、連結コースの全区間を必ず同じ版で読み直す。
  const DEFAULT_SEQUENCE_MAP_ASSET_REVISION = '20260801-searoad01-06-lite';
  const COURSE_KEY = 'akagi';
  const MAP_CONFIG = {
    "rotationY": 0,
    "positionOffsetX": 0,
    "positionOffsetY": 0,
    "positionOffsetZ": 0,
    "centerMapXZ": false,
    "renderShadows": false,
    "edgeOutlines": false,
    "edgeOutlineColor": 3423042,
    "edgeOutlineOpacity": 0.28,
    "edgeOutlineThresholdDegrees": 32,
    "spawnSearchRadius": 20,
    "spawnOffsetX": 0,
    "spawnOffsetY": 0,
    "spawnOffsetZ": 0,
    "spawnOffsetRight": 0,
    "spawnHeading": -0.3302,
    "spawnHeadingOffset": 0,
    "spawnReference": "fixed",
    "spawnReferenceX": 1.86,
    "spawnReferenceZ": -0.42,
    "spawnExactReference": true,
    "spawnDirectionMode": "configured",
    "spawnSurfaceMode": "roadSurface",
    "loopMode": "none",
    "roadSeamAssistRatio": 1.25,
    "roadMotionStep": 0.15,
    "ignoreRoadTriangleWalls": true,
    "roadMaterial": "GunmaRoad",
    "roadMaterialAliases": [],
    "wallMaterialAliases": [],
    "nonWallMaterialAliases": [
      "GunmaShoulder",
      "GunmaGrass",
      "GunmaEdgeLine",
      "GunmaCenterLine",
      "GunmaGuardrail"
    ],
    "fallOutsideRoad": false,
    "supportSurfaceMode": "drivable",
    "blockOutsideDrivableSurface": true,
    "ignoreMapWallCollisions": false,
    "drivableSeamAssistRatio": null,
    "sandMaterialAliases": [],
    "blockedSurfaceMaterialAliases": [],
    "drivableMaterialAliases": [
      "GunmaShoulder",
      "GunmaGrass"
    ],
    "treeSurfaceMaterial": "F08",
    "treeSurfaceMaterialAliases": [
      "FF4863A5"
    ],
    "dustNormalInterval": 0.04,
    "dustHeavyInterval": 0.012,
    "label": "赤城山（テスト）",
    "realLook": "touge",
    "file": "procedural:akagi",
    "preview": "picture/akagi.png?v=20261117",
    "courseData": "map/akagi-course.json?v=20270101-1",
    "scale": 1,
    "starts": [
      {
        "key": "himeyuri",
        "label": "姫百合駐車場（のぼり）",
        "routeEnd": "goal",
        "reverse": true
      },
      {
        "key": "kankou",
        "label": "赤城山観光案内所（くだり）",
        "routeEnd": "start",
        "reverse": false
      }
    ],
    "laneOffset": 1.8,
    "autoDriveMode": "gunmaTouge",
    "treePlacement": {
      "enabled": false,
      "density": 0.015,
      "maxCount": 600,
      "minDistance": 4,
      "roadClearance": 1.5,
      "spawnExclusionRadius": 15,
      "maxSlopeDegrees": 35,
      "scaleMin": 0.85,
      "scaleMax": 1.2,
      "seed": 20261114
    },
    "mapWhiteGlow": false,
    "roadNightEmissive": false
  };
  // スタート地点を選べるコース(湘南): URL の start=... の地点から始める
  if (MAP_CONFIG.starts) {
    const s = MAP_CONFIG.starts.find((v) => v.key === pageQuery.get('start')) || MAP_CONFIG.starts[0];
    if (Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.heading)) {
      MAP_CONFIG.spawnReferenceX = s.x; MAP_CONFIG.spawnReferenceZ = s.z; MAP_CONFIG.spawnHeading = s.heading;
    }
    MAP_CONFIG.startKey = s.key;
  }
  // ぐんまーと嵐が丘は同じ仕組み(自動生成の2車線道路・終わりのないループ)で走る。
  // 街並み(neo)も同じ無限の輪の生成道路。一直線の二車線で、沿道は日本の街。
  const NEO_COURSE = COURSE_KEY === 'neoOriginal';   // 街並み
  const WAKKANAI_COURSE = COURSE_KEY === 'wakkanai';
  const OSM_COURSE = WAKKANAI_COURSE || COURSE_KEY === 'nihonbashi' || COURSE_KEY === 'shonan';   // 日本橋・湘南: OpenStreetMap から組み立てる街
  const TOKYOEKI_COURSE = COURSE_KEY === 'tokyoeki' || OSM_COURSE;   // 地図を使わず three.js で組み立てる街
  const OSAKA_COURSE = COURSE_KEY === 'osaka';
  if (OSAKA_COURSE) {   // 大阪: 自車のライト(スポットライト)は、ライトより 2.5m 以上低い所(高架の下の地面・柱・川)を照らさない(影の計算なしで、高架の路面を突き抜けないように)
    THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getSpotLightInfo( spotLight, geometry, directLight );',
      'getSpotLightInfo( spotLight, geometry, directLight );\n\t\tif ( dot( geometry.position - spotLight.position, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) < -2.5 ) directLight.color = vec3( 0.0 );');
  }   // 阪神高速1号環状線(閉じた高架の輪。富士と同じ走り方)
  const FUJI_COURSE = COURSE_KEY === 'fuji' || OSAKA_COURSE;   // 富士スピードウェイ(閉じたサーキット)
  // 赤城山(県道4号の下り)と、同じ作りの筑波山(フルーツライン)・榛名山(県道33号)。はじめと終わりがある1本道
  const HARUNA_COURSE = COURSE_KEY === 'haruna' || COURSE_KEY === 'harunaRetro';   // 榛名山(実写風と、その前の版)
  const AKAGI_COURSE = COURSE_KEY === 'akagi' || HARUNA_COURSE || COURSE_KEY === 'harunako';   // 榛名湖も同じ作り(一周の輪)
  const GRID_GROUND_COURSE = COURSE_KEY === 'moor' || COURSE_KEY === 'route66' || FUJI_COURSE || AKAGI_COURSE;   // 地面の高さを格子から直接読むコース
  const TOUGE_COURSE = COURSE_KEY === 'gunma' || COURSE_KEY === 'moor' || COURSE_KEY === 'route66' || NEO_COURSE || FUJI_COURSE || AKAGI_COURSE;
  // 地図を見るための視点(ホイールで遠くまで引ける・真上まで振れる・指している所の座標)。日本橋・湘南・富士
  const MAP_VIEW_COURSE = OSM_COURSE || FUJI_COURSE || AKAGI_COURSE;
  const WIDE_ZOOM_COURSE = MAP_VIEW_COURSE || COURSE_KEY === 'tokyo' || COURSE_KEY === 'gunma';   // マウスホイールで全体が見えるところまで引ける(首都高速・ぐんまーも)
  // 海岸線とルート66: 直線の区間をつなぐコース。CPU車の走らせ方を共有する。
  const ROUTE66_COURSE = COURSE_KEY === 'route66Original';   // 初代
  const DESERT_COURSE = COURSE_KEY === 'route66';              // リアル版(js/route66-map.js。嵐が丘と同じ走り方)
  const STRAIGHT_SEQUENCE_COURSE = COURSE_KEY === 'sea' || ROUTE66_COURSE;
  const DEBUG_MAP = pageQuery.get('debugMap') === '1';
  const DEMO_SEQUENCE = DEMO_MAPS.map((d) => d.course);   // デモのマップ(game-config.js の DEMO_MAPS。曲・空・昼夜もそこに)
  const DEMO_MAP = DEMO_MAPS.find((d) => d.course === COURSE_KEY) || null;
  const DEMO_SEQUENCE_ACTIVE = pageQuery.get('demo') === '1';
  // 直近5コースをURLで引き継ぎ、同じマップが6コース以内に再登場しないようにする。
  const DEMO_RECENT_COURSES = (pageQuery.get('demoRecentCourses') || '')
    .split(',').filter((course) => DEMO_SEQUENCE.includes(course)).slice(-5);
  const DEMO_BLOCKED_COURSES = new Set([...DEMO_RECENT_COURSES, COURSE_KEY]);
  // デモシェル(?demoShell=1)のiframeとして動いているか。曲名など、コース切替の
  // ページ再読込をまたいで出し続けるものはシェル側が受け持つ。
  const DEMO_EMBEDDED = pageQuery.get('demoEmbedded') === '1';
  // スマホのコース選択から開いたそのコースのデモ(?demoStay=1)。「戻る」を押すまで次のマップへ移らない。
  const DEMO_STAY = pageQuery.get('demoStay') === '1';
  const requestedDemoStage = Number.parseInt(pageQuery.get('demoStage') || '', 10);
  const courseDemoStage = DEMO_SEQUENCE.indexOf(COURSE_KEY);
  const DEMO_SEQUENCE_STAGE = Number.isInteger(requestedDemoStage)
    && requestedDemoStage >= 0
    && requestedDemoStage < DEMO_SEQUENCE.length
    && DEMO_SEQUENCE[requestedDemoStage] === COURSE_KEY
      ? requestedDemoStage
      : Math.max(0, courseDemoStage);
  const DEMO_SEQUENCE_STAGE_MS = 120000;   // 1 マップ 2 分(デモの外枠の中では、外枠が次のマップへ移す)
  const carParam = (pageQuery.get('car') || 'toyota86').toLowerCase();
  const PLAYER_CAR_KEY = Object.hasOwn(CAR_CONFIGS, carParam) ? carParam : 'toyota86';
  const MAP_GLTF = MAP_CONFIG.surfaceData || MAP_CONFIG.file;
  const GUNMA_SEED = Number.isFinite(Number(pageQuery.get('seed')))
    ? (Number(pageQuery.get('seed')) >>> 0 || Math.floor(Math.random() * 0xffffffff))
    : Math.floor(Math.random() * 0xffffffff);
  let gunmaCourse = null;
  let gunmaAtmosphere = null;
  let moorScenery = null, moorGrass = null;
  let moorFog = null;
  let route66Scenery = null, route66Desert = null;
  let neoCity = null;
  let tokyoEkiCity = null;   // 東京駅: 建物の窓など(decorateTokyoEki)
  let neoLastFreePos = null;   // 街並み: 建物にぶつかる前の最後の位置
  const NEO_CPU_VIEW_DISTANCE = 200;   // 街並み: CPU車を描く距離(m)
  // 街並み: 交わる道から幹線へつなぐ。交差点の中心を軸に、車の位置・向き・速さをまとめて90度回して
  // 置き直す(交わる道の上 → 交差点を直進した先の幹線の上)。カメラは車に付いて動くので流れない。
  //  - 区画の交差点: 交わる道の先には「直進した先の幹線」の写しが描いてある(nihon-town.js)。
  //    交わる道を NEO_CROSS_ALONG m 進んだ所で置き直す。前と両脇は写しと同じなので変わって見えない。
  //  - 最初の交差点(コンビニ区間): 写しが無いので、曲がり始め(交わる道の方へ NEO_CROSS_TURN 度)で置き直す。
  //    一度切り替えたら交差点を出るまで次の切り替えはしない。
  const NEO_CROSS_ALONG = 40, NEO_CROSS_BOX = 9, NEO_CROSS_TURN = 25;
  let neoCrossLock = false;
  // shift: 写しを奥へずらした長さ(nihon-town.js の GH_SHIFT)。最初の交差点は 0。
  function neoCrossRotate(c, side, shift = 0) {
    const along = player.pos.z * side;                           // 交わる道に沿った位置(交差点の中心から)
    const leftOffset = (player.pos.x - c) * side;                // 交わる道の中心から左への位置
    const forward = player.vel.z * side, lateral = player.vel.x * side;
    player.pos.x = c + along - shift;
    player.pos.z = -leftOffset;
    player.vel.x = forward;
    player.vel.z = -lateral;
    player.heading += Math.PI / 2 - (side > 0 ? 0 : Math.PI);
    neoLastFreePos = { x: player.pos.x, z: player.pos.z };
    car2LastRoadPos.copy(player.pos);
    document.body.dataset.neoCrossTransfers = String(
      Number(document.body.dataset.neoCrossTransfers || 0) + 1);
  }
  function neoCrossTransfer() {
    const period = gunmaCourse.seam.offset.x;
    const towardZ = Math.cos(player.heading);                    // 車の向きの z 成分(交わる道の向き)
    let inIntroBox = false;
    NIHON_CROSSINGS.forEach(([a, b], index) => {
      const c0 = (a + b) / 2;
      const c = c0 + Math.round((player.pos.x - c0) / period) * period;
      if (index === 0) {
        if (Math.abs(player.pos.x - c) > NEO_CROSS_BOX || Math.abs(player.pos.z) > NEO_CROSS_BOX) return;
        inIntroBox = true;
        if (neoCrossLock) return;
        if (Math.abs(towardZ) < Math.sin(THREE.MathUtils.degToRad(NEO_CROSS_TURN))) return;
        const side = Math.sign(towardZ);
        if (player.vel.z * side <= 0) return;
        neoCrossRotate(c, side);
        neoCrossLock = true;
        return;
      }
      if (Math.abs(player.pos.x - c) > 6) return;                // 交わる道の車道の上だけ
      const side = Math.sign(player.pos.z);
      if (Math.abs(player.pos.z) < NEO_CROSS_ALONG) return;
      if (player.vel.z * side <= 0 || towardZ * side < Math.SQRT1_2) return;   // 交差点から離れる向き(45度以内)
      neoCrossRotate(c, side, 6);
    });
    if (!inIntroBox) neoCrossLock = false;
  }
  const NEO_LAMPS_ON_METER = 0.16;   // 街並み: 地平線の明暗がこれ以下なら街の灯りを点ける
  const NEO_CPU_DETAIL_DISTANCE = 80;  // 街並み: これより遠いCPU車は箱で描く(m)
  // 街並み: 遠くのCPU車の代わりの箱。車体の長さ・幅に合わせ、色は車体の色の平均。
  function makeNeoCarProxy(ai) {
    const body = ai.tilt.children[0];
    const sum = new THREE.Color(0, 0, 0);
    let count = 0;
    body.traverse((o) => {
      if (!o.isMesh) return;
      const colors = o.geometry.attributes.color;
      if (colors) {
        const step = Math.max(1, Math.floor(colors.count / 400));
        for (let i = 0; i < colors.count; i += step) {
          sum.r += colors.getX(i); sum.g += colors.getY(i); sum.b += colors.getZ(i); count++;
        }
      } else if (o.material?.color) {
        sum.add(o.material.color); count++;
      }
    });
    const color = count ? sum.multiplyScalar(1 / count) : new THREE.Color(0x777777);
    // 前後のランプ(車体の前端・後端の光)を箱で隠さないよう、箱は車体より短くする。
    const length = (ai.group.userData.collideHalfLength ?? 2.1) * 2 * 0.8;
    const width = (ai.group.userData.collideHalfWidth ?? 0.9) * 2;
    const box = new THREE.Mesh(new THREE.BoxGeometry(width, 1.4, length),
      new THREE.MeshLambertMaterial({ color }));
    box.position.y = 0.7 - CAR_SINK;
    box.visible = false;
    ai.group.add(box);
    return { box, body };
  }
  let gunmaRoadsideForest = null;
  let tougeReal = null, lakeForest = null, gunmaCanopy = null, lakeLight = null, updateVisitors = null;
  const CAR2_MODE = COURSE_KEY === 'tokyo';
  const SUZUKA_MODE = false;
  let mapRoot = null;              // set when a custom map is loaded (ground raycasts)
  let roadMeshes = [];
  let wallMeshes = [];             // 地図ごとに明示された垂直壁材質
  let nonWallMeshes = [];          // 緑地・砂地など壁判定から除外する地表
  let sandMeshes = [];             // ドリフト時に濃い砂煙を発生させる地表
  let blockedSurfaceMeshes = [];   // 海面など進入禁止の地表
  let mapSurfaceMeshes = [];       // 色を問わないプレイヤー走行面候補
  let treeSurfaceMeshes = [];
  let mapSpawn = null;
  let mapBounds = null;
  let mapRoadBounds = null;
  let mapSequenceSeamZs = [];
  let mapSequenceLoopSeamZs = [];
  let mapLoopPortal = null;
  let mapLoopCount = 0;
  let seaSideCrossDebug = null;
  let seaGrassClimbDebug = null;
  let seaRoadGrassDebug = null;
  let indyBankCrossDebug = null;
  let seaSurfaceBridge = null;
  let mapWallCollisionCount = 0;
  // 首都高のすれ違い頻度を測るための積算（ユーザー車の走行距離と遭遇回数）。
  let car2CpuEncounterTotal = 0;
  let cpuOvertakeStartTotal = 0;
  // 出番待ちを含む首都高CPUの一覧と、次の出現までの残り秒数。
  const car2CpuPool = [];
  let car2CpuAppearIn = 0;
  let car2CpuAppearTotal = 0;
  let car2PlayerAvgSpeedKmh = 130;
  // ワープ検出: CPUが1フレームで進める距離を大きく超えて動いた最大値。
  let cpuWorstJumpMeters = 0;
  // CPUで観測された最大加速度(m/s^2)。ユーザー車上限の監視用。
  let indyCpuMaxAccelNow = 0;
  let tokyoCpuMaxAccelNow = 0;
  // 走行ラインへ引き戻したときの減速。回数と、1フレームで落ちた最大幅(km/h)。
  let tokyoCpuLinePullbacks = 0;
  let tokyoCpuMaxPullbackDropKmh = 0;
  let car2RoadWidthMeasured = false;
  let car2CpuRoute = null;
  let car2RouteDistances = null;
  let car2RouteLengthMeters = 0;
  let car2PlayerTravelMeters = 0;
  let car2PlayerTravelFromX;
  let car2PlayerTravelFromZ;
  let playerOnSand = false;
  // 砂煙の量(利用者の指示): 砂は通常、赤城山・榛名山・榛名湖の砂と草地、海岸線と嵐が丘の草地は少し。舗装は 0
  let playerDust = 0;
  const DUST_LIGHT = 0.4;
  function groundDustAt(surface) {
    const name = String([].concat(surface.object.material ?? [])[0]?.name ?? '').toLowerCase(), { x, z } = player.pos;
    if (AKAGI_COURSE) return name !== 'gunmaroad' && gunmaCourse?.dustAt?.(x, z) ? DUST_LIGHT : 0;
    if (COURSE_KEY === 'moor') return name === 'gunmashoulder' ? 1 : playerOnSand ? DUST_LIGHT : 0;   // 舗装のふちの泥と砂利は通常
    if (COURSE_KEY === 'sea') {   // 砂浜(道より 2m 以上低い)と、土手・野原の草地
      if (roadMeshes.includes(surface.object)) return 0;
      if (playerOnSand || (name.includes('wood_chips') && surface.point.y < -1.5)) return 1;
      return /wood_chips|soil_04|f0\d/.test(name) ? DUST_LIGHT : 0;
    }
    return playerOnSand ? 1 : 0;
  }
  let mapRayTop = 1000;
  let mapRayBottom = -1000;
  const mapDebugStats = { treesPlaced: 0, treeCandidatesExcluded: 0, treesExcludedByRoad: 0 };
  let car2RoadMeshes = roadMeshes; // 既存の首都高路外判定との互換参照
  let car2DrivableMeshes = [];     // 路面+白線(走行可能とみなす面)
  const car2VisualWraps = [];      // ループ地点の先に見せる前後1周分（表示専用）
  let car2VisualLoopSpanZ = 0;     // その前後コピーを置いたZ間隔（0ならループ無し）
  const sequenceLoopPreviewSurfaceMeshes = []; // ループ継ぎ目生成時だけ参照する表示面

  let BOUND_X_MIN = -290;          // playable area (m); extends east into the forest
  let BOUND_X_MAX = 710;
  let BOUND_Z = 290;
  const VOXEL_SCALE = 0.06;        // 1 voxel = 6 cm -> cars ~4.8 m long
  const TREE_SCALE = 0.08;

  // Cars are modeled along MagicaVoxel Y, which maps onto the three.js Z
  // axis; their nose points to -Z there, matching our forward (+Z at yaw 0)
  // without any extra yaw.
  const MODEL_YAW = 0;
  // Rest the tyres exactly on the ground; the tiny extra sink only closes
  // the light gap at glancing angles (the contact shadow does the rest).
  const CAR_SINK = 0.02;

  // デモ画面の状態。読み込み後はまずデモ(自動運転のドリフト回遊)になり、
  // ユーザーが何か操作するとゲーム開始。
  let demoActive = false;
  let startGame = function () {};   // init 内で本体を差し込む
  let gameSpawn = null;             // デモ解除時に戻る通常スポーン {x,y?,z,heading}
  let topView = false;               // 全マップ共通の真上からの全体表示
  let shonanTrafficVehicles = null;    // 湘南: CPU車に使う車種(読み込み後に入る)
  let bonnetView = 0;                // V: 0=通常 1=ボンネット 2=視点のみ(車体非表示)
  let hudState = 0;                  // G: 0=全表示 1=操作説明なし 2=メーターもなし
  let mirrorView = false;            // F: 画面上部のバックミラー
  let pauseMode = false;             // ESC: ゲーム一時停止(操作説明を表示)
  function applyPause() {
    const helpEl = document.getElementById('help');
    if (pauseMode) {
      for (const key of Object.keys(keys)) keys[key] = false;   // 押しっぱなし解除
      if (helpEl) helpEl.style.display = '';   // 表示切替で消していても出す
    } else if (helpEl) {
      syncHelp();
    }
    let overlay = document.getElementById('pause-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'pause-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:7;display:none;'
        + 'align-items:center;justify-content:center;pointer-events:none;'
        + 'background:rgba(8,14,20,0.35);color:#fff;font-weight:800;font-size:56px;'
        + 'letter-spacing:12px;text-shadow:0 2px 16px rgba(0,0,0,0.6);'
        + 'font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif;';
      overlay.textContent = 'PAUSE';
      document.body.appendChild(overlay);
    }
    overlay.style.display = pauseMode ? 'flex' : 'none';
    document.body.dataset.paused = String(pauseMode);
  }
  let wakLoop=null;
  // 稚内: 一周の自動運転の道へ車を乗せる(Y キーとデモで共通)
  function joinWakLoop(){
    wakLoop.join(player);
    const {x,z}=player.pos;
    tokyoEkiCity.setBlockFrom(x,z);
    player.pos.y=tokyoEkiCity.heightAt(x,z);
    neoLastFreePos={x,z};
    car2LastRoadPos.copy(player.pos);
    player.gear=5;
  }
  let autoDrive = false;             // Y: コース別の自動運転
  let autoIdx = -1;                  // 自動運転が追うウェイポイント
  let cityStuck = 0, cityLoopRoute = null, routeToLoop = null;   // TOKYO: 周回の道すじ / そこまでの道のりを探す
  let car2AutoRoute = null;          // 道路中央のライン(自動運転用)

  // B: 音声切替 0=エンジン音 1=車内音(mp3ループ) 2=無音
  // 車内音は 80km/h 未満= drive_on_freeway1.mp3 / 以上= drive_on_freeway2.mp3。
  // どのモードでもドリフト音(タイヤスクリーチ)は鳴らし続ける。
  let soundMode = OSAKA_COURSE ? 1 : 0;   // 阪神高速は、はじめから車内音(B を 1 回押した状態。利用者の指示)
  let interiorCurrent = 0;           // 再生中の車内音 (0=なし 1=低速 2=高速)
  // ループの継ぎ目を切らないため、車内音は Web Audio 側(AUDIO)で回す。
  // Audio要素の loop だと MP3 先頭の無音(約23ms)が毎周入って途切れる。
  const INTERIOR_LOW_URL = 'sound/' + encodeURIComponent('drive_on_freeway1.mp3');
  const INTERIOR_HIGH_URL = 'sound/' + encodeURIComponent('drive_on_freeway2.mp3');
  const controlPanelOpenSound = new Audio('sound/decision33.mp3');
  const controlPanelTabSound = new Audio('sound/decision44.mp3');
  AUDIO.setInteriorVolume(0.85);
  controlPanelOpenSound.preload = 'auto';
  controlPanelOpenSound.volume = 0.7;
  controlPanelTabSound.preload = 'auto';

  function playControlPanelSound(sound, type) {
    sound.pause();
    sound.currentTime = 0;
    document.body.dataset.controlPanelSound = type;
    sound.play().catch(() => {});
  }

  function stopInterior() {
    AUDIO.stopInterior();
    interiorCurrent = 0;
  }
  function applySoundMode() {
    AUDIO.setEngineMuted(soundMode !== 0);   // エンジンのみ消す(ドリフト音は残す)
    if (soundMode !== 1) stopInterior();
    // 80km/hの乗り換えで待たされないよう、低速・高速の両方を先にデコードしておく。
    else AUDIO.preloadInterior([INTERIOR_LOW_URL, INTERIOR_HIGH_URL]);
    document.body.dataset.soundMode = String(soundMode);
  }
  if (soundMode) applySoundMode();
  // 車内音の低速/高速切替。80km/h 前後でばたつかないよう±2km/hの余裕を持つ。
  function updateInteriorSound(speedKmh) {
    if (soundMode !== 1) return;
    let next = interiorCurrent;
    if (interiorCurrent !== 2 && speedKmh >= 82) next = 2;
    else if (interiorCurrent !== 1 && speedKmh <= 78) next = 1;
    else if (interiorCurrent === 0) next = speedKmh >= 80 ? 2 : 1;
    if (next === interiorCurrent) return;
    interiorCurrent = next;
    AUDIO.playInterior(next === 2 ? INTERIOR_HIGH_URL : INTERIOR_LOW_URL);
  }
  let topViewFrame = null;           // 現在のマップ外形（遅延計算）
  let crimMarker = null, selfMarker = null;   // 地図表示: 犯人=赤丸 / 自車=シアン丸
  let savedFog;                      // 地図表示中に退避するフォグ

  // 緊急指令(ミッション)の状態。ワンダーランドのみ。init 内で有効化する。
  let missionScenarios = [];        // [{ car:'nissan2.vox', msg:'...' }]
  let missionCpuCars = [];          // 読み込み済み CPU 車 [{url, mesh}]
  let missionRingWps = null;        // 犯人ルートのフォールバック
  let missionRoutes = null;         // 犯人が走る候補コース群(毎回ランダムに選ぶ)
  let missionEnabled = false;
  let missionHit = false;           // このフレームで犯人車に接触したか
  const mission = { phase: 'off', queue: [], active: null, nextAt: 0 };  // off/waiting/active/done

  // ------------------------------------------------------------- input ----
  let pedestrian=null;
  let walkingHelp=true;
  function syncHelp(){
    const visible=pedestrian?.active ? walkingHelp : hudState===0;
    document.getElementById('help').style.display=visible?'':'none';
  }
  const keys = {};
  // 方向指示器: 0=消灯 / -1=左 / 1=右。点いている間は約0.8秒周期で点滅する。
  let turnSignal = 0, turnSignalTime = 0;
  const turnSignalSprites = { left: [], right: [] };
  // 方向指示器の音(カチカチ)。点いている間は繰り返し鳴らし、消したら止める。
  const winkerSound = new Audio('sound/winker.mp3');
  winkerSound.preload = 'auto';
  winkerSound.loop = true;
  winkerSound.volume = 0.8;
  // 曲がり終えたら自動で消す: 点けてからの向きの変化を足し合わせ、
  // 指示した側へ約55度以上曲がって、ハンドルが戻った(向きの変化が小さくなった)所で消す。
  let turnSignalTurned = 0, turnSignalLastHeading = null;
  function setTurnSignal(next) {
    turnSignal = next;
    turnSignalTime = 0;
    turnSignalTurned = 0;
    turnSignalLastHeading = null;
    if (next) {
      winkerSound.currentTime = 0;
      winkerSound.play().catch(() => {});
    } else {
      winkerSound.pause();
    }
  }
  let shiftUp = false, shiftDown = false;
  window.addEventListener('keydown', (e) => {
    // 通常・強制再読み込みは降車中もブラウザに渡す。
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyR' || e.key.toLowerCase() === 'r')) return;
    AUDIO.unlock();
    const k = e.key;
    // 4コースデモは何かキーを押すとタイトルへ戻る。
    // スマホは従来どおり鑑賞専用とし、端末由来のキーでは終了させない。
    if (demoActive && DEMO_SEQUENCE_ACTIVE) {
      if (!IS_MOBILE) exitDemoSequenceToTitle();
      e.preventDefault();
      return;
    }
    // car2のデモ画面: 何かのボタンでタイトルへ戻る
    if (demoActive && CAR2_MODE) {
      if (!IS_MOBILE) exitCar2Demo();   // スマホはデモを見せるだけ
      e.preventDefault();
      return;
    }
    // M: 音楽選択モード(開いている間は運転を停止し、キーはメニューが消費)
    if (!e.repeat && k.toLowerCase() === 'm') {
      if (musicMode) {
        closeMusicMenu();
      } else {
        playControlPanelSound(controlPanelOpenSound, 'open');
        openMusicMenu();
      }
      e.preventDefault();
      return;
    }
    if (musicMode) {
      if (k === 'Escape') { closeMusicMenu(); return; }
      if (k.startsWith('Arrow') || k === 'Enter' || k === ' ') e.preventDefault();
      musicKeydown(k, e.repeat);
      return;
    }
    if (destMenuOpen) {   // 行き先の窓: ↑↓ で選び Enter で決定、ESC でやめる
      e.preventDefault();
      if (k === 'Escape') closeDestMenu();
      else if (k === 'ArrowUp' || k === 'ArrowDown') { destSel = (destSel + 1) % DESTS.length; paintDest(); }
      else if (k === 'Enter' || k === ' ') chooseDest(DESTS[destSel][0]);
      else if (k === '1' || k === '2') chooseDest(DESTS[Number(k) - 1][0]);
      return;
    }
    // ESC: ゲーム一時停止(操作説明パネルを表示)。もう一度押すと再開。
    if (!e.repeat && k === 'Escape') {
      pauseMode = !pauseMode;
      applyPause();
      return;
    }
    if (pauseMode) return;               // 一時停止中は運転キーを受け付けない
    if (demoActive) { startGame(); return; }   // 何かキーでゲーム開始
    if(pedestrian && player.group && !window.__devTool?.on && !topView){
      const name=k.toLowerCase();
      if(name==='h' && !e.ctrlKey && !e.metaKey){
        e.preventDefault();
        if(!e.repeat && pedestrian.toggle()){
          syncHelp();
          autoDrive=false;document.body.dataset.autoDrive='false';
          shiftUp=shiftDown=false;
          for(const key in keys)keys[key]=false;
          cam.dragging=cam.panning=false;
        }
        return;
      }
      if(pedestrian.active && !['i','o','j','k','l','m'].includes(name)){
        if(!e.repeat){
          if(name==='g'){walkingHelp=!walkingHelp;syncHelp();}
          else pedestrian.key(name,e.shiftKey);
        }
        e.preventDefault();return;
      }
    }
    if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
    if (!e.repeat) {
      if (k === 'ArrowUp') shiftUp = true;
      if (k === 'ArrowDown') shiftDown = true;
      if (k.toLowerCase() === 'n') { nightMode = !nightMode; lampOverride = null; applyNight(); }
      if (k.toLowerCase() === 'p') {
        // 今の点灯状態を反転させる。夜間モード・曲ごとの空の暗さより優先。
        const next = !vehicleLightsShouldBeVisible();
        lampOverride = next === autoVehicleLightsVisible() ? null : next;
        refreshLampVisibility();
      }
      if (k.toLowerCase() === 'b') { soundMode = (soundMode + 1) % 3; applySoundMode(); }
      // Q: 地図。1回目=全体 / 2回目=自車を中心に拡大 / 3回目=消す
      if (k.toLowerCase() === 'q') cycleMiniMap();
      // U: 開発ツール(線・塗りつぶしで座標を書き出す)の表示/非表示。開発用なので操作説明には出さない
      if (MAP_VIEW_COURSE && k.toLowerCase() === 'u') toggleDevTool();
      // E: 右の方向指示器 / W: 左の方向指示器(全マップ)。同じキーでもう一度押すと消える。
      if (k.toLowerCase() === 'e') setTurnSignal(turnSignal === 1 ? 0 : 1);
      if (k.toLowerCase() === 'w') setTurnSignal(turnSignal === -1 ? 0 : -1);
      // V: 通常 → ボンネットカメラ → 視点のみ(車体非表示・マウスで視点操作) → 通常
      if (k.toLowerCase() === 'v') switchBonnetView();
      // 曲操作は運転中も有効。I/O で前の曲/次の曲。
      if (k.toLowerCase() === 'j') musicSeek(-10);
      if (k.toLowerCase() === 'k') musicTogglePlay();
      if (k.toLowerCase() === 'l') musicSeek(10);
      if (k.toLowerCase() === 'i') playPrev();
      if (k.toLowerCase() === 'o') playNext(false);
      if (k.toLowerCase() === 'f') {
        mirrorView = !mirrorView;
        const frame = document.getElementById('mirror-frame');
        if (frame) frame.style.display = mirrorView ? 'block' : 'none';
      }
      if (k.toLowerCase() === 'y' && MAP_CONFIG.autoDriveMode === 'shonanRoute') {
        // 湘南: 自動運転中なら止める。止まっていれば行き先を選ぶ
        if (autoDrive) { autoDrive = false; document.body.dataset.autoDrive = 'false'; }
        else openDestMenu();
      } else if (k.toLowerCase()==='y' && wakLoop && player.group) {
        autoDrive=!autoDrive;
        if(autoDrive)joinWakLoop();
        document.body.dataset.autoDrive=String(autoDrive);
        document.body.dataset.autoDriveMode='wakkanaiClockwise';
      } else if (k.toLowerCase() === 'y' && car2AutoRoute?.length >= 2) {
        autoDrive = !autoDrive;
        autoIdx = -1;                // 次フレームで最寄り地点から追従を開始
        if (cityLoopRoute && autoDrive) car2AutoRoute = routeToLoop(tokyoEkiCity.roads(), cityLoopRoute, player.pos.x, player.pos.z, player.heading) || cityLoopRoute;
        if (autoDrive && MAP_CONFIG.autoDriveMode === 'indyBankDrift') {
          snapPlayerToIndyAutoRoute();
        }
        document.body.dataset.autoDrive = String(autoDrive);
        document.body.dataset.autoDriveMode =
          MAP_CONFIG.autoDriveMode ?? (CAR2_MODE ? 'tokyoCruise130' : 'none');
      }
      if (k.toLowerCase() === 'g') {
        // 表示切替 5状態:
        //   0=操作表+音楽+スピード / 1=音楽+スピード / 2=スピードのみ
        //   3=音楽のみ / 4=何もなし → 0 へ戻る
        hudState = (hudState + 1) % 5;
        const helpEl = document.getElementById('help');
        const meterEl = document.getElementById('meter');
        if (helpEl) helpEl.style.display = hudState === 0 ? '' : 'none';
        if (meterEl) meterEl.style.display = hudState <= 2 ? '' : 'none';
        updateNowPlayingVisibility();   // 音楽(曲名)は 0/1/3 で表示
      }
    }
    keys[k.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  // ------------------------------------------------------------ helpers ---
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Deterministic PRNG so trees land in the same place every run.
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeGroundTexture() {
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#79a054';
    ctx.fillRect(0, 0, size, size);
    const img = ctx.getImageData(0, 0, size, size);
    const rnd = mulberry32(1234);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rnd() - 0.5) * 26;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n * 0.7;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(150, 88);         // square texels on the 2400x1400 ground
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ------------------------------------------------------------- scene ----
  const summer = COURSE_KEY === 'shonan';
  const lakePhoto = COURSE_KEY === 'harunako' && pageQuery.get('hi8') !== '0';
  const tapeTown = WAKKANAI_COURSE && pageQuery.get('hi8') !== '0';
  const video8 = tapeTown && (pageQuery.get('hi8') === 'sd' || (WAKKANAI_COURSE && !pageQuery.has('hi8')));
  const tapeScale = () => video8
    ? Math.min(1, 432 / window.innerHeight, 768 / window.innerWidth)
    : Math.min(1, 810 / window.innerHeight, 1440 / window.innerWidth);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const sharpCar = WAKKANAI_COURSE && video8 && renderer.capabilities.isWebGL2;
  const carScale = () => Math.min(window.devicePixelRatio,2,1920/window.innerWidth,1080/window.innerHeight);
  // 街並みは建物が多くて重いので、画面の細かさの上限を1倍(高解像度画面でも等倍)にする。
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, NEO_COURSE || OSAKA_COURSE ? 1 : 2));   // 大阪も等倍(建物が多くて重い)
  if (tapeTown) renderer.setPixelRatio(sharpCar ? carScale() : tapeScale());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = MAP_CONFIG.renderShadows !== false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.dataset.mapShadows = renderer.shadowMap.enabled ? 'enabled' : 'disabled';
  document.body.dataset.mapFallOutsideRoad = String(Boolean(MAP_CONFIG.fallOutsideRoad));
  document.body.dataset.playerFallingOutsideRoad = 'false';
  document.body.dataset.cpuPlayerCollision =
    STRAIGHT_SEQUENCE_COURSE || TOUGE_COURSE ? 'disabled' : 'enabled';
  document.body.dataset.mapWallCollisions =
    MAP_CONFIG.ignoreMapWallCollisions ? 'disabled' : 'enabled';
  document.body.dataset.mapDrivableSeamAssistRatio =
    Number.isFinite(MAP_CONFIG.drivableSeamAssistRatio)
      ? String(MAP_CONFIG.drivableSeamAssistRatio)
      : 'road-only';
  // Soften only the video, leaving instruments, map and menus sharp.
  // 実写風の画面: マップの設定(game-config.js の realLook)で選ぶ。どのマップでも URL に look=summer / look=north を付けると試せる。hi8=0 で切れる
  const realLook = !renderer.capabilities.isWebGL2 || pageQuery.has('hi8') ? null : LOOKS[pageQuery.get('look')] ? pageQuery.get('look') : MAP_CONFIG.realLook || null;
  const TOUGE_REAL = realLook === 'touge' && (COURSE_KEY === 'akagi' || COURSE_KEY === 'haruna');   // 峠の実写風(赤城山・榛名山)。榛名山は赤城山の作りのまま、コースと建物だけがちがう
  if (summer && !realLook && pageQuery.get('hi8') !== '0') renderer.domElement.style.filter = 'saturate(.87) contrast(1.06) brightness(1.035) sepia(.035)';
  if (tapeTown && !sharpCar) renderer.domElement.style.filter = WAKKANAI_COURSE
    ? 'contrast(1.02) brightness(1.04)'
    : 'saturate(.70) contrast(.94) brightness(1.045) sepia(.075) blur(.42px)';
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // ぐんまーも初期の空は #8ecbef、地平線 #eaf4fb、雲1(下の weatherCloudMode)。
  // 嵐が丘は低い雲の曇り空。
  // ルート66は元ゲームの初期色(#9bbae8、上空はその0.42倍)。霧は砂漠の茶色で、
  // 遠くの地面が空に溶けず地平線がくっきり出るようにする。
  const SKY = COURSE_KEY === 'moor' ? 0x9aa2a6 : DESERT_COURSE ? 0x7db8e6 : ROUTE66_COURSE ? 0x414e61
    : 0x8ecbef;
  scene.background = new THREE.Color(SKY);
  scene.fog = ROUTE66_COURSE
    ? new THREE.FogExp2(0xc0aa8a, 0.003)
    // 街並みは前方約400mまで街を組み立てるので、そこで見えなくなるよう霞ませる。
    : NEO_COURSE ? new THREE.Fog(SKY, 150, 400)
      : new THREE.Fog(SKY, 130, 480);

  // near=0.5 keeps enough depth precision at 300 m for the thin road layers
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, HARUNA_COURSE || COURSE_KEY === 'harunako' ? 30000 : FUJI_COURSE || AKAGI_COURSE || OSM_COURSE ? 12000 : DESERT_COURSE ? 14000 : TOUGE_COURSE ? 2200 : 1200);   // 榛名山は遠くの山並み(25km)まで

  // 色付きの強い環境光はマテリアル色を青白く飽和させるため、昼は中立色で抑える。
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6f7168, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0.85);
  sun.castShadow = MAP_CONFIG.renderShadows !== false;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.camera.left = -55;
  sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55;
  sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  scene.add(sun.target);
  // 秋名湖: 3 月の 14 時ごろの榛名湖の太陽(高さ約 43°、南西)。湖のきらめきもこの向き(map の sun と同じ値)。ほかのコースは今まで通り
  const SUN_DIR = realLook ? new THREE.Vector3(...LOOKS[realLook].sun).normalize() : summer ? new THREE.Vector3(-.18,.906,.38).normalize() : COURSE_KEY === 'harunako' ? new THREE.Vector3(-0.526, 0.682, 0.508).normalize() : (tapeTown ? new THREE.Vector3(34, 68, 66) : new THREE.Vector3(28, 90, 18)).normalize();

  // ------------------------------------------------------------ weather ---
  // コントロールパネルから変更する上空色・地平線色。昼夜照明とは独立して保持し、
  // 夜へ切り替えたときは同じ色相を暗くして反映する。
  const weatherTopColor = new THREE.Color(SKY);
  const weatherHorizonColor = new THREE.Color(
    COURSE_KEY === 'moor' ? 0xd1d5d4 : DESERT_COURSE ? 0xdbecf6 : ROUTE66_COURSE ? 0x9bbae8
      : 0xeaf4fb);
  // ルート66の既定の空: パネル値で スカイ 色調60・彩度95・明暗60、
  // ホライゾン 色調55・彩度40・明暗80(明暗は 0.10+値×0.88 の明度)、雲A。
  if (ROUTE66_COURSE) {
    weatherTopColor.setHSL(0.60, 0.95, 0.1 + 0.60 * 0.88);
    weatherHorizonColor.setHSL(0.55, 0.40, 0.1 + 0.80 * 0.88);
  }
  if (OSAKA_COURSE) {   // 大阪の既定の空(曲に空の色がない時・デモ): 夜の紺色。表示はこの明るさの 1/4(利用者: もっと暗く)
    weatherTopColor.setHSL(0.63, 0.5, 0.12);
    weatherHorizonColor.setHSL(0.6, 0.35, 0.32);
  }
  const weatherTopHsl = { h: 0, s: 0, l: 0 };
  const weatherHorizonHsl = { h: 0, s: 0, l: 0 };
  weatherTopColor.getHSL(weatherTopHsl);
  weatherHorizonColor.getHSL(weatherHorizonHsl);
  // 既定の明るさ。デモで曲ごとに暗くした後、通常の曲へ戻す時に使う。
  const WEATHER_DEFAULT_TOP_L = weatherTopHsl.l;
  const WEATHER_DEFAULT_HORIZON_L = weatherHorizonHsl.l;
  let weatherColorTarget = 'sky';       // sky / horizon
  // 単色指定の曲だけtrue。空をグラデーションではなくベタ塗り2色にする。
  let weatherFlatSky = false;
  let weatherRain = false;
  let weatherStars = false;
  let weatherCloudMode = TOUGE_COURSE || ROUTE66_COURSE ? 1 : 0;   // 0=なし、1=雲1、2=雲2
  let weatherDimVehicleLights = false;
  let weatherRainSystem = null;
  let weatherStarSystem = null;
  let weatherSmallStarSystem = null;
  const WEATHER_RAIN_LENGTH = 1.1;

  function writeWeatherRainDrop(positions, offset, x, y, z) {
    positions.set([
      x, y, z,
      x - 0.15, y - WEATHER_RAIN_LENGTH, z + 0.25,
    ], offset);
  }

  const weatherSkyUniforms = {
    topColor: { value: weatherTopColor.clone() },
    horizonColor: { value: weatherHorizonColor.clone() },
    horizonBandColor: { value: weatherHorizonColor.clone() },
    // 1で空のグラデーションをやめ、地平線色と上空色のベタ塗り2色に分ける。
    flatSky: { value: 0 },
  };
  const weatherSkyDome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 40, 20),
    new THREE.ShaderMaterial({
      uniforms: weatherSkyUniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 topColor,horizonColor,horizonBandColor;
        uniform float flatSky;
        varying vec3 vDir;
        void main(){
          float h=clamp(normalize(vDir).y,0.0,1.0);
          // 地平線が占める範囲も、上空色へ混ざる範囲も、それぞれ半分にする。
          // 上空色へ到達するのはh=0.11。境目の高さは従来の半分。
          float bandBlend=smoothstep(0.0,0.04,h);
          float topBlend=smoothstep(0.00625,0.11,h);
          // 単色はグラデーションをやめ、地平線色と上空色をベタ塗りで分離する。
          bandBlend=mix(bandBlend,1.0,flatSky);
          topBlend=mix(topBlend,step(0.055,h),flatSky);
          vec3 lowColor=mix(horizonBandColor,horizonColor,bandBlend);
          gl_FragColor=vec4(mix(lowColor,topColor,topBlend),1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
  );
  weatherSkyDome.renderOrder = -2;
  weatherSkyDome.frustumCulled = false;
  scene.add(weatherSkyDome);

  function currentWeatherHsl() {
    return weatherColorTarget === 'horizon' ? weatherHorizonHsl : weatherTopHsl;
  }
  // 大阪は夕方・夜・夜明けだけ(利用者の指示): 曲の空が明るい(昼)ときは、地平線を夕焼けの色に寄せて暗くし、上空も暗くする。
  // 暗い空(夜の曲)はそのまま。ビルが常に薄暗くなるよう、地平線の明るさに上限をつける
  const OSAKA_SKY_TOP_MAX = 0.24, OSAKA_SKY_HORIZON_MAX = 0.25;
  const osakaTopHsl = { h: 0, s: 0, l: 0 }, osakaHorizonHsl = { h: 0, s: 0, l: 0 };
  const OSAKA_DAY_TOP = { h: 0.58, s: 0.55, l: 0.62 }, OSAKA_DAY_HORIZON = { h: 0.56, s: 0.35, l: 0.86 };   // 開発ツール中の昼の空(曲の空に関係なく晴れた昼)
  function skyTopHsl() {
    if (OSAKA_COURSE && osakaDay) return OSAKA_DAY_TOP;
    if (!OSAKA_COURSE) return weatherTopHsl;
    Object.assign(osakaTopHsl, weatherTopHsl);
    if (osakaTopHsl.l > OSAKA_SKY_TOP_MAX) { osakaTopHsl.l = OSAKA_SKY_TOP_MAX; osakaTopHsl.h = 0.66; osakaTopHsl.s = Math.min(osakaTopHsl.s, 0.45); }   // 暮れた紺色
    return osakaTopHsl;
  }
  function skyHorizonHsl() {
    if (OSAKA_COURSE && osakaDay) return OSAKA_DAY_HORIZON;
    if (!OSAKA_COURSE) return weatherHorizonHsl;
    Object.assign(osakaHorizonHsl, weatherHorizonHsl);
    if (osakaHorizonHsl.l > OSAKA_SKY_HORIZON_MAX) {
      const t = clamp((weatherHorizonHsl.l - OSAKA_SKY_HORIZON_MAX) / 0.4, 0, 1);   // 明るい昼の空ほど夕焼けの色に
      osakaHorizonHsl.l = OSAKA_SKY_HORIZON_MAX; osakaHorizonHsl.h = osakaHorizonHsl.h + (0.06 - osakaHorizonHsl.h) * t; osakaHorizonHsl.s = Math.max(osakaHorizonHsl.s, 0.55 * t);
    }
    return osakaHorizonHsl;
  }
  function applyWeatherSky() {
    const tH = skyTopHsl(), hH = skyHorizonHsl();
    weatherTopColor.setHSL(tH.h, tH.s, tH.l);
    weatherHorizonColor.setHSL(hH.h, hH.s, hH.l);
    const top = weatherTopColor.clone();
    const horizon = weatherHorizonColor.clone();
    osakaFogHorizon = null;
    if (OSAKA_COURSE ? !osakaDay : nightMode) {
      // 大阪: 夜の暗さが基本。地平線には夕焼け・夜明けの光が少し残る(曲の空が明るいほど、地平線の光が見える)
      top.multiplyScalar(OSAKA_COURSE ? (nightMode ? 0.09 : 0.108) : 0.075);   // 大阪で N を押すと空も 2 割明るく
      horizon.multiplyScalar(OSAKA_COURSE ? (nightMode ? 0.42 : 0.5) : 0.12);
      if (OSAKA_COURSE) {   // 大阪(大都市の夜): 空の色は曲の設定のまま暗く(上空は地平線より暗く)。道路・建物の明るさは変えない
        const k = 1;
        // 色あいは曲ごとの空の色から(地平線は曲の地平線の色、上空は曲の空の色)。明るさだけ夜の都市の明るさに変える(利用者の指示)
        // 曲ごとの空の設定をそのまま使い、明るさだけ 1/4 に(上限 25%)。利用者の指示
        const sT = weatherTopHsl, sH = weatherHorizonHsl;
        const lH = Math.min(0.25, sH.l / 4 * k), lT = Math.min(0.25, sT.l / 4 * k);
        top.setHSL(sT.h, sT.s, lT);
        horizon.setHSL(sH.h, sH.s, lH);
        osakaFogHorizon = horizon.clone();   // 霞(遠くのビル・道路にかかる色)は N を押しても変えない
        if (!nightMode) {   // N を押した時: 空だけ、鮮やかさと明るさを倍に(地平線も)。ビル・道路は暗いまま(利用者の指示)
          top.setHSL(sT.h, Math.min(1, sT.s * 2), Math.min(0.55, lT * 2.2));   // 明るさは倍からさらに 1 割上げる(利用者の指示)
          horizon.setHSL(sH.h, Math.min(1, sH.s * 2), Math.min(0.55, lH * 2.2));
        }
      }
    }
    // 地表のモヤの色。嵐が丘は曇り空の下の、少し緑がかった灰色。
    const gunmaHaze = new THREE.Color(COURSE_KEY === 'moor' ? 0x9ea596 : 0xaebdb4);
    // 空の明るさ(1 = いつもの昼、0 = 曲で空を暗くして車のライトがつく暗さ)。暗いほどモヤ・遠景の山も夜に近い暗さに(白く光って見えないように)
    const skyShade = clamp((Math.max(skyTopHsl().l, skyHorizonHsl().l) - 0.45) / (0.894 - 0.45), 0, 1);
    gunmaHaze.multiplyScalar((OSAKA_COURSE ? !osakaDay : nightMode) ? 0.12 : 0.12 + 0.88 * skyShade);
    gunmaHaze.lerp(horizon, 0.18);
    if (TOUGE_COURSE && gunmaCourse?.mistColor) {
      gunmaCourse.mistColor.copy(gunmaHaze);
    }
    weatherSkyUniforms.topColor.value.copy(top);
    weatherSkyUniforms.horizonColor.value.copy(horizon);
    // 街並みは地表のモヤを使わず、道路の奥も地平線の色(パネルで変えた色・夜の暗さ)に合わせる。
    gunmaCourse?.setAir?.(horizon, nightMode ? .05 : .05 + .95 * skyShade);
    const hazeForCourse = TOUGE_COURSE && !NEO_COURSE && !DESERT_COURSE ? gunmaHaze : horizon;
    weatherSkyUniforms.horizonBandColor.value.copy(hazeForCourse);
    weatherSkyUniforms.flatSky.value = weatherFlatSky ? 1 : 0;
    // 選んでいる側(空/地平線)の色をそのまま16進で見せる。夜の減光は反映しない。
    const pickedColor = weatherColorTarget === 'horizon'
      ? weatherHorizonColor
      : weatherTopColor;
    const colorCode = `#${pickedColor.getHexString()}`;
    if (weatherColorCodeEl) weatherColorCodeEl.textContent = colorCode;
    document.body.dataset.weatherColorCode = colorCode;
    scene.background.copy(top);
    // 峠(榛名山・赤城山など): 遠景の山のモヤを空の明るさに合わせる(曲で空を暗くして車のライトがつく暗さで、夜と同じ濃いグレー)
    gunmaCourse?.setFarShade?.(skyShade);
    const fog = scene.fog || savedFog;
    if (fog && ROUTE66_COURSE) {
      // 砂漠と同じ色。夜は同じ色相のまま暗くする。
      if (nightMode) fog.color.setHex(ROUTE66_NIGHT_GROUND);   // 夜: 近くの暗い地面と同じ色(地平線に明るい線を残さない)
      else fog.color.setHex(0xc0aa8a).multiplyScalar(route66DesertShade());
    } else if (fog) fog.color.copy(OSAKA_COURSE && osakaFogHorizon ? osakaFogHorizon : hazeForCourse);
    cloudUniforms.uSkyColor.value.copy(top);
    cloudUniforms.uSkyHor.value.copy(horizon);
    document.body.dataset.weatherSkyTarget = weatherColorTarget;
    document.body.dataset.weatherSkyHsl =
      `${weatherTopHsl.h.toFixed(3)},${weatherTopHsl.s.toFixed(3)},${weatherTopHsl.l.toFixed(3)}`;
    document.body.dataset.weatherHorizonHsl =
      `${weatherHorizonHsl.h.toFixed(3)},${weatherHorizonHsl.s.toFixed(3)},${weatherHorizonHsl.l.toFixed(3)}`;
    updateWeatherVehicleLights();
  }

  // ルート66の砂漠(遠景の面と霧)の明るさ。地平線の明暗に連動させ、
  // 地平線を暗くした時に砂漠だけ明るい線として残らないようにする。
  // 既定の地平線(明暗80)で1、最低値で0.03(近くの暗い地面と同じくらい)。
  const ROUTE66_NIGHT_GROUND = 0x252422;   // 夜の砂漠の遠く(霧・延長面)の色。ライトの当たらない近くの地面と同じ明るさ
  // ルート66で夜と同じ見た目にするか: 夜モード、または空が車のライトがつく暗さ(空・地平線とも明暗 40% 以下)
  function route66Dark() {
    return nightMode || Math.max(clamp((weatherTopHsl.l - 0.1) / 0.88, 0, 1), clamp((weatherHorizonHsl.l - 0.1) / 0.88, 0, 1)) <= 0.4;
  }
  function route66DesertShade() {
    if (nightMode) return 0.12;
    const t = clamp((weatherHorizonHsl.l - 0.1) / (0.804 - 0.1), 0, 1);
    return 0.03 + (1 - 0.03) * t;
  }

  // ------------------------------------------------------------ clouds ----
  // 昼間の青空に雲を表示する(ffffx.html の雲ドームを流用。fbmノイズの天球)。
  const CLOUD_CFGS = [
    {
      cov: 0.40, soft: 0.28, scale: 1.2, stretch: 1.0, warp: 1.6,
      detail: 0.8, proj: 0.06, minY: 0.18, band: 0.10,
      flowBase: 0.05, flowSpeed: 0.002, drift: 0,
      shadow: 0.8, litSky: 0.5, shadowSky: 0.5, opacity: 0.9,
    },
    {
      cov: 0.45, soft: 0.22, scale: 1.8, stretch: 0.4, warp: 2,
      detail: 0.5, proj: 0.06, minY: 0.30, band: 0.10,
      flowBase: 0, flowSpeed: 0.001, drift: 0.025,
      shadow: 0.85, litSky: 0.5, shadowSky: 0.5, opacity: 0.85,
    },
  ];
  // 嵐が丘の雲1は、空一面に低く垂れこめる灰色の雲。
  // scaleを小さくすると頭上の雲が大きく見え、projを小さくすると地平線へ
  // 強く圧縮されるので、雲の層が低い位置にあるように見える。
  if (COURSE_KEY === 'moor') {
    Object.assign(CLOUD_CFGS[0], {
      cov: 0.66, soft: 0.34, scale: 0.4, stretch: 0.55, proj: 0.025, minY: 0.015, band: 0.05,
      shadow: 0.92, litSky: 0.32, shadowSky: 0.62, opacity: 0.96,
    });
  }
  const initialCloudConfig = CLOUD_CFGS[0];
  let cloudDome = null;
  let cloudTime = 0, cloudFlow = 0, cloudDriftAcc = 0;
  const cloudUniforms = {
    uTime: { value: 0 }, uFlow: { value: 0 }, uDrift: { value: 0 },
    uCov: { value: initialCloudConfig.cov }, uSoft: { value: initialCloudConfig.soft },
    uScale: { value: initialCloudConfig.scale }, uStretch: { value: initialCloudConfig.stretch },
    uWarp: { value: initialCloudConfig.warp }, uDetail: { value: initialCloudConfig.detail },
    uProj: { value: initialCloudConfig.proj }, uMinY: { value: initialCloudConfig.minY },
    uBand: { value: initialCloudConfig.band }, uShadow: { value: initialCloudConfig.shadow },
    uLitSky: { value: initialCloudConfig.litSky }, uShadowSky: { value: initialCloudConfig.shadowSky },
    uOpacity: { value: initialCloudConfig.opacity }, uDarken: { value: 1 },
    uSkyColor: { value: new THREE.Color(0x8ecbef) },   // 上空色
    uSkyHor: { value: new THREE.Color(0xeaf4fb) },     // 地平線色
  };
  {
    const cloudVert = 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
    const cloudFrag = `
      precision highp float;
      uniform float uTime,uFlow,uDrift,uCov,uSoft,uScale,uStretch,uWarp,uDetail,uProj,uMinY,uBand,uShadow,uLitSky,uShadowSky,uOpacity,uDarken;
      uniform vec3 uSkyColor, uSkyHor;
      varying vec3 vDir;
      float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        float a=hash(i), b=hash(i+vec2(1.0,0.0)), c=hash(i+vec2(0.0,1.0)), d=hash(i+vec2(1.0,1.0));
        vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
      }
      float fbm(vec2 p){
        float v=0.0, a=0.5;
        for(int i=0;i<6;i++){ v+=a*noise(p); p=p*2.02+vec2(1.7,9.2); a*=0.5; }
        return v;
      }
      void main(){
        vec3 dir=normalize(vDir);
        if(dir.y<=0.01) discard;
        vec2 p = dir.xz/max(dir.y,uProj);
        p *= uScale; p.x *= uStretch;
        vec2 sp = p + vec2(uDrift, -uFlow);
        vec2 q = vec2(fbm(sp), fbm(sp+vec2(3.1,6.7)));
        float base = fbm(sp + uWarp*q);
        float detail = fbm(sp*3.0 + 4.0*q);
        float d = mix(base, base*0.7+detail*0.3, uDetail);
        float dens = smoothstep(uCov, uCov+uSoft, d);
        dens *= smoothstep(uMinY, uMinY+uBand, dir.y);
        float lit = smoothstep(uCov, uCov+0.5, d);
        vec3 darkest = mix(vec3(0.5), vec3(1.0), uShadow);
        vec3 horTint = uSkyHor   / max(max(uSkyHor.r,  uSkyHor.g),  max(uSkyHor.b,  0.001));
        vec3 topTint = uSkyColor / max(max(uSkyColor.r,uSkyColor.g),max(uSkyColor.b,0.001));
        vec3 litCol  = mix(vec3(1.0), horTint, uLitSky);
        vec3 darkCol = mix(darkest, darkest*topTint, uShadowSky);
        vec3 col = mix(darkCol, litCol, lit);
        float a = dens*uOpacity;
        if(a<0.003) discard;
        gl_FragColor=vec4(col*uDarken, a);
      }`;
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: cloudUniforms, vertexShader: cloudVert, fragmentShader: cloudFrag,
      side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true, fog: false,
    });
    cloudDome = new THREE.Mesh(new THREE.SphereGeometry(460, 48, 24), cloudMat);
    cloudDome.renderOrder = -0.5;
    cloudDome.frustumCulled = false;
    cloudDome.visible = true;
    scene.add(cloudDome);
  }

  // 雨粒。車両を中心とした範囲だけを更新し、マップの大きさに依存させない。
  {
    const count = 6500;
    const spread = 62;
    const top = 42;
    const positions = new Float32Array(count * 6);
    for (let index = 0; index < count; index++) {
      const offset = index * 6;
      const x = (Math.random() - 0.5) * spread;
      const y = Math.random() * top;
      const z = (Math.random() - 0.5) * spread;
      writeWeatherRainDrop(positions, offset, x, y, z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    weatherRainSystem = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({
        color: 0xa9d7ff,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        linewidth: 1.2,
      })
    );
    weatherRainSystem.userData.dropCount = count;
    weatherRainSystem.userData.visualWidth = 1.2;
    weatherRainSystem.frustumCulled = false;
    weatherRainSystem.visible = false;
    scene.add(weatherRainSystem);
  }

  // 星空。天球上半分へ点を散らし、カメラへ追従させる。
  {
    const count = 4000;
    const radius = 820;
    const makeStarSystem = (size) => {
      const positions = new Float32Array(count * 3);
      for (let index = 0; index < count; index++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.5;
        positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[index * 3 + 1] = radius * Math.cos(phi);
        positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const system = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          color: 0xffffff,
          size,
          sizeAttenuation: false,
          depthWrite: false,
          fog: false,
        })
      );
      system.renderOrder = -1;
      system.frustumCulled = false;
      system.visible = false;
      system.userData.starCount = count;
      scene.add(system);
      return system;
    };
    // 粒は同数の2系統。半分を小さくして、大小の混在で奥行きを出す。
    weatherStarSystem = makeStarSystem(1.65);
    weatherSmallStarSystem = makeStarSystem(1.0);
  }

  function updateWeatherEffects(dt) {
    weatherSkyDome.position.copy(camera.position);
    if (cloudDome) {
      cloudDome.visible = weatherCloudMode > 0;
      if (cloudDome.visible) {
        const config = CLOUD_CFGS[weatherCloudMode - 1] ?? CLOUD_CFGS[0];
        cloudTime += dt;
        cloudFlow += dt * (config.flowBase + player.vel.length() * config.flowSpeed);
        cloudDriftAcc += dt * config.drift;
        cloudUniforms.uTime.value = cloudTime;
        cloudUniforms.uFlow.value = cloudFlow;
        cloudUniforms.uDrift.value = cloudDriftAcc;
        cloudUniforms.uCov.value = config.cov;
        cloudUniforms.uSoft.value = config.soft;
        cloudUniforms.uScale.value = config.scale;
        cloudUniforms.uStretch.value = config.stretch;
        cloudUniforms.uWarp.value = config.warp;
        cloudUniforms.uDetail.value = config.detail;
        cloudUniforms.uProj.value = config.proj;
        cloudUniforms.uMinY.value = config.minY;
        cloudUniforms.uBand.value = config.band;
        cloudUniforms.uShadow.value = config.shadow;
        cloudUniforms.uLitSky.value = config.litSky;
        cloudUniforms.uShadowSky.value = config.shadowSky;
        cloudUniforms.uOpacity.value = config.opacity;
        const darkenTarget = nightMode ? 0.2 : weatherRain ? 0.5 : 1;
        cloudUniforms.uDarken.value +=
          (darkenTarget - cloudUniforms.uDarken.value) * Math.min(1, dt * 3);
        cloudDome.position.copy(camera.position);
      }
    }
    // 夜間モード(N)では星を必ず出す。パネルの星スイッチとは独立に点ける。
    const starsVisible = weatherStars || nightMode;
    document.body.dataset.weatherStarsVisible = String(starsVisible);
    if (OSAKA_COURSE && weatherStarSystem && !weatherStarSystem.userData.osakaFew) {   // 大阪(大都市): 星は少なく(4000 → 120 と 80)。利用者の指示
      weatherStarSystem.geometry.setDrawRange(0, 120); weatherSmallStarSystem?.geometry.setDrawRange(0, 80); weatherStarSystem.userData.osakaFew = true;
    }
    if (weatherStarSystem) {
      weatherStarSystem.visible = starsVisible;
      weatherStarSystem.position.copy(camera.position);
    }
    if (weatherSmallStarSystem) {
      weatherSmallStarSystem.visible = starsVisible;
      weatherSmallStarSystem.position.copy(camera.position);
    }
    if (weatherRainSystem) {
      weatherRainSystem.visible = weatherRain;
      if (weatherRain) {
        const positions = weatherRainSystem.geometry.attributes.position.array;
        for (let offset = 0; offset < positions.length; offset += 6) {
          positions[offset + 1] -= 32 * dt;
          positions[offset + 4] -= 32 * dt;
          if (positions[offset + 4] < -2) {
            const y = 42 + Math.random() * 10;
            const x = (Math.random() - 0.5) * 62;
            const z = (Math.random() - 0.5) * 62;
            writeWeatherRainDrop(positions, offset, x, y, z);
          }
        }
        weatherRainSystem.geometry.attributes.position.needsUpdate = true;
        weatherRainSystem.position.set(camera.position.x, camera.position.y, camera.position.z);
      }
    }
  }

  // ------------------------------------------------------------- night ----
  // N キーで夜間モードを切り替える。空・道路・オブジェクトを暗くし、
  // 全車(自車+CPU)のヘッドライトとテールランプが控えめに発光する
  // (車体のランプが光って見えるだけで、路面や周囲は照らさない)。
  let osakaFogHorizon = null;   // 大阪: 霞の色(N で空を明るくしても変えない)
  let osakaDay = false, osakaNightBeforeDay = false;   // 大阪: 開発ツール(U)を開いている間は昼の明るさ(塗りの指示を描きやすいように。利用者の指示)
  let nightMode = false;   // 大阪も N を押した状態(空が明るい方)から始める(利用者の指示)
  // Pボタンの手動点灯/消灯。null は自動(夜間モード・空の暗さ)に任せる。
  let lampOverride = null;
  const nightLampGroups = [];        // 車両・街灯を含む完全夜間用の灯火
  const vehicleLampGroups = [];      // 薄暗い天候でも点灯する車両灯火だけ
  let playerHeadlights = [];         // 自車の前方約5mだけ照らす実光源(左右2灯)
  let playerDayMesh = null;          // 昼の自車(toyota86.vox)
  let playerNightMesh = null;        // 夜の自車(toyota86n.vox: ライト拡大版)

  // 前照灯の左右の位置。車体幅2.1mの左から20%(=中心から-0.63m)と80%(+0.63m)。
  const HEADLIGHT_OFFSET_X = 0.63;
  // 8m先で内側へ寄せる量。0にすると平行で重なりが薄いので、少し内向きにする。
  const HEADLIGHT_AIM_X = 0.2;

  function autoVehicleLightsVisible() {
    return nightMode || (OSAKA_COURSE && !osakaDay) || weatherDimVehicleLights;
  }
  function vehicleLightsShouldBeVisible() {
    return lampOverride ?? autoVehicleLightsVisible();
  }

  // 首都高速では、空の暗さで車両灯火が自動点灯した場合も街灯を連動させる。
  // 他コースは従来どおり、夜間モードまたは手動点灯時だけ街灯を点ける。
  function streetLightsShouldBeVisible() {
    return lampOverride ?? (nightMode || (OSAKA_COURSE && !osakaDay)   // 大阪はいつも夕方・夜なので、ふだんから点ける
      || (COURSE_KEY === 'tokyo' && weatherDimVehicleLights));
  }

  function refreshVehicleLightsVisibility() {
    const visible = vehicleLightsShouldBeVisible();
    for (const lights of vehicleLampGroups) lights.visible = visible;
    for (const light of playerHeadlights) light.visible = visible;
    if (playerDayMesh && playerNightMesh) {
      playerDayMesh.visible = !visible;
      playerNightMesh.visible = visible;
    }
    document.body.dataset.weatherDimVehicleLights =
      String(weatherDimVehicleLights);
    document.body.dataset.vehicleLightsVisible = String(visible);
  }

  function refreshLampVisibility() {
    const allLampsVisible = streetLightsShouldBeVisible();
    for (const lights of nightLampGroups) lights.visible = allLampsVisible;
    refreshVehicleLightsVisibility();
    if (streetLampHeads) {
      streetLampHeads.material =
        allLampsVisible ? streetLampHeadNightMat : streetLampHeadDayMat;
    }
    // 赤城の街灯も、全マップ共通の街灯点灯状態(N/Pキー・自動判定)に同期。
    if (AKAGI_COURSE || OSAKA_COURSE) gunmaCourse?.setNight?.(allLampsVisible);
    document.body.dataset.manualLampMode = String(lampOverride);
    document.body.dataset.streetLightsVisible = String(allLampsVisible);
  }

  function updateWeatherVehicleLights() {
    const topBrightness = clamp(
      (weatherTopHsl.l - 0.1) / 0.88,
      0,
      1
    );
    const horizonBrightness = clamp(
      (weatherHorizonHsl.l - 0.1) / 0.88,
      0,
      1
    );
    const dim = Math.max(topBrightness, horizonBrightness) <= 0.4;
    // 空の明暗が切り替わったら(曲の変更など)手動設定を解除し、自動に戻す。
    if (dim !== weatherDimVehicleLights) lampOverride = null;
    weatherDimVehicleLights = dim;
    refreshLampVisibility();
  }

  // 夜仕様の自車メッシュを作る。ライト部分の面だけを照明の影響を受けない
  // マテリアルへ分離し、暗闇で発光して見えるようにする。
  // isLampFace(r,g,b,x,y,z) で車種ごとのライト判定を渡す(色はリニア×陰影後)。
  function buildPlayerNightMesh(srcMesh, isLampFace, glowColor) {
    const geo = srcMesh.geometry;
    const colorAttr = geo.attributes.color;
    const posAttr = geo.attributes.position;
    const srcIdx = geo.index.array;
    const bodyIdx = [], glowIdx = [];
    for (let i = 0; i < srcIdx.length; i += 6) {     // 1面 = 頂点4つ/添字6つ
      const v = srcIdx[i];
      const r = colorAttr.getX(v), g = colorAttr.getY(v), b = colorAttr.getZ(v);
      // 位置は面の中心(4頂点の平均)で判定する。頂点1つだと隣接ブロックと
      // 共有される角の座標を拾ってしまい、境界の判定がぶれるため。
      let x = 0, y = 0, z = 0;
      for (const corner of [srcIdx[i], srcIdx[i + 1], srcIdx[i + 2], srcIdx[i + 5]]) {
        x += posAttr.getX(corner); y += posAttr.getY(corner); z += posAttr.getZ(corner);
      }
      x /= 4; y /= 4; z /= 4;
      const dst = isLampFace(r, g, b, x, y, z) ? glowIdx : bodyIdx;
      for (let j = 0; j < 6; j++) dst.push(srcIdx[i + j]);
    }
    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', posAttr);
    bodyGeo.setAttribute('normal', geo.attributes.normal);
    bodyGeo.setAttribute('color', colorAttr);
    if (geo.attributes.silver) bodyGeo.setAttribute('silver', geo.attributes.silver);
    bodyGeo.setIndex(bodyIdx);
    bodyGeo.boundingSphere = geo.boundingSphere.clone();
    const body = new THREE.Mesh(bodyGeo, srcMesh.material);
    body.castShadow = true;
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', posAttr);
    glowGeo.setIndex(glowIdx);
    glowGeo.boundingSphere = geo.boundingSphere.clone();
    const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: glowColor }));
    body.add(glow);
    document.body.dataset.nightCarGlowFaces = String(glowIdx.length / 6);
    return body;
  }

  // toyota86n: 黄色判定。純黄(255,255,51)と淡黄(255,255,153)のライトブロックを
  // Rに対する比で拾う(面の陰影は比を変えない)。白・オレンジ・グレー・窓は除外。
  const isToyotaLampFace = (r, g, b) =>
    r > 0.05 && g > r * 0.7 && g < r * 1.3 && b < r * 0.55;

  // volvo240: フロントの白いライトパネル(左右の四角)判定。ほぼ白の色かつ
  // パネルの座標窓(前方 z>1.8・高さ0.55〜0.9・横|x|<0.73)に限定する。
  // これで前バンパーの白ナンバープレート(y<0.5)と両端の角の小片(|x|>0.73)、
  // リアの白・グリル格子は光らない。
  const isVolvoLampFace = (r, g, b, x, y, z) =>
    z > 1.8 && y > 0.55 && y < 0.9 && Math.abs(x) < 0.73
    && Math.min(r, g, b) > 0.6
    && Math.abs(r - g) < 0.1 && Math.abs(g - b) < 0.1;
  // subaru05(Subaru GC8): フロントの両側の白いライト(利用者の指示)。前方 z>1.5・高さ0.5〜0.75・横|x|>0.55 の白
  const isSubaruLampFace = (r, g, b, x, y, z) =>
    z > 1.5 && y > 0.5 && y < 0.75 && Math.abs(x) > 0.55
    && Math.min(r, g, b) > 0.5
    && Math.abs(r - g) < 0.1 && Math.abs(g - b) < 0.1;
  // nissan180sxz02(NISSAN 180SX): 開いた格納式ライトの白い四角。両端の低い白・ナンバーは光らない
  const isNissanLampFace = (r, g, b, x, y, z) =>
    z > 1.8 && y > 0.62 && y < 0.9 && Math.abs(x) > 0.4
    && Math.min(r, g, b) > 0.5
    && Math.abs(r - g) < 0.1 && Math.abs(g - b) < 0.1;
  const mapWhiteGlowMeshes = [];     // 地表以外の白面(窓・トンネル照明)の夜間発光

  function makeGlowTexture(r, g, b) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    grad.addColorStop(0.4, 'rgba(' + r + ',' + g + ',' + b + ',0.45)');
    grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  }
  const headGlowTex = makeGlowTexture(255, 244, 200);
  const tailGlowTex = makeGlowTexture(255, 40, 30);
  const tailTrailLocal = new THREE.Vector3();

  // テールランプの残像(夜間のみ): 尾灯の軌跡を細長い帯(線分)でつなぎ、
  // 短時間でフェードさせて連続した赤い光の線に見せる。
  // 点スプライトだと近距離で丸の連なりに見えるため、線分方式にしている。
  const TRAIL_MAX = 2048;
  const trailPool = [];
  let trailIdx = 0;
  {
    // 幅方向に透明→赤→透明のグラデーションで、柔らかい光の線にする
    const cv = document.createElement('canvas');
    cv.width = 32; cv.height = 8;
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 32, 0);
    grad.addColorStop(0, 'rgba(255,40,30,0)');
    grad.addColorStop(0.5, 'rgba(255,40,30,1)');
    grad.addColorStop(1, 'rgba(255,40,30,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 8);
    const trailTex = new THREE.CanvasTexture(cv);
    const trailGeo = new THREE.PlaneGeometry(0.5, 1);   // 長さは scale.y で伸ばす
    for (let i = 0; i < TRAIL_MAX; i++) {
      const m = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({
        map: trailTex, color: 0xff2018, blending: THREE.AdditiveBlending,
        transparent: true, opacity: 0, depthWrite: false,
      }));
      m.rotation.order = 'YXZ';
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.userData = { life: 0, max: 0.75 };
      scene.add(m);
      trailPool.push(m);
    }
  }
  function emitTailTrail(car, bike, maxLife) {
    if (!vehicleLightsShouldBeVisible()) return;
    const dx = car.pos.x - (car.trailX ?? 1e9);
    const dz = car.pos.z - (car.trailZ ?? 1e9);
    const moved2 = dx * dx + dz * dz;
    if (moved2 < 0.5 * 0.5) return;              // 0.5m 進むごとに1区間
    const teleported = moved2 > 36;              // ループ端ワープ等は線を繋がない
    car.trailX = car.pos.x;
    car.trailZ = car.pos.z;
    const ch = Math.cos(car.heading), sh = Math.sin(car.heading);
    const sides = bike ? [0] : [-0.72, 0.72];
    if (!car.trailPrev) car.trailPrev = sides.map(() => null);
    sides.forEach((lx, i) => {
      // 車体ローカルの尾灯位置へバンク・ピッチを先に適用してから、
      // 車両のヨー角をワールドへ変換する。
      tailTrailLocal.set(lx, 0.68, -2.28);
      if (car.tilt) tailTrailLocal.applyQuaternion(car.tilt.quaternion);
      const px = car.pos.x + ch * tailTrailLocal.x + sh * tailTrailLocal.z;
      const py = car.pos.y + tailTrailLocal.y;
      const pz = car.pos.z - sh * tailTrailLocal.x + ch * tailTrailLocal.z;
      const prev = car.trailPrev[i];
      car.trailPrev[i] = { x: px, y: py, z: pz };
      if (!prev || teleported) return;
      const sx = px - prev.x, sz = pz - prev.z;
      const len = Math.hypot(sx, sz);
      if (len < 0.05 || len > 6) return;
      const m = trailPool[trailIdx];
      trailIdx = (trailIdx + 1) % TRAIL_MAX;
      m.position.set((px + prev.x) / 2, (py + prev.y) / 2, (pz + prev.z) / 2);
      m.rotation.y = Math.atan2(sx, sz);
      m.scale.set(1, len + 0.1, 1);               // 少し重ねて継ぎ目を消す
      m.userData.life = 0;
      m.userData.max = maxLife ?? 0.75;
      m.material.opacity = 0.65;
      m.visible = true;
    });
  }
  function updateTailTrails(dt) {
    for (const s of trailPool) {
      if (!s.visible) continue;
      const d = s.userData;
      d.life += dt;
      if (d.life >= d.max) { s.visible = false; s.material.opacity = 0; continue; }
      s.material.opacity = 0.65 * (1 - d.life / d.max);
    }
  }

  // 車の前後にランプの光球を付ける(夜だけ表示)。
  // 海岸線CPUは対向車を早く認識できるよう、前照灯だけ二層の遠距離仕様にする。
  // トラック(track.vox)の灯火位置。モデルの黄色・赤のランプに合わせた座標で、
  // 拡大後のメートル。VOX_MODEL_TWEAKS の scale とセットで実測している。
  // z は他のCPU車と同じく車体の面より外側へ出す。面と同じ位置に置くと
  // 光球の手前半分が車体に隠れ、ランプではなく背後がにじんで見えるため。
  // 低いランプの高さでは車体前端が3.99、高いランプの高さでは3.07、
  // テールの高さでは後端が-4.07（実測）。そこから0.2m外へ出す。
  const TRUCK_LAMPS = {
    // 前面の黄色。低い位置に2つ、高い位置に3つ。
    low: { y: 0.84, z: 4.19, xs: [-1.18, 1.18], size: 0.42, opacity: 0.9 },
    high: { y: 2.44, z: 3.27, xs: [-0.59, 0, 0.59], size: 0.3, opacity: 0.85 },
    // 背面の赤テールランプ2つ。
    tail: { y: 0.76, z: -4.27, xs: [-0.71, 0.71], size: 0.6, opacity: 0.95 },
  };
  // 黄色は光っていると分かるよう、彩度を落として明るめの黄にする。
  // 光球テクスチャ(255,244,200)に乗算されるので、指定色より暖色寄りに出る。
  const TRUCK_LAMP_COLOR = 0xffe86a;
  // 灯火の発光量。淡い外光を広げ、明るい芯を重ねて3倍ほどの光量にする。
  const TRUCK_LAMP_HALO_SIZE = 3.2;
  const TRUCK_LAMP_HALO_OPACITY = 0.5;
  const TRUCK_LAMP_CORE_SIZE = 1.45;

  function addCarLights(group, bike, lightProfile = 'default', lampLayout = 'car') {
    const lights = new THREE.Group();
    lights.visible = vehicleLightsShouldBeVisible();
    const seaCpuBoost = lightProfile === 'seaCpuBoost';
    const gunmaCpuBoost = lightProfile === 'gunmaCpuBoost';
    lights.userData.lightProfile = lightProfile;
    lights.userData.headSprites = [];   // ヘッド側の光球(車種によっては非表示にする)
    const lamp = (tex, color, x, y, z, s, opacity) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, color, blending: THREE.AdditiveBlending,
        transparent: true, depthWrite: false, opacity,
      }));
      // 加算発光の色を4倍にし、CPUの前照灯・尾灯を強く見せる。
      if (gunmaCpuBoost) {
        sprite.material.color.multiplyScalar(4);
        sprite.material.toneMapped = false;
      }
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(s);
      sprite.renderOrder = 3;
      lights.add(sprite);
      if (tex === headGlowTex) lights.userData.headSprites.push(sprite);
      return sprite;
    };
    const headLamp = (x, y, z, s, opacity) => {
      if (seaCpuBoost) {
        // 淡い外光を3倍サイズにし、遠距離で先に見えるようにする。
        const halo = lamp(headGlowTex, 0xfff7da, x, y, z, s * 3, 0.42);
        halo.userData.seaCpuHeadlightHalo = true;
        // 明るい芯も少し拡大し、総発光感を従来のおよそ2.5倍へ上げる。
        const core = lamp(headGlowTex, 0xffffff, x, y, z, s * 1.35, 1);
        core.userData.seaCpuHeadlightCore = true;
      } else {
        lamp(headGlowTex, 0xffffff, x, y, z, s, opacity);
      }
    };
    if (bike) {
      // ヘッドはランプ部分だけが光る小さな光球(車体前端より前に置き、
      // ボンネット側へ光がかからないようにする)
      headLamp(0, 0.72, 1.05, 0.3, 0.85);
      lamp(tailGlowTex, 0xff2018, 0, 0.6, -0.95, 0.48, 0.95);
    } else if (lampLayout === 'truck') {
      // 前面のマーカーランプを黄色で灯す(下段2つ・上段3つ)。
      // 淡い外光と明るい芯の二層で、光っていると分かる明るさにする。
      for (const row of [TRUCK_LAMPS.low, TRUCK_LAMPS.high]) {
        for (const x of row.xs) {
          lamp(headGlowTex, TRUCK_LAMP_COLOR, x, row.y, row.z,
            row.size * TRUCK_LAMP_HALO_SIZE, row.opacity * TRUCK_LAMP_HALO_OPACITY);
          lamp(headGlowTex, TRUCK_LAMP_COLOR, x, row.y, row.z,
            row.size * TRUCK_LAMP_CORE_SIZE, 1);
        }
      }
      // テールランプは他のCPU車と同じ光量(一層・0.6/0.95)にする。
      const tail = TRUCK_LAMPS.tail;
      for (const x of tail.xs) {
        lamp(tailGlowTex, 0xff2018, x, tail.y, tail.z, tail.size, tail.opacity);
      }
    } else {
      for (const side of [-0.72, 0.72]) {
        headLamp(side, 0.6, 2.45, 0.32, 0.85);
        lamp(tailGlowTex, 0xff2018, side, 0.68, -2.28, 0.6, 0.95);
      }
    }
    group.add(lights);
    group.userData.nightLights = lights;
    nightLampGroups.push(lights);
    vehicleLampGroups.push(lights);
  }

  // 自車のフロントの方向指示器の面(黄色・オレンジ。前の方 z>1.8、赤は除く)を左右に分けて、光る面を作る。
  // 車の模型と同じ位置・向きで車体の傾きの中に置く(昼夜で車の模型が入れ替わっても同じ所で光る)
  function buildFrontSignalMeshes(tilt, carMesh) {
    const geo = carMesh?.geometry;
    if (!geo?.index || !geo.attributes.color) return null;
    const C = geo.attributes.color, P = geo.attributes.position, I = geo.index.array, idx = { left: [], right: [] };
    const cen = { left: [], right: [] };
    const side = { left: { idx: [], pts: [] }, right: { idx: [], pts: [] } };
    const rear = { left: { idx: [], pts: [] }, right: { idx: [], pts: [] } };
    for (let i = 0; i < I.length; i += 6) {
      const v = I[i], r = C.getX(v), g = C.getY(v), b = C.getZ(v);
      let x = 0, z = 0;
      for (const c of [I[i], I[i + 1], I[i + 2], I[i + 5]]) { x += P.getX(c); z += P.getZ(c); }
      // 側面の橙(Subaru のフェンダーの横の小さな灯。前後の半分の明るさで一緒に点滅する。利用者の指示)
      if (r > 0.5 && g > r * 0.2 && g < r * 0.45 && b > r * 0.2 && b < r * 0.45 && z / 4 > 0.5 && z / 4 < 1.6) {
        const sd = x > 0 ? side.left : side.right;
        for (let j = 0; j < 6; j++) sd.idx.push(I[i + j]);
        sd.pts.push([x / 4, z / 4]);
        continue;
      }
      // 後ろの橙(テールランプの橙・薄い赤の所。真っ赤は除く)。全体を点滅させる(利用者の指示)
      if (z / 4 < -1.8 && r > 0.5 && b < r * 0.5 && g > r * 0.2 && g < r * 0.8) {
        const rr = x > 0 ? rear.left : rear.right;
        for (let j = 0; j < 6; j++) rr.idx.push(I[i + j]);
        let y = 0; for (const c of [I[i], I[i + 1], I[i + 2], I[i + 5]]) y += P.getY(c);
        if (geo.attributes.normal.getZ(v) < -0.5) rr.pts.push([x / 4, y / 4, z / 4]);   // 後ろを向いた面だけ(光の形を決める)
        continue;
      }
      if (!(r > 0.5 && b < r * 0.2 && g > r * 0.1)) continue;   // 黄〜橙(緑が赤の 1 割より多い。真っ赤は除く)
      if (z / 4 < 1.8) continue;
      if (([I[i], I[i + 1], I[i + 2], I[i + 5]].reduce((a, c) => a + P.getY(c), 0)) / 4 < (CAR_CONFIGS[PLAYER_CAR_KEY].signalMinY ?? 0)) continue;
      const dst = x > 0 ? idx.left : idx.right;   // 車のローカル +x が左
      for (let j = 0; j < 6; j++) dst.push(I[i + j]);
      let y = 0; for (const c of [I[i], I[i + 1], I[i + 2], I[i + 5]]) y += P.getY(c);
      (x > 0 ? cen.left : cen.right).push([x / 4, y / 4, z / 4]);   // 光の玉の場所を決めるための面の中心
    }
    if (!idx.left.length || !idx.right.length) return null;
    const out = {};
    for (const k of ['left', 'right']) {
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', P); g2.setIndex(idx[k]); g2.boundingSphere = geo.boundingSphere?.clone() ?? null;
      const m = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.rotation.copy(carMesh.rotation); m.position.copy(carMesh.position); m.scale.copy(carMesh.scale);
      m.visible = false; m.renderOrder = 4; tilt.add(m);
      // 前と同じ明るさに見えるよう、光る面の前に前と同じ大きさの光の玉も重ねる(利用者「少し暗く見える」)
      // 光の玉は、いちばん前にある面(外から見えている所)のまん中に置く
      const zmax = Math.max(...cen[k].map((q) => q[2])), fr = cen[k].filter((q) => q[2] > zmax - 0.08);
      const cx = fr.reduce((a, q) => a + q[0], 0) / fr.length, cy = fr.reduce((a, q) => a + q[1], 0) / fr.length;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: headGlowTex, color: 0xffcc10, transparent: true, depthWrite: false, toneMapped: false }));
      if (!geo.boundingBox) geo.computeBoundingBox();
      sp.position.set(cx, cy, Math.max(zmax, geo.boundingBox.max.z) + 0.03);   // 車の前の端より前(奥まったライトでもバンパーに隠れない)。車の模型と同じ座標
      sp.scale.setScalar(0.36 / (m.scale.x || 1)); sp.renderOrder = 4;
      m.add(sp);
      const sd = side[k];
      if (sd.idx.length) {   // 側面の灯: 前後の半分の明るさ(色を半分・光の玉も半分の濃さ)。前の灯と一緒に点いたり消えたりする
        const g3 = new THREE.BufferGeometry();
        g3.setAttribute('position', P); g3.setIndex(sd.idx); g3.boundingSphere = geo.boundingSphere?.clone() ?? null;
        m.add(new THREE.Mesh(g3, new THREE.MeshBasicMaterial({ color: 0x80510d, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
        const xs = sd.pts.map((q) => q[0]), sx = k === 'left' ? Math.max(...xs) + 0.03 : Math.min(...xs) - 0.03;
        const sz = sd.pts.reduce((a, q) => a + q[1], 0) / sd.pts.length;
        let sy = 0, nI = 0; for (const vi of sd.idx) { sy += P.getY(vi); nI++; } sy /= nI;
        const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: headGlowTex, color: 0xffcc10, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
        s2.position.set(sx, sy, sz); s2.scale.setScalar(0.36 / (m.scale.x || 1)); s2.renderOrder = 4; m.add(s2);
      }
      const rr = rear[k];
      if (rr.idx.length && rear.left.idx.length && rear.right.idx.length) {   // 後ろ: 橙の所全体を前と同じ明るさで。光の玉は一番後ろの面のまん中、車の後ろの端より後ろ
        const g4 = new THREE.BufferGeometry();
        g4.setAttribute('position', P); g4.setIndex(rr.idx); g4.boundingSphere = geo.boundingSphere?.clone() ?? null;
        m.add(new THREE.Mesh(g4, new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
        // 光は点ではなく、橙の横長の四角全体に広げる(利用者の指示)。光る面積が広いので濃さは 2/3
        const zmin = Math.min(...rr.pts.map((q) => q[2])), bk = rr.pts.filter((q) => q[2] < zmin + 0.08);
        const bx = bk.map((q) => q[0]), by = bk.map((q) => q[1]), half = 0.03;
        const x0 = Math.min(...bx) - half, x1 = Math.max(...bx) + half, y0 = Math.min(...by) - half, y1 = Math.max(...by) + half;
        // 光は橙の面にぴったり付けた板(後ろ向き)に描く。見る角度で光の位置がずれない(利用者「オレンジ色そのものに密着」)
        const sc = 1 / (m.scale.x || 1);
        const s4 = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0 + 0.22) * 1.6 * sc, (y1 - y0 + 0.22) * 1.6 * sc),
          new THREE.MeshBasicMaterial({ map: headGlowTex, color: 0xffcc10, transparent: true, opacity: 2 / 3, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
        s4.position.set((x0 + x1) / 2, (y0 + y1) / 2, zmin - 0.04);   // 橙の面のすぐ後ろ(車の模型と同じ座標)
        s4.renderOrder = 4; m.add(s4);
        m.userData.hasRear = true;
      }
      out[k] = m;
    }
    return out;
  }

  // 自車の方向指示器。車体の四隅(前後の端の少し外)に橙色の光を置く。
  // 車体のローカル +x が進む向きの左。昼でも見えるよう、加算ではなく普通の重ね方で描く。
  function addTurnSignals(tilt, carMesh) {
    const box = tilt.userData.bodyBox;
    if (!box) return;
    // 光は車体の輪郭からはみ出さない大きさ・位置にする(横は車体の端から内へ寄せる)。
    const SIZE = 0.36;
    const hw = Math.max(0.4, Math.min(Math.abs(box.min.x), Math.abs(box.max.x)) - SIZE / 2 - 0.08);
    // 前は車のフロントの黄色・オレンジの所をそのまま点滅させる(利用者の指示)。その色の面が無い車は今までの光
    const frontLamp = buildFrontSignalMeshes(tilt, carMesh);
    for (const [side, list] of [[1, turnSignalSprites.left], [-1, turnSignalSprites.right]]) {
      const fm = frontLamp?.[side > 0 ? 'left' : 'right'];
      if (fm) list.push(fm);
      for (const [z, y] of (fm ? (fm.userData.hasRear ? [] : [[box.min.z - 0.02, 0.7]]) : [[box.max.z + 0.02, 0.62], [box.min.z - 0.02, 0.7]])) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: headGlowTex, color: 0xffcc10, transparent: true, depthWrite: false, toneMapped: false,
        }));
        sprite.position.set(side * hw, y, z);
        sprite.scale.setScalar(SIZE);
        sprite.renderOrder = 4;
        sprite.visible = false;
        tilt.add(sprite);
        list.push(sprite);
      }
    }
  }
  // 自車の後ろの赤い灯(利用者の指示)。昼(ライト消灯)は 無灯→ブレーキで 1 段階、夜(ライト点灯)は 1 段階→ブレーキで 2 段階
  let tailLamps = null;
  function addTailLamps(tilt, carMesh) {
    const glows = (tilt.userData.nightLights?.children ?? []).filter((sp) => sp.position.z < 0), group = new THREE.Group();
    // 中心だけ強く光らないように、真ん中が平らで縁だけやわらかく消える光にする(利用者の指示)
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let k = 0; k <= 16; k++) { const u = k / 16, w = u < 0.3 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (u - 0.3) / 0.7); gr.addColorStop(u, `rgba(255,14,8,${(0.5 * w).toFixed(3)})`); }
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const flat = new THREE.CanvasTexture(cv);
    for (const sp of glows) { group.add(sp); sp.material.map = flat; sp.userData.size = sp.scale.clone(); }   // いままでの夜の赤い光を、昼も使えるように移す
    // 赤いランプの面(後ろを向いた、端のほうの真っ赤な所)。車体が赤い Volvo は面では見分けられないので、赤い光の玉だけ(黄色い所は光らせない。利用者の指示)
    const geo = carMesh.geometry, idx = [];
    if (geo?.index && geo.attributes.color && PLAYER_CAR_KEY !== 'volvo240') {
      const C = geo.attributes.color, P = geo.attributes.position, N = geo.attributes.normal, I = geo.index.array;
      for (let i = 0; i < I.length; i += 6) {
        const v = I[i], red = C.getX(v), green = C.getY(v);
        if (N.getZ(v) > -0.5 || red < 0.1 || C.getZ(v) > red * 0.15 || green > red * 0.15) continue;
        const q = [I[i], I[i + 1], I[i + 2], I[i + 5]], x = q.reduce((a, c) => a + P.getX(c), 0) / 4, z = q.reduce((a, c) => a + P.getZ(c), 0) / 4;
        if (z < -1.8 && Math.abs(x) > 0.3) for (let j = 0; j < 6; j++) idx.push(I[i + j]);
      }
    }
    let lens = null;
    if (idx.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setIndex(idx); g.boundingSphere = geo.boundingSphere?.clone() ?? null;
      lens = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      // 光はランプの形に合わせて横長に、ランプ全体へかぶせる
      const M = new THREE.Matrix4().compose(carMesh.position, carMesh.quaternion, carMesh.scale), bx = [new THREE.Box3(), new THREE.Box3()], v = new THREE.Vector3();
      for (const i of idx) { v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(M); bx[v.x > 0 ? 1 : 0].expandByPoint(v); }
      const back = new THREE.Box3().setFromObject(carMesh).min.z;   // 車体に斜めに切られないように、後ろ向きの板にして車体のすぐ後ろへ置く
      glows.forEach((sp, n) => { const b = bx[sp.position.x > 0 ? 1 : 0]; if (b.isEmpty()) return;
        const pl = glows[n] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: flat, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        pl.userData.size = new THREE.Vector3(); pl.renderOrder = 3; group.remove(sp); group.add(pl);
        const c = b.getCenter(new THREE.Vector3()), d = b.getSize(new THREE.Vector3()); pl.position.set(c.x, c.y, Math.max(back, b.min.z - 0.2) - 0.012); pl.userData.size.set(d.x * 1.9, d.y * 3.4, 1); });
      lens.rotation.copy(carMesh.rotation); lens.position.copy(carMesh.position); lens.scale.copy(carMesh.scale); lens.renderOrder = 2; group.add(lens);
    }
    document.body.dataset.tailLensFaces = String(idx.length / 6);
    tilt.add(group); tailLamps = { group, glows, lens, level: -1, hold: 0 };
  }
  function updateTailLamps(dt) {
    const t = tailLamps; if (!t) return;
    t.hold = player.braking ? 0.12 : Math.max(0, t.hold - dt);   // 自動運転の細かいブレーキでちらつかないように
    const level = (vehicleLightsShouldBeVisible() ? 1 : 0) + (t.hold > 0 ? 1 : 0);
    if (level === t.level) return;
    t.level = level; t.group.visible = level > 0; document.body.dataset.tailLamp = String(level);
    const dim = 0.6;   // 光量は 1 段階目・2 段階目とも 4 割減(利用者の指示)
    for (const sp of t.glows) { sp.scale.copy(sp.userData.size).multiplyScalar(level > 1 ? 1.5 : 1); sp.material.opacity = (level > 1 ? 1.6 : 0.65) * dim; }
    t.lens?.material.color.setHex(level > 1 ? 0xff3018 : 0xc8160c).multiplyScalar(dim);   // ランプの面の色に光を足す
  }
  function updateTurnSignals(dt) {
    if (!turnSignalSprites.left.length) return;
    turnSignalTime += dt;
    if (turnSignal !== 0 && player.group) {
      const h = player.heading;
      if (turnSignalLastHeading !== null) {
        const dh = Math.atan2(Math.sin(h - turnSignalLastHeading), Math.cos(h - turnSignalLastHeading));
        // 交差点で幹線へ置き直した時の90度の跳びは数えない。
        if (Math.abs(dh) < 0.3) {
          turnSignalTurned += dh;
          const progress = -turnSignalTurned * turnSignal;   // 右(1)は向きの角度が減る向き
          const rate = Math.abs(dh) / Math.max(dt, 1e-3);
          if ((progress > 0.95 && rate < 0.12) || progress > 1.5) setTurnSignal(0);
        }
      }
      turnSignalLastHeading = h;
    }
    const on = turnSignal !== 0 && (turnSignalTime % 0.8) < 0.45;
    turnSignalSprites.left.forEach((s) => { s.visible = on && turnSignal === -1; });
    turnSignalSprites.right.forEach((s) => { s.visible = on && turnSignal === 1; });
    document.body.dataset.turnSignal = String(turnSignal);
  }

  // 地表の暗さ（0=昼のまま / 1=夜間モードと同じ）。
  // コントロールパネルの horizon color の明度が50%を切ったら暗くしていく。
  //   50%〜25% 薄暗い / 25%〜10% もっと薄暗い / 10%以下 夜間モードと同じ
  // 境界(0.5→0, 0.25→0.5, 0.10→1)を通る折れ線で、段差なくつなぐ。
  const DAY_HEMI_SKY = new THREE.Color(0xffffff);
  const NIGHT_HEMI_SKY = new THREE.Color(0x707e9e);
  const DAY_HEMI_GROUND = new THREE.Color(0x6f7168);
  const NIGHT_HEMI_GROUND = new THREE.Color(0x14161c);
  const DAY_SUN = new THREE.Color(0xffffff);
  const NIGHT_SUN = new THREE.Color(0xbfd0ff);
  // 薄暗い段階の色。薄暗さは一段強くして、夜の一歩手前まで落とす（ユーザー指定）。
  // 明度10%以下では下の nightLike 分岐で夜間モードと完全に同じ暗さになる。
  const DUSK_HEMI_SKY = new THREE.Color(0x4a5468);
  const DUSK_HEMI_GROUND = new THREE.Color(0x2a2c32);
  const DUSK_SUN = new THREE.Color(0xa8b4cc);
  // パネルの明暗メーターの%と、地表の暗さ(0=昼 1=夜間モードと同じ)の対応。
  // 明るい順に並べ、間は直線で補間する。30%までは昼のまま、そこから
  // 暗くなり始めて17%で半分、15%を過ぎると一気に落ち、10%以下は
  // 夜間モードと同じ暗さで頭打ち。
  const DUSK_BY_METER = [
    [0.30, 0], [0.29, 0.1], [0.25, 0.2], [0.225, 0.3],
    [0.20, 0.4], [0.17, 0.5], [0.15, 0.75], [0.10, 1], [0, 1],
  ];
  // 地平線の明るさ(0〜1)。ふつうはパネルの「明暗」メーターの値。
  // 街並みは地平線の色の見た目どおりの明るさで測る。メーターの値は色を内部の形(リニア)に
  // 直してから測っているので見た目よりずっと暗く出て、曲の色で昼でも夜扱いになっていた。
  const horizonSrgbHsl = { h: 0, s: 0, l: 0 };
  function horizonMeter() {
    if (NEO_COURSE) {
      weatherHorizonColor.getHSL(horizonSrgbHsl, THREE.SRGBColorSpace);
      return clamp((horizonSrgbHsl.l - 0.1) / 0.88, 0, 1);
    }
    return clamp((skyHorizonHsl().l - 0.1) / 0.88, 0, 1);
  }
  function weatherDuskLevel() {
    if (OSAKA_COURSE) return osakaDay ? 0 : 1;   // 大阪はいつも夜の暗さ(開発ツールを開いている間は昼)
    if (nightMode) return 1;
    // パネルの「明暗」メーターの表示値(0〜1)で判定する。HSLのlは0.10〜0.98へ
    // 割り当てられているので、生のlで比べるとメーターの%とずれる。
    const meter = horizonMeter();
    if (meter >= DUSK_BY_METER[0][0]) return 0;
    for (let i = 1; i < DUSK_BY_METER.length; i++) {
      const [highMeter, highDusk] = DUSK_BY_METER[i - 1];
      const [lowMeter, lowDusk] = DUSK_BY_METER[i];
      if (meter >= lowMeter) {
        const t = (highMeter - meter) / (highMeter - lowMeter);
        return highDusk + (lowDusk - highDusk) * t;
      }
    }
    return 1;
  }

  function applyNight() {
    for (const o of gunmaCourse?.swanNightHide || []) o.visible = !nightMode;
    if (gunmaCourse?.moon) { gunmaCourse.moon.visible = nightMode && bonnetView !== 1; gunmaCourse.moon.setChase?.(bonnetView === 0); }   // 榛名湖: 夜は榛名富士の後ろに月(ボンネット視点では出さない。客観視点と視点のみでは出す)   // 榛名湖: 夜間モード(N)では赤の所のスワンボートを消す(利用者の指示)
    applyWeatherSky();
    // 空(horizon)の明るさに合わせて地表も暗くする。空だけ暗く地面が昼のままだと
    // 夕暮れや曇天に見えないため。0=昼のまま / 1=夜間モードと同じ暗さ。
    const dusk = weatherDuskLevel();
    const nightLike = dusk >= 1;
    if (nightLike) {
      // 大阪: 曲の空が明るいときだけ、夜の明るさから最大 2 割明るく(ビルのグレーの濃さが少し変わるくらい)
      // N を押して夜間モードを切ると、さらに 2 割明るく(少し明るい夜)
      // N を押した時は、曲の空が明るいほどビル・道路も明るく(いちばん明るい曲で 8 倍、黒と濃いグレーの間)。利用者の指示
      const songBright = clamp((Math.max(weatherHorizonHsl.l, weatherTopHsl.l) - 0.2) / 0.6, 0, 1);
      const osakaLift = OSAKA_COURSE ? (1 + 0.2 * clamp((weatherHorizonHsl.l - 0.25) / 0.6, 0, 1)) * (nightMode ? 1 : 1 + 7 * songBright) : 1;
      hemi.intensity = 0.13 * osakaLift;
      hemi.color.copy(NIGHT_HEMI_SKY);
      hemi.groundColor.copy(NIGHT_HEMI_GROUND);
      sun.intensity = 0.04 * osakaLift;
      sun.color.copy(NIGHT_SUN);
    } else {
      hemi.intensity = 0.55 + (0.20 - 0.55) * dusk;
      hemi.color.copy(DAY_HEMI_SKY).lerp(DUSK_HEMI_SKY, dusk);
      hemi.groundColor.copy(DAY_HEMI_GROUND).lerp(DUSK_HEMI_GROUND, dusk);
      sun.intensity = 0.85 + (0.18 - 0.85) * dusk;
      sun.color.copy(DAY_SUN).lerp(DUSK_SUN, dusk);
    }
    if ((summer || tapeTown || lakePhoto) && !nightMode) {
      const daylight = 1 - dusk;
      hemi.color.lerp(new THREE.Color(0xc2d9ff), daylight);
      sun.color.lerp(new THREE.Color(0xffefd8), daylight);
      sun.intensity += (summer ? .32 : .18) * daylight;
    }
    if (lakePhoto) {
      hemi.intensity += .032 * dusk;
      sun.intensity += .025 * dusk;
    }
    document.body.dataset.weatherDuskLevel = dusk.toFixed(2);
    refreshLampVisibility();
    // 夜間は自車を toyota86n.vox(ライト拡大版)へ切り替える。
    // 地図側の発光を許可したコースだけ、白面を夜間発光させる。
    for (const glowMesh of mapWhiteGlowMeshes) glowMesh.visible = nightLike;
    document.body.dataset.mapWhiteGlowVisible = nightLike
      ? String(mapWhiteGlowMeshes.length)
      : '0';
    // 海岸線・インディアナポリスは地表を一切自己発光させない。
    // 許可されたコースだけ、グレー路面を弱く自己発光させる。
    for (const roadMesh of car2RoadMeshes) {
      for (const mat of (Array.isArray(roadMesh.material) ? roadMesh.material : [roadMesh.material])) {
        if (!mat || !mat.emissive) continue;
        if (nightLike && MAP_CONFIG.roadNightEmissive !== false) {
          mat.emissive.copy(mat.color).multiplyScalar(0.33);
        }
        else mat.emissive.set(0x000000);
      }
    }
    document.body.dataset.nightMode = String(nightMode);
    if (typeof refreshWeatherControls === 'function') refreshWeatherControls();
  }

  // 分割数を持たせ、あとでドリフトコースの丘だけ頂点を持ち上げる(街の坂道)。
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 1400, 240, 140),
    new THREE.MeshLambertMaterial({ map: makeGroundTexture() })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.x = 250;           // covers the city and the forest suburb
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------------------------------------------------------------- city ---
  // Procedural street grid: vertical/horizontal roads (occasionally one
  // diagonal), Japanese-style white lines, blocks with 2 or 4 buildings.
  //
  // Two road widths:
  //   4-lane (two each way, w=14): solid center line, dashed lane dividers,
  //                                solid edge lines
  //   2-lane (one each way,  w=8): dashed center line, solid edge lines
  const ROAD_LEN = 660;               // roads span the whole map
  const CITY_EDGE = ROAD_LEN / 2;      // outer ring joins every formerly dead-ended road
  const LANE_OFF = 1.75;              // AI keeps to the left lane (Japan)

  // のちに vox の建物を使う場合はここにファイルを追加(モデルの前面 = +Z)。
  // 空の間はプレースホルダーの箱を配置する。
  const BUILDING_VOX = [];

  const obstacles = [];               // {x,z,r} buildings + trees, for collision

  // Batches all flat rectangles of one color into a single mesh.
  function QuadBatch(color) {
    this.pos = [];
    this.idx = [];
    this.color = color;
  }
  QuadBatch.prototype.add = function (cx, cz, w, l, yaw, y) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const base = this.pos.length / 3;
    for (const [x, z] of [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]]) {
      this.pos.push(cx + x * c + z * s, y, cz - x * s + z * c);
    }
    this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  // 起伏に沿った矩形: 各コーナーの高さを hFn(worldX, worldZ)+lift で決める。
  QuadBatch.prototype.addSloped = function (cx, cz, w, l, yaw, hFn, lift) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const base = this.pos.length / 3;
    for (const [x, z] of [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]]) {
      const wx = cx + x * c + z * s, wz = cz - x * s + z * c;
      this.pos.push(wx, hFn(wx, wz) + lift, wz);
    }
    this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  QuadBatch.prototype.build = function (receiveShadow) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setIndex(this.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: this.color }));
    mesh.receiveShadow = !!receiveShadow;
    return mesh;
  };

  const cityRnd = mulberry32(424242);
  function genRoadLine() {
    const arr = [];
    let p = -250 + cityRnd() * 30;
    while (p < 260) {
      const four = cityRnd() < 0.4;
      arr.push({ pos: p, w: four ? 14 : 8, four });
      p += 95 + cityRnd() * 55;
    }
    if (!arr.some((r) => r.four)) { arr[1].four = true; arr[1].w = 14; }
    return arr;
  }
  const V_ROADS = genRoadLine();      // roads running along z, at x = pos
  const H_ROADS = genRoadLine();      // roads running along x, at z = pos
  // たまに斜めの道路(このシードでは1本、45°)
  const DIAGS = [];
  if (cityRnd() < 0.8) {
    DIAGS.push({ cx: -40 + cityRnd() * 80, cz: -40 + cityRnd() * 80, yaw: Math.PI / 4, w: 8, four: false });
  }

  // Clip diagonal roads at the outer ring so their two ends also join the circuit.
  for (const d of DIAGS) {
    const dirx = Math.sin(d.yaw), dirz = Math.cos(d.yaw);
    const hits = [];
    for (const x of [-CITY_EDGE, CITY_EDGE]) {
      const t = (x - d.cx) / dirx, z = d.cz + t * dirz;
      if (Math.abs(z) <= CITY_EDGE + 0.01) hits.push(t);
    }
    for (const z of [-CITY_EDGE, CITY_EDGE]) {
      const t = (z - d.cz) / dirz, x = d.cx + t * dirx;
      if (Math.abs(x) <= CITY_EDGE + 0.01) hits.push(t);
    }
    hits.sort((a, b) => a - b);
    d.t0 = hits[0];
    d.t1 = hits[hits.length - 1];
  }

  const asphalt = new QuadBatch(0x3d3d42);
  const paint = new QuadBatch(0xe8e8e2);
  const patches = new QuadBatch(0x3d3d42);
  const driftShoulder = new QuadBatch(0x34363a);
  const PERIMETER_ROAD = { w: 8, four: false };

  // Lane markings for one road, in the road's local frame (length along z).
  function addMarkings(cx, cz, yaw, road, roadLength = ROAD_LEN) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (off, w, l, zc) => paint.add(cx + off * c + zc * s, cz - off * s + zc * c, w, l, yaw, 0.06);
    const edge = road.four ? 6.2 : 3.5;
    at(edge, 0.15, roadLength, 0);      // 外側線(実線)
    at(-edge, 0.15, roadLength, 0);
    if (road.four) {
      at(0, 0.15, roadLength, 0);       // 中央線(実線)
      for (let z = -roadLength / 2; z < roadLength / 2; z += 8) {  // 車線境界線(破線)
        at(3.1, 0.15, 4, z + 2);
        at(-3.1, 0.15, 4, z + 2);
      }
    } else {
      for (let z = -roadLength / 2; z < roadLength / 2; z += 10) { // 中央線(破線)
        at(0, 0.15, 5, z + 2.5);
      }
    }
  }

  for (const r of V_ROADS) {
    asphalt.add(r.pos, 0, r.w, ROAD_LEN, 0, 0.03);
    addMarkings(r.pos, 0, 0, r);
  }
  for (const r of H_ROADS) {
    asphalt.add(0, r.pos, r.w, ROAD_LEN, Math.PI / 2, 0.03);
    addMarkings(0, r.pos, Math.PI / 2, r);
  }
  for (const d of DIAGS) {
    const midT = (d.t0 + d.t1) / 2, len = d.t1 - d.t0;
    const mx = d.cx + Math.sin(d.yaw) * midT;
    const mz = d.cz + Math.cos(d.yaw) * midT;
    asphalt.add(mx, mz, d.w, len, d.yaw, 0.03);
    addMarkings(mx, mz, d.yaw, d, len);
  }

  // Continuous outer ring: every grid-road endpoint now meets this circuit.
  for (const z of [-CITY_EDGE, CITY_EDGE]) {
    asphalt.add(0, z, PERIMETER_ROAD.w, ROAD_LEN + PERIMETER_ROAD.w, Math.PI / 2, 0.03);
    addMarkings(0, z, Math.PI / 2, PERIMETER_ROAD, ROAD_LEN + PERIMETER_ROAD.w);
  }
  for (const x of [-CITY_EDGE, CITY_EDGE]) {
    asphalt.add(x, 0, PERIMETER_ROAD.w, ROAD_LEN + PERIMETER_ROAD.w, 0, 0.03);
    addMarkings(x, 0, 0, PERIMETER_ROAD, ROAD_LEN + PERIMETER_ROAD.w);
  }

  // Plain asphalt patches hide the markings inside every intersection.
  const signals = [];                 // signalized grid intersections
  for (const v of V_ROADS) {
    for (const h of H_ROADS) {
      patches.add(v.pos, h.pos, v.w, h.w, 0, 0.09);
      signals.push({ x: v.pos, z: h.pos, vw: v.w, hw: h.w });
    }
  }
  // Join both ends of every vertical/horizontal road to the outer ring.
  for (const v of V_ROADS) {
    for (const z of [-CITY_EDGE, CITY_EDGE]) {
      patches.add(v.pos, z, v.w, PERIMETER_ROAD.w, 0, 0.09);
      signals.push({ x: v.pos, z, vw: v.w, hw: PERIMETER_ROAD.w });
    }
  }
  for (const h of H_ROADS) {
    for (const x of [-CITY_EDGE, CITY_EDGE]) {
      patches.add(x, h.pos, PERIMETER_ROAD.w, h.w, 0, 0.09);
      signals.push({ x, z: h.pos, vw: PERIMETER_ROAD.w, hw: h.w });
    }
  }
  for (const x of [-CITY_EDGE, CITY_EDGE]) {
    for (const z of [-CITY_EDGE, CITY_EDGE]) {
      patches.add(x, z, 10, 10, 0, 0.095);
      signals.push({ x, z, vw: PERIMETER_ROAD.w, hw: PERIMETER_ROAD.w });
    }
  }
  for (const d of DIAGS) {
    const dirx = Math.sin(d.yaw), dirz = Math.cos(d.yaw);
    for (const v of V_ROADS) {
      const t = (v.pos - d.cx) / dirx;
      const z = d.cz + t * dirz;
      if (Math.abs(z) < 320) patches.add(v.pos, z, d.w, v.w / Math.abs(dirz) + d.w, d.yaw, 0.095);
    }
    for (const h of H_ROADS) {
      const t = (h.pos - d.cz) / dirz;
      const x = d.cx + t * dirx;
      if (Math.abs(x) < 320) patches.add(x, h.pos, d.w, h.w / Math.abs(dirx) + d.w, d.yaw, 0.095);
    }
    for (const t of [d.t0, d.t1]) {
      patches.add(d.cx + dirx * t, d.cz + dirz * t, 12, 12, d.yaw, 0.095);
    }
  }

  // ----- forest course (suburb, east of the city) -----
  // A meandering 2-lane loop through dense woods, reached by a short
  // connector from the east end of a city road.
  const forestLoop = [];              // closed polyline
  const FOREST_C = { x: 480, z: 0 };
  const FOREST_N = 220;
  for (let i = 0; i < FOREST_N; i++) {
    const th = (i / FOREST_N) * Math.PI * 2;
    // Multiple harmonics create frequent linked bends without self-intersection.
    const r = 150
      + 34 * Math.sin(3 * th)
      + 24 * Math.sin(7 * th + 1.3)
      + 14 * Math.sin(13 * th + 0.45);
    forestLoop.push({ x: FOREST_C.x + Math.cos(th) * r, z: FOREST_C.z + Math.sin(th) * r });
  }
  const connector = [];               // straight link: city edge -> loop start
  {
    const a = { x: 322, z: H_ROADS[Math.floor(H_ROADS.length / 2)].pos };
    const b = forestLoop[Math.floor(FOREST_N / 2)];   // west point of the loop
    for (let i = 0; i <= 8; i++) connector.push({ x: a.x + (b.x - a.x) * i / 8, z: a.z + (b.z - a.z) * i / 8 });
  }

  function paveRoute(pts, closed) {
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const dx = q.x - p.x, dz = q.z - p.z;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      asphalt.add(mx, mz, 8, len + 3, yaw, 0.03);
      paint.add(mx + 3.5 * c, mz - 3.5 * s, 0.15, len + 1, yaw, 0.06);   // 外側線
      paint.add(mx - 3.5 * c, mz + 3.5 * s, 0.15, len + 1, yaw, 0.06);
      if (i % 2 === 0) paint.add(mx, mz, 0.15, len, yaw, 0.06);          // 中央線(破線)
    }
  }
  paveRoute(forestLoop, true);
  paveRoute(connector, false);
  patches.add(connector[0].x, connector[0].z, 10, 10, 0, 0.095);          // junction mouths
  patches.add(connector[8].x, connector[8].z, 11, 11, Math.PI / 4, 0.095);

  // ----- drift course (街の南): 短い直線とヘアピンが連続する峠コース -----
  // 左右2ブロックの密な蛇行レイアウト。約80mごとに180°ターンが来る。
  const DRIFT_C = { x: -30, z: 460 };
  const DRIFT_TOP_Z = 372;
  const driftConnectorCandidates = V_ROADS.map((r) => r.pos)
    .filter((px) => px >= DRIFT_C.x - 150 && px <= DRIFT_C.x + 120);
  const DRIFT_CONNECTOR_X = driftConnectorCandidates.length
    ? driftConnectorCandidates.reduce((a, b) => (Math.abs(b - DRIFT_C.x) < Math.abs(a - DRIFT_C.x) ? b : a))
    : DRIFT_C.x;

  function driftLoop() {
    const pts = [];
    const R = 12, rows = 8, gap = 2 * R;
    const zTop = DRIFT_TOP_Z, zBottom = zTop + (rows - 1) * gap;
    const leftOuter = -150, leftInner = -70;
    const rightInner = 10, rightOuter = 90;
    const arc = (ccx, ccz, a0, a1, steps = 8) => {
      for (let i = 1; i <= steps; i++) {
        const a = a0 + (a1 - a0) * (i / steps);
        pts.push({ x: ccx + Math.cos(a) * R, z: ccz + Math.sin(a) * R });
      }
    };

    // 左ブロック: 内側上端から連続Uターンで登る。
    pts.push({ x: leftInner, z: zTop });
    for (let r = 0; r < rows; r++) {
      const z = zTop + r * gap;
      const towardOuter = r % 2 === 0;
      pts.push({ x: towardOuter ? leftOuter : leftInner, z });
      if (r < rows - 1) {
        if (towardOuter) arc(leftOuter, z + R, -Math.PI / 2, -Math.PI * 3 / 2);
        else arc(leftInner, z + R, -Math.PI / 2, Math.PI / 2);
      }
    }

    // 頂上の短い連絡区間で右ブロックへ渡る。
    pts.push({ x: rightInner, z: zBottom });

    // 右ブロック: 頂上から連続Uターンで下る。
    for (let r = 0; r < rows; r++) {
      const z = zBottom - r * gap;
      const towardOuter = r % 2 === 0;
      pts.push({ x: towardOuter ? rightOuter : rightInner, z });
      if (r < rows - 1) {
        if (towardOuter) arc(rightOuter, z - R, Math.PI / 2, -Math.PI / 2);
        else arc(rightInner, z - R, Math.PI / 2, Math.PI * 3 / 2);
      }
    }
    return pts;
  }
  const driftLoopPts = driftLoop();

  // 前半は標高24mまで登り、後半は同じ距離を下る峠型プロフィール。
  const DRIFT_PEAK_HEIGHT = 24;
  const driftProfile = (() => {
    const cumulative = [0];
    let total = 0;
    for (let i = 0; i < driftLoopPts.length; i++) {
      const p = driftLoopPts[i], q = driftLoopPts[(i + 1) % driftLoopPts.length];
      total += Math.hypot(q.x - p.x, q.z - p.z);
      cumulative.push(total);
    }
    return { cumulative, total };
  })();

  // 道路に近い区間の標高を合成して、道路と周囲の地表を同じ峠形状にする。
  // sample を渡した場合は、地表の路盤処理用に道路までの距離も返す。
  function courseHeightAt(x, z, sample) {
    if (sample) sample.roadDistance = Infinity;
    if (z <= 350 || z >= 620 || x <= -280 || x >= 215) return 0;
    let closestD2 = Infinity, weightedHeight = 0, weightSum = 0;
    for (let i = 0; i < driftLoopPts.length; i++) {
      const p = driftLoopPts[i], q = driftLoopPts[(i + 1) % driftLoopPts.length];
      const dx = q.x - p.x, dz = q.z - p.z;
      const len2 = dx * dx + dz * dz;
      const t = len2 > 0 ? clamp(((x - p.x) * dx + (z - p.z) * dz) / len2, 0, 1) : 0;
      const px = p.x + dx * t, pz = p.z + dz * t;
      const d2 = (x - px) ** 2 + (z - pz) ** 2;
      const progress = (driftProfile.cumulative[i] + Math.sqrt(len2) * t) / driftProfile.total;
      const height = DRIFT_PEAK_HEIGHT * Math.sin(Math.PI * progress);
      const weight = 1 / Math.pow(d2 + 9, 2);
      weightedHeight += height * weight;
      weightSum += weight;
      if (d2 < closestD2) closestD2 = d2;
    }
    if (sample) {
      const connectorZ = clamp(z, 330, DRIFT_TOP_Z);
      const connectorD2 = (x - DRIFT_CONNECTOR_X) ** 2 + (z - connectorZ) ** 2;
      sample.roadDistance = Math.sqrt(Math.min(closestD2, connectorD2));
    }
    const distance = Math.sqrt(closestD2);
    const edgeT = clamp((distance - 10) / 100, 0, 1);
    const terrainFade = 1 - edgeT * edgeT * (3 - 2 * edgeT);
    const northT = clamp((z - 350) / (DRIFT_TOP_Z - 350), 0, 1);
    const northGate = northT * northT * (3 - 2 * northT);
    const southT = clamp((620 - z) / 80, 0, 1);
    const southGate = southT * southT * (3 - 2 * southT);
    const xGate = clamp(Math.min((x + 280) / 55, (215 - x) / 55), 0, 1);
    return (weightedHeight / weightSum) * terrainFade * northGate * southGate * xGate;
  }

  // 峠の起伏に沿ってコースを舗装する。
  function paveCourse(pts) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const yaw = Math.atan2(dx, dz), c = Math.cos(yaw), s = Math.sin(yaw);
      // 長い平面を避け、曲面状の地表へ追従するよう最大4mに細分化する。
      const steps = Math.max(1, Math.ceil(len / 4));
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const ax = p.x + dx * t0, az = p.z + dz * t0;
        const bx = p.x + dx * t1, bz = p.z + dz * t1;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, sl = len / steps;
        driftShoulder.addSloped(mx, mz, 11, sl + 0.8, yaw, courseHeightAt, 0.0);
        asphalt.addSloped(mx, mz, 9, sl + 0.6, yaw, courseHeightAt, 0.06);
        paint.addSloped(mx + 4.3 * c, mz - 4.3 * s, 0.16, sl + 0.4, yaw, courseHeightAt, 0.09);
        paint.addSloped(mx - 4.3 * c, mz + 4.3 * s, 0.16, sl + 0.4, yaw, courseHeightAt, 0.09);
        if (k % 2 === 0) paint.addSloped(mx, mz, 0.16, sl * 0.6, yaw, courseHeightAt, 0.09);  // 中央破線
      }
    }
  }

  if (!MAP_GLTF) {
    BOUND_X_MIN = -350;              // 西側の外周道路まで走行可能にする
    BOUND_Z = 620;                   // 南のドリフトコースまで走れるように拡張
    paveCourse(driftLoopPts);
    // グリッド道路とドリフトコースをつなぐ短い連絡路
    {
      const z0 = 330, z1 = DRIFT_TOP_Z, steps = 7;
      for (let k = 0; k < steps; k++) {
        const mz = z0 + (z1 - z0) * (k + 0.5) / steps;
        driftShoulder.addSloped(DRIFT_CONNECTOR_X, mz, 11, (z1 - z0) / steps + 0.8, 0, courseHeightAt, 0.0);
        asphalt.addSloped(DRIFT_CONNECTOR_X, mz, 9, (z1 - z0) / steps + 0.4, 0, courseHeightAt, 0.06);
      }
      patches.addSloped(DRIFT_CONNECTOR_X, z1, 12, 12, 0, courseHeightAt, 0.07);
    }
    scene.add(driftShoulder.build(true));
    scene.add(asphalt.build(true));
    scene.add(paint.build(false));
    scene.add(patches.build(true));

    // 地面を峠へ持ち上げ、道路付近は路盤として少し掘り下げる。
    // 粗い地表三角形が道路面を横切って突き抜けるのを防ぐ。
    const gpos = ground.geometry.attributes.position;
    const terrainSample = { roadDistance: Infinity };
    for (let i = 0; i < gpos.count; i++) {
      const wx = gpos.getX(i) + ground.position.x;   // ローカル->ワールド X
      const wz = -gpos.getY(i);                       // ローカル Y -> ワールド Z
      const height = courseHeightAt(wx, wz, terrainSample);
      const cutT = 1 - clamp((terrainSample.roadDistance - 12) / 12, 0, 1);
      const roadbedCut = 0.55 * cutT * cutT * (3 - 2 * cutT);
      gpos.setZ(i, height - roadbedCut);               // ローカル Z -> ワールド Y
    }
    gpos.needsUpdate = true;
    ground.geometry.computeVertexNormals();
  } else {
    signals.length = 0;              // カスタムマップに自動生成の信号は無い
    ground.position.y = -0.08;       // マップ自身の地面の下に敷く保険
    if (MAP_GLTF) ground.visible = false;
  }

  // ----- traffic signals -----
  // Two-phase controller shared by every grid intersection:
  //   NS (vertical roads): green 8 s -> yellow 3 s -> red 11 s
  //   EW (horizontal roads): the opposite — red while NS is green/yellow.
  const SIG_CYCLE = 22;
  function signalState(axis, timeSec) {
    const local = axis === 0 ? timeSec % SIG_CYCLE : (timeSec + 11) % SIG_CYCLE;
    if (local < 8) return 'g';
    if (local < 11) return 'y';
    return 'r';
  }

  const LAMP_BRIGHT = {
    g: new THREE.MeshBasicMaterial({ color: 0x00c878 }),
    y: new THREE.MeshBasicMaterial({ color: 0xffc400 }),
    r: new THREE.MeshBasicMaterial({ color: 0xff4438 }),
  };
  const LAMP_DIM = {};
  for (const k of ['g', 'y', 'r']) {
    LAMP_DIM[k] = new THREE.MeshBasicMaterial({
      color: new THREE.Color(LAMP_BRIGHT[k].color).multiplyScalar(0.13),
    });
  }
  const lampMeshes = [];              // {mesh, color, axis}
  {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.09, 5.6, 6);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x555a5e });
    const boxGeo = new THREE.BoxGeometry(2.0, 0.66, 0.24);
    const boxMat = new THREE.MeshLambertMaterial({ color: 0x2c2f33 });
    const lampGeo = new THREE.CircleGeometry(0.22, 12);
    for (const s of signals) {
      const g = new THREE.Group();
      g.position.set(s.x + s.vw / 2 + 1.2, 0, s.z + s.hw / 2 + 1.2);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 2.8;
      g.add(pole);
      // one horizontal 青黄赤 box per axis, lamps on both faces
      [{ axis: 0, y: 5.2, yaw: 0 }, { axis: 1, y: 4.3, yaw: Math.PI / 2 }].forEach((cfg) => {
        const holder = new THREE.Group();
        holder.position.y = cfg.y;
        holder.rotation.y = cfg.yaw;
        holder.add(new THREE.Mesh(boxGeo, boxMat));
        [['g', -0.63], ['y', 0], ['r', 0.63]].forEach(([color, lx]) => {
          for (const face of [1, -1]) {
            const lamp = new THREE.Mesh(lampGeo, LAMP_DIM[color]);
            lamp.position.set(lx, 0, 0.13 * face);
            if (face < 0) lamp.rotation.y = Math.PI;
            holder.add(lamp);
            lampMeshes.push({ mesh: lamp, color, axis: cfg.axis });
          }
        });
        g.add(holder);
      });
      scene.add(g);
    }
  }

  const sigWinEl = document.getElementById('signal');
  const sigLampEls = { g: document.getElementById('sig-g'), y: document.getElementById('sig-y'), r: document.getElementById('sig-r') };
  let lastSigStates = ['', ''];

  function updateSignals(timeSec) {
    const states = [signalState(0, timeSec), signalState(1, timeSec)];
    if (states[0] !== lastSigStates[0] || states[1] !== lastSigStates[1]) {
      lastSigStates = states;
      for (const l of lampMeshes) {
        l.mesh.material = states[l.axis] === l.color ? LAMP_BRIGHT[l.color] : LAMP_DIM[l.color];
      }
    }

    // HUD window: show the player's own signal when nearing an intersection
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    let best = null;
    for (const s of signals) {
      const dx = s.x - player.pos.x, dz = s.z - player.pos.z;
      const ahead = dx * fx + dz * fz;
      const lat = Math.abs(dx * fz - dz * fx);
      if (lat > 10 || ahead < -6 || ahead > 55) continue;
      if (!best || ahead < best.ahead) best = { ahead };
    }
    if (best) {
      const axis = Math.abs(fx) > Math.abs(fz) ? 1 : 0;
      const st = states[axis];
      sigWinEl.style.display = 'flex';
      for (const k of ['g', 'y', 'r']) sigLampEls[k].classList.toggle('on', st === k);
    } else {
      sigWinEl.style.display = 'none';
    }
    return states;
  }

  // Distance to the stop line of a red/yellow signal ahead of an AI car,
  // or Infinity when the way is clear.
  function aiStopDistance(ai, states) {
    const fx = Math.sin(ai.heading), fz = Math.cos(ai.heading);
    const axis = Math.abs(fx) > Math.abs(fz) ? 1 : 0;
    if (states[axis] === 'g') return Infinity;
    let stop = Infinity;
    for (const s of signals) {
      const dx = s.x - ai.pos.x, dz = s.z - ai.pos.z;
      const ahead = dx * fx + dz * fz;
      const lat = Math.abs(dx * fz - dz * fx);
      if (lat > 8 || ahead < 0 || ahead > 32) continue;
      const crossHalf = axis === 0 ? s.hw / 2 : s.vw / 2;
      const line = ahead - crossHalf - 3;
      if (line < -1) continue;                        // already in the box: clear it
      if (states[axis] === 'y' && line < 3) continue; // yellow, too late to stop
      stop = Math.min(stop, line);
    }
    return stop;
  }

  function distToDiag(x, z, d) {
    return Math.abs((x - d.cx) * Math.cos(d.yaw) - (z - d.cz) * Math.sin(d.yaw));
  }
  function onAnyRoad(x, z, margin) {
    for (const r of V_ROADS) if (Math.abs(x - r.pos) < r.w / 2 + margin && Math.abs(z) < ROAD_LEN / 2) return true;
    for (const r of H_ROADS) if (Math.abs(z - r.pos) < r.w / 2 + margin && Math.abs(x) < ROAD_LEN / 2) return true;
    if (Math.abs(Math.abs(x) - CITY_EDGE) < PERIMETER_ROAD.w / 2 + margin && Math.abs(z) <= CITY_EDGE + margin) return true;
    if (Math.abs(Math.abs(z) - CITY_EDGE) < PERIMETER_ROAD.w / 2 + margin && Math.abs(x) <= CITY_EDGE + margin) return true;
    for (const d of DIAGS) {
      const t = (x - d.cx) * Math.sin(d.yaw) + (z - d.cz) * Math.cos(d.yaw);
      if (t >= d.t0 - margin && t <= d.t1 + margin && distToDiag(x, z, d) < d.w / 2 + margin) return true;
    }
    const rr = (4 + margin + 3) * (4 + margin + 3);   // route samples are ~5 m apart
    for (const p of forestLoop) if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < rr) return true;
    for (const p of connector) if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < rr) return true;
    return false;
  }

  // ----- dense blocks: roughly 9–25 buildings each, fronts facing roads -----
  const BUILDING_COLORS = [0xb8b0a4, 0x9aa4ad, 0xc4b49a, 0xa8b89e, 0xbfa3a0, 0x93a0b5];
  function placeBuildings(voxMeshes) {
    // Placeholder boxes are instanced by color so hundreds of buildings stay cheap.
    const boxLists = BUILDING_COLORS.map(() => []);
    for (let i = 0; i + 1 < V_ROADS.length; i++) {
      for (let j = 0; j + 1 < H_ROADS.length; j++) {
        const x1 = V_ROADS[i].pos + V_ROADS[i].w / 2 + 2;
        const x2 = V_ROADS[i + 1].pos - V_ROADS[i + 1].w / 2 - 2;
        const z1 = H_ROADS[j].pos + H_ROADS[j].w / 2 + 2;
        const z2 = H_ROADS[j + 1].pos - H_ROADS[j + 1].w / 2 - 2;
        const bw = x2 - x1, bd = z2 - z1;
        if (bw < 24 || bd < 24) continue;

        const cols = clamp(Math.floor(bw / 22), 3, 5);
        const rows = clamp(Math.floor(bd / 22), 3, 5);
        const cellW = bw / cols, cellD = bd / rows;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            if (cityRnd() < 0.08) continue;           // occasional courtyard / parking lot
            const w = cellW * (0.56 + cityRnd() * 0.18);
            const d2 = cellD * (0.56 + cityRnd() * 0.18);
            const h = 7 + cityRnd() * 25;
            const jx = (cityRnd() * 2 - 1) * Math.max(0, (cellW - w) * 0.16);
            const jz = (cityRnd() * 2 - 1) * Math.max(0, (cellD - d2) * 0.16);
            const x = x1 + cellW * (col + 0.5) + jx;
            const z = z1 + cellD * (row + 0.5) + jz;

            // Point each front (+Z) toward the nearest surrounding road.
            const edgeDistances = [z2 - z, z - z1, x2 - x, x - x1];
            let side = 0;
            for (let k = 1; k < 4; k++) if (edgeDistances[k] < edgeDistances[side]) side = k;
            const yaw = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side];

            let bad = false;
            for (const dg of DIAGS) {
              if (distToDiag(x, z, dg) < dg.w / 2 + Math.hypot(w, d2) / 2) bad = true;
            }
            if (bad) continue;

            // vox の建物があっても箱と混ぜて配置する
            if (voxMeshes && voxMeshes.length && cityRnd() < 0.6) {
              const mesh = voxMeshes[Math.floor(cityRnd() * voxMeshes.length)].clone();
              const holder = new THREE.Group();
              holder.add(mesh);
              holder.position.set(x, 0, z);
              holder.rotation.y = yaw;
              scene.add(holder);
            } else {
              const colorIndex = Math.floor(cityRnd() * BUILDING_COLORS.length);
              boxLists[colorIndex].push({ x, z, w, h, d: d2, yaw });
            }
            obstacles.push({ x, z, r: (w + d2) / 4 });
          }
        }
      }
    }

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    boxLists.forEach((list, colorIndex) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(
        unitBox,
        new THREE.MeshLambertMaterial({ color: BUILDING_COLORS[colorIndex] }),
        list.length
      );
      list.forEach((b, index) => {
        rotation.setFromAxisAngle(up, b.yaw);
        matrix.compose(
          new THREE.Vector3(b.x, b.h / 2, b.z),
          rotation,
          new THREE.Vector3(b.w, b.h, b.d)
        );
        inst.setMatrixAt(index, matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = true;
      inst.receiveShadow = true;
      scene.add(inst);
    });
  }

  // --------------------------------------------------------------- HUD ----
  const speedEl = document.getElementById('speed');
  const rpmEl = document.getElementById('rpm-fill');
  const drivingLabel=document.getElementById('auto-driving');
  const gearEls = Array.from(document.querySelectorAll('#gears span'));

  const driftEl = document.getElementById('drift');

  // ------------------------------------------------------- tyre effects ---
  const SKID_MAX = 460;
  const SMOKE_MAX = 150;   // CPU車のドリフトスモークとプールを共用する
  const DUST_MAX = 260;    // D02砂地のドリフト用。通常煙より多量に出す。
  const skidPool = [];
  const smokePool = [];
  const dustPool = [];
  let skidIdx = 0, smokeIdx = 0, smokeTimer = 0;
  let dustIdx = 0, dustTimer = 0;
  const lastSkid = { x: 1e9, z: 1e9 };
  const skidSurfaceNormal = new THREE.Vector3();
  const skidForward = new THREE.Vector3();
  const skidAcross = new THREE.Vector3();
  const skidBasis = new THREE.Matrix4();

  function makeSmokeTexture() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(235,235,230,0.85)');
    g.addColorStop(1, 'rgba(235,235,230,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  }

  // 砂地・ウッドチップ路面用の砂煙/土埃テクスチャ。
  function makeDustTexture(color = MAP_CONFIG.dustColor ?? [205, 178, 118]) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    const [red, green, blue] = color;
    g.addColorStop(0, `rgba(${red},${green},${blue},0.9)`);
    g.addColorStop(1, `rgba(${red},${green},${blue},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  }

  function initFx() {
    const skidGeo = new THREE.PlaneGeometry(0.3, 0.68);
    for (let i = 0; i < SKID_MAX; i++) {
      const m = new THREE.Mesh(skidGeo, new THREE.MeshBasicMaterial({ color: 0x181410, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.order = 'YXZ';
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      skidPool.push(m);
    }
    const tex = makeSmokeTexture();
    for (let i = 0; i < SMOKE_MAX; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false;
      s.userData = { life: 0, max: 1, vx: 0, vy: 0, vz: 0 };
      scene.add(s);
      smokePool.push(s);
    }
    const dustTexture = makeDustTexture(), dustTexture2 = MAP_CONFIG.dustColor2 ? makeDustTexture(MAP_CONFIG.dustColor2) : dustTexture;   // 2 色あるマップは 1 粒ずつ交互(半々)
    for (let i = 0; i < DUST_MAX; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: i % 2 ? dustTexture2 : dustTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }));
      s.visible = false;
      s.userData = { life: 0, max: 1, vx: 0, vy: 0, vz: 0 };
      scene.add(s);
      dustPool.push(s);
    }
    document.body.dataset.sandDustPoolSize = String(dustPool.length);
    document.body.dataset.seaSandDustPuffs = '0';
  }

  // amount: 砂煙の量。1 = 通常、DUST_LIGHT = 少し(草地など。粒の数と大きさを減らす)
  function emitSandDust(fx, fz, sx, sz, dt, heavy = false, amount = 1) {
    const rx = player.pos.x - fx * 1.5;
    const rz = player.pos.z - fz * 1.5;
    // 通常走行でも薄く出し、ドリフト時は高密度にする。森林地帯は設定値で
    // ウッドチップらしい土埃の量へ調整する。
    // dustTrail(ルート66の砂漠): 速さに合わせて切れ目なく出し、車に少し引っぱられて後ろへ尾を引く砂煙
    const trail = MAP_CONFIG.dustTrail, speed = player.vel.length();
    const interval = trail ? clamp(0.5 / speed, heavy ? 0.007 : 0.01, 0.05) : (heavy
      ? (MAP_CONFIG.dustHeavyInterval ?? 0.012)
      : (MAP_CONFIG.dustNormalInterval ?? 0.028)) / amount;
    dustTimer += dt;
    while (dustTimer > interval) {
      dustTimer -= interval;
      const s = dustPool[dustIdx];
      dustIdx = (dustIdx + 1) % dustPool.length;
      const side = Math.random() < 0.5 ? -0.82 : 0.82;
      s.position.set(
        rx + sx * side + (Math.random() - 0.5) * 0.55,
        player.pos.y + 0.22,
        rz + sz * side + (Math.random() - 0.5) * 0.55
      );
      const dustScale = (MAP_CONFIG.dustScale ?? 1) * (amount < 1 ? 0.8 : 1);
      s.scale.setScalar((0.8 + Math.random() * 0.45) * dustScale);
      const d = s.userData;
      d.life = 0;
      d.max = 1.0 + Math.random() * 0.65;
      d.vx = (Math.random() - 0.5) * 2.2;
      d.vy = 0.8 + Math.random() * 1.3;
      d.vz = (Math.random() - 0.5) * 2.2;
      if (trail) {
        const k = clamp(speed / 28, 0.25, 1), pull = 0.62 + Math.random() * 0.2;   // 速いほど濃く大きく
        s.position.x -= player.vel.x * dustTimer; s.position.z -= player.vel.z * dustTimer;   // コマの間も等間隔に
        s.scale.setScalar(0.7 + Math.random() * 0.5); s.position.y += 0.15;
        d.vx += player.vel.x * pull; d.vz += player.vel.z * pull; d.vy = 0.9 + Math.random() * 1.2 * k;
        d.drag = 1.1; d.grow = 1.6 + 2.2 * k; d.alpha = 0.55 + 0.3 * k; d.max = 1.1 + Math.random() * 0.7;
      }
      s.visible = true;
      document.body.dataset.seaSandDustPuffs = String(
        Number(document.body.dataset.seaSandDustPuffs || 0) + 1
      );
      document.body.dataset.mapSurfaceDustPuffs = String(
        Number(document.body.dataset.mapSurfaceDustPuffs || 0) + 1
      );
    }
  }

  function emitTyreFx(fx, fz, sx, sz, dt) {
    const rx = player.pos.x - fx * 1.5;   // rear axle
    const rz = player.pos.z - fz * 1.5;

    // skid marks: one pair every ~0.5 m of travel
    const dsx = rx - lastSkid.x, dsz = rz - lastSkid.z;
    if (dsx * dsx + dsz * dsz > 0.5 * 0.5) {
      lastSkid.x = rx; lastSkid.z = rz;
      for (const side of [-0.75, 0.75]) {
        const m = skidPool[skidIdx];
        skidIdx = (skidIdx + 1) % SKID_MAX;
        const markX = rx + sx * side;
        const markZ = rz + sz * side;
        const surface = mapRoot
          ? getMapSurfaceAt(markX, markZ, player.pos.y)
          : null;
        let markY = player.pos.y + 0.11;
        skidSurfaceNormal.set(0, 1, 0);
        if (surface) {
          markY = surface.point.y + 0.028;
          if (surface.face) {
            skidSurfaceNormal.copy(surface.face.normal)
              .transformDirection(surface.object.matrixWorld)
              .normalize();
            if (skidSurfaceNormal.y < 0) skidSurfaceNormal.negate();
          }
        }
        // 左右それぞれの直下路面へ独立して貼る。バンクでは車体中央高を
        // 共用しないため、上側のタイヤ痕も路面内部へ埋まらない。
        skidForward.set(fx, 0, fz)
          .addScaledVector(
            skidSurfaceNormal,
            -skidForward.dot(skidSurfaceNormal)
          )
          .normalize();
        if (skidForward.lengthSq() < 0.01) skidForward.set(fx, 0, fz);
        skidAcross.crossVectors(skidForward, skidSurfaceNormal).normalize();
        skidBasis.makeBasis(skidAcross, skidForward, skidSurfaceNormal);
        m.quaternion.setFromRotationMatrix(skidBasis);
        m.position.set(
          markX,
          markY + (skidIdx % 8) * 0.0012,
          markZ
        );
        m.material.opacity = 0.5;
        m.visible = true;
        if (COURSE_KEY === 'indy') {
          const key = side < 0 ? 'indySkidMarksRight' : 'indySkidMarksLeft';
          document.body.dataset[key] = String(
            Number(document.body.dataset[key] || 0) + 1
          );
        }
      }
    }

    // ドリフト煙: インディアナポリスも左右のタイヤ痕と同時に出す。
    // 痕だけ／煙だけへ分かれず、全車で同じ「タイヤ痕＋煙」の演出になる。
    smokeTimer += dt;
    while (smokeTimer > 0.035) {
      smokeTimer -= 0.035;
      const s = smokePool[smokeIdx];
      smokeIdx = (smokeIdx + 1) % SMOKE_MAX;
      const side = Math.random() < 0.5 ? -0.75 : 0.75;
      s.position.set(rx + sx * side + (Math.random() - 0.5) * 0.3, player.pos.y + 0.25, rz + sz * side + (Math.random() - 0.5) * 0.3);
      s.scale.setScalar(0.6);
      const d = s.userData;
      d.life = 0; d.max = 0.7 + Math.random() * 0.4;
      d.vx = (Math.random() - 0.5) * 1.2; d.vy = 1.0 + Math.random(); d.vz = (Math.random() - 0.5) * 1.2;
      s.visible = true;
      if (COURSE_KEY === 'indy') {
        document.body.dataset.indyPlayerSmokePuffs = String(
          Number(document.body.dataset.indyPlayerSmokePuffs || 0) + 1
        );
      }
    }
  }

  function updateFx(dt) {
    for (const m of skidPool) {
      if (!m.visible) continue;
      m.material.opacity -= dt * 0.075;
      if (m.material.opacity <= 0) m.visible = false;
    }
    for (const s of smokePool) {
      if (!s.visible) continue;
      const d = s.userData;
      d.life += dt;
      if (d.life >= d.max) { s.visible = false; continue; }
      s.position.x += d.vx * dt;
      s.position.y += d.vy * dt;
      s.position.z += d.vz * dt;
      s.scale.addScalar(dt * 1.7);
      s.material.opacity = 0.4 * (1 - d.life / d.max);
    }
    for (const s of dustPool) {
      if (!s.visible) continue;
      const d = s.userData;
      d.life += dt;
      if (d.life >= d.max) { s.visible = false; continue; }
      s.position.x += d.vx * dt;
      s.position.y += d.vy * dt;
      s.position.z += d.vz * dt;
      s.scale.addScalar(dt * (d.grow ?? 2.1));
      s.material.opacity = (d.alpha ?? 0.65) * (1 - d.life / d.max);
      if (d.drag) {
        const slow = Math.exp(-d.drag * dt); d.vx *= slow; d.vz *= slow;
        s.material.opacity *= clamp((camera.position.distanceTo(s.position) - 2) / 3, 0, 1);   // 目の前では消して、画面をふさがない
        s.material.color.setScalar(nightMode ? 0.045 : 1);   // 夜に白く光って見えないように
      }
    }
  }

  // ------------------------------------------------------------- player ---
  // インディアナポリスだけユーザー車を250km/h・加速力1.5倍にする。
  // CPU車の速度は個別のAI設定を使うため、この値の影響を受けない。
  // ルート66は自車だけ速度(最高速・各ギア・加速・自動運転の巡航)を1.5倍にする。
  const PLAYER_SPEED_SCALE = ROUTE66_COURSE || DESERT_COURSE ? 1.5 : 1;
  const PLAYER_TOP_SPEED_KMH = (COURSE_KEY === 'indy' ? 250 : 180) * PLAYER_SPEED_SCALE;
  const PLAYER_TOP_SPEED = PLAYER_TOP_SPEED_KMH / 3.6;
  const PLAYER_ACCEL_MULTIPLIER = (COURSE_KEY === 'indy' ? 1.5 : 1) * PLAYER_SPEED_SCALE;
  const GEARS = [
    { name: 'R', vmax: -8.3, acc: 5.5 },   // ~30 km/h reverse
    { name: 'N', vmax: 0, acc: 0 },
    { name: '1', vmax: 6.1, acc: 10.0 },  // 22 km/h
    { name: '2', vmax: 11.1, acc: 8.0 },   // 40
    { name: '3', vmax: 15.3, acc: 7.0 },   // 55
    { name: '4', vmax: 27.8, acc: 7.0 },   // 100 km/h
    // インディアナポリスでは250km/h手前でも駆動力が残るよう5速比だけ延長する。
    { name: '5', vmax: COURSE_KEY === 'indy' ? 75.0 : 54.0, acc: 14.0 },
  ].map((g) => ({ ...g, vmax: g.vmax * PLAYER_SPEED_SCALE }));
  document.body.dataset.playerTopSpeedKmh = String(PLAYER_TOP_SPEED_KMH);
  document.body.dataset.playerAccelerationMultiplier = String(PLAYER_ACCEL_MULTIPLIER);

  const player = {
    group: null,     // yaw
    tilt: null,      // roll / pitch (visual only)
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
    heading: 0,
    steer: 0,
    gear: 2,         // start in 1st
    radius: 1.05,    // 接地影の横幅の半分 ≒ 実車幅の半分(CAR_SHADOW.w / 2)
    accSmooth: 0,
    drifting: false,
  };
  // 実車モデルの高さから求める乗越え限界。init() で読み込んだモデルを実測して更新する。
  let playerVehicleHeight = 2.7;
  let playerClimbHeight = playerVehicleHeight * 0.25;
  const PLAYER_AXLE_HALF = 1.7;
  const PLAYER_TRACK_HALF = 0.78;

  const aiCars = []; // { group, tilt, pos, heading, v, base, wps, idx, radius }
  let tokyoLife = null;   // TOKYO: 走る車・駐車の車・人(js/tokyo-life.js)
  let rivalTrail = null;   // 大阪のライバル車(vox)のテールランプの残像(js/tail-trail.js)
  let osakaMob = null;   // 大阪のモブの車(簡易な車をたくさん。js/osaka-mob.js)

  // デモ自動運転のルートと、切り替え式デモカメラの状態
  let demoRoute = null;
  let demoIdx = 1;
  const demoCam = { nextChange: 0, until: 0, yaw: 0, pitch: 0.3, dist: 12 };
  let demoCamUserHeld = false;       // ドラッグでユーザーがカメラを握っているか
  // デモ画面の第三者視点のアングル(15秒ごとに順に切り替える)
  const DEMO_CAM_SHOTS = [
    { name: 'rear', yaw: 0, pitch: 0.34, dist: 11 },                  // 真後ろ
    { name: 'front-diagonal', yaw: Math.PI * 0.78, pitch: 0.2, dist: 9 },   // 斜め前
    { name: 'side-diagonal', yaw: Math.PI * 0.64, pitch: 0.24, dist: 10 },  // 斜め横
    { name: 'side', yaw: Math.PI * 0.5, pitch: 0.22, dist: 10 },            // 横
    { name: 'far-rear-diagonal', yaw: Math.PI * 0.22, pitch: 0.42, dist: 24 },  // 遠い距離の斜め後ろ
  ];
  let demoCamCycleAt = performance.now();   // 切り替えの起点(第三者視点へ戻るたびに真後ろから)
  let demoSequenceStartedAt = 0;
  let demoSequenceActionCount = 0;
  let demoSequenceLeaving = false;

  // ------------------------------------------------------------- camera ---
  const cam = { yaw: 0, pitch: 0.34, dist: 10, dragging: false, lastDrag: 0, panX: 0, panZ: 0, panning: false };
  // 追従カメラの振れる範囲。下げすぎると地面へ潜るので 0.08 で止める。
  const CAM_PITCH_MIN = 0.08;
  // 日本橋・湘南: 客観視点で真上近く(約89度)まで振れるようにして、地図を真上から見られる
  const CAM_PITCH_MAX = WIDE_ZOOM_COURSE ? Math.PI / 2 - 0.02 : 1.25;
  // 主観視点(bonnetView 2)は車体を映さないので、真上まで見上げられるようにする。
  // 見上げる角度は lookPitch = 0.34 - cam.pitch なので、真上(π/2)には
  // cam.pitch が負まで必要になる。真上ちょうどは lookAt の上方向と重なって
  // 向きが定まらないため、わずかに手前(約89度)で止める。
  const CAM_LOOK_BASE_PITCH = 0.34;
  const CAM_PITCH_MIN_FIRST_PERSON = CAM_LOOK_BASE_PITCH - (Math.PI / 2 - 0.02);
  // V相当の視点切替。ドラッグで振った向きはそのまま残し、
  // 一周して通常カメラへ戻った時だけ既定の位置へ戻す。
  function switchBonnetView(next = (bonnetView + 1) % 3) {
    bonnetView = next;
    if (gunmaCourse?.moon) { gunmaCourse.moon.visible = nightMode && bonnetView !== 1; gunmaCourse.moon.setChase?.(bonnetView === 0); }   // 榛名湖: ボンネット視点では月を出さない(利用者の指示)
    if (bonnetView !== 0) return;
    demoCamCycleAt = performance.now();
    cam.yaw = 0;
    cam.pitch = 0.34;
    cam.dist = 10;
    cam.lastDrag = 0;
    cam.panX = cam.panZ = 0;
  }
  // 赤城山・榛名山・榛名湖のデモのタップ: 第三者視点 → 運転視点 → ボンネットカメラ → 昼夜変更(視点はそのまま) → 第三者視点 …(利用者の指示)
  let demoNightTapped = false;
  function demoTapStep() {
    if (!AKAGI_COURSE) { switchBonnetView(); return; }
    if (bonnetView === 1 && !demoNightTapped) {
      demoNightTapped = true;
      nightMode = weatherStars = !nightMode;
      lampOverride = null;
      applyNight();
      refreshWeatherControls();
      return;
    }
    demoNightTapped = false;
    switchBonnetView(bonnetView === 0 ? 2 : bonnetView === 2 ? 1 : 0);
  }
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if(pedestrian?.active){
      if(e.button===0||e.button===2)renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    AUDIO.unlock();
    if (demoActive) {
      if (DEMO_SEQUENCE_ACTIVE || CAR2_MODE) {
        // 4コースデモ/首都高デモ: ドラッグ=カメラ移動、タップ=視点切替。
        demoTapMove = 0;
      } else {
        startGame();
        return;
      }
    }
    // 右ドラッグ(または Shift + 左ドラッグ): 視点の中心を車から離して地面に沿って動かす
    cam.panning = e.button === 2 || e.shiftKey;
    cam.dragging = !cam.panning;
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  // ---- 開発ツール(U で表示/非表示。操作説明には出さない) ----
  //  開発モード中は車は止まる(走るのはふつうのモードで)。画面の右に小さなペイント。
  //  「線」= 左クリックで点を打ち、次にクリックした所まで線を引く(ダブルクリック / Enter で 1 本終わり。最初の点をクリックすると閉じる)
  //  「塗る」= 線で囲んだ所の中を左クリックすると、その中を塗る(囲んでいる線も同じ色になる)。「手」= ふつうのカメラ操作
  //  線と塗りは地面の上に残り、カメラを動かしてもその場所にある。座標はテキスト欄に書き出す(指示内容コピーで渡す)
  let toggleDevTool = () => {};
  let devToolBusy = () => false;   // ダブルクリックで視点を車へ戻すのを、線を引いている間は止める
  if (MAP_VIEW_COURSE) {
    const COLORS = [['赤', '#ff2a2a'], ['水色', '#3ad6ff'], ['黄緑', '#9be000'], ['黒', '#111111'], ['白', '#ffffff'], ['ピンク', '#ff7ac8']];
    const dev = { on: false, tool: 'hand', surf: 'ground', color: 0, items: [], drawing: null, step: 0.25, history: [] };   // surf: 地表(建物・道路を通りぬけて地面を指す) / 立体(見えている物の表面を指す)   // step: 座標のきざみ(m)
    const panel = document.createElement('div');
    panel.id = 'dev-tool';
    panel.style.cssText = 'position:fixed;right:8px;top:60px;z-index:60;width:230px;padding:8px;background:rgba(20,22,26,0.88);color:#fff;font:13px ui-sans-serif,system-ui,sans-serif;border-radius:8px;display:none;user-select:none;';
    panel.innerHTML = `
      <div style="font-weight:700;margin-bottom:6px">開発ツール</div>
      <div id="dev-tools" style="display:flex;gap:4px;margin-bottom:4px"></div>
      <div id="dev-surf" style="display:flex;gap:4px;margin-bottom:4px"></div>
      <div id="dev-hint" style="font-size:11px;color:#bbb;margin-bottom:6px;min-height:28px"></div>
      <div id="dev-colors" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:6px"></div>
      <div style="margin-bottom:2px;color:#bbb;font-size:11px">座標のきざみ</div>
      <div id="dev-steps" style="display:flex;gap:4px;margin-bottom:6px"></div>
      <div style="display:flex;gap:4px;margin-bottom:6px">
        <button id="dev-undo" style="flex:1">1つ戻す</button><button id="dev-clear" style="flex:1">全部消す</button>
      </div>
      <textarea id="dev-out" readonly style="width:100%;height:150px;box-sizing:border-box;font:11px ui-monospace,monospace;background:#0d0f12;color:#e8e8e8;border:1px solid #444;border-radius:4px;resize:vertical"></textarea>
      <div style="display:flex;gap:4px;margin-top:4px;align-items:center">
        <button id="dev-copy" style="flex:1">指示内容コピー</button><span id="dev-cursor" style="flex:1;text-align:right;font:11px ui-monospace,monospace;color:#bbb"></span>
      </div>`;
    document.body.appendChild(panel);
    for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'dblclick']) panel.addEventListener(e, (ev) => ev.stopPropagation());
    const btnCss = (on) => `flex:1;padding:4px 0;border-radius:4px;border:2px solid ${on ? '#fff' : '#555'};background:${on ? '#3a3f48' : '#22252a'};color:#fff;cursor:pointer`;
    const surfEl = panel.querySelector('#dev-surf'), stepsEl = panel.querySelector('#dev-steps'), toolsEl = panel.querySelector('#dev-tools'), colorsEl = panel.querySelector('#dev-colors'), outEl = panel.querySelector('#dev-out'), curEl = panel.querySelector('#dev-cursor'), hintEl = panel.querySelector('#dev-hint');
    const HINTS = { hand: 'ドラッグで視点を動かす', line: 'クリックで点を打つ。ダブルクリック / Enter で終わり。最初の点をクリックで閉じる', fill: '線で囲んだ所の中をクリックで塗る' };
    const renderButtons = () => {
      toolsEl.innerHTML = ''; colorsEl.innerHTML = ''; stepsEl.innerHTML = ''; surfEl.innerHTML = '';
      for (const [key, label] of [['ground', '地表'], ['solid', '立体']]) {
        const b = document.createElement('button'); b.textContent = label; b.style.cssText = btnCss(dev.surf === key);
        b.onclick = () => { endLine(); dev.surf = key; renderButtons(); }; surfEl.appendChild(b);
      }
      for (const [v, label] of [[0.1, '10cm'], [0.25, '25cm'], [0.5, '50cm'], [1, '1m']]) {
        const b = document.createElement('button'); b.textContent = label; b.style.cssText = btnCss(dev.step === v);
        b.onclick = () => { dev.step = v; renderButtons(); writeOut(); }; stepsEl.appendChild(b);
      }
      for (const [key, label] of [['hand', 'カメラ'], ['line', '線'], ['fill', '塗る']]) {
        const b = document.createElement('button'); b.textContent = label; b.style.cssText = btnCss(dev.tool === key);
        b.onclick = () => { endLine(); dev.tool = key; renderButtons(); }; toolsEl.appendChild(b);
      }
      COLORS.forEach(([name, css], i) => {
        const b = document.createElement('button'); b.textContent = name;
        b.style.cssText = `padding:4px 0;border-radius:4px;cursor:pointer;background:${css};color:${i === 3 ? '#fff' : '#000'};border:3px solid ${dev.color === i ? '#fff' : 'transparent'};outline:${dev.color === i ? '1px solid #000' : 'none'}`;
        b.onclick = () => { dev.color = i; renderButtons(); }; colorsEl.appendChild(b);
      });
      hintEl.textContent = HINTS[dev.tool] + (dev.tool === 'hand' ? '' : dev.surf === 'ground' ? '(地表: 建物・道路を通りぬけて地面を指す)' : '(立体: 見えている物の表面を指す)');
    };
    // 地面のどこを指しているか(地形に沿って求める。見る角度で値が変わらない)
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    const pickGround = (cx, cy) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hAt = gunmaCourse?.groundHeightAt;
      if ((FUJI_COURSE || AKAGI_COURSE) && hAt) {
        const o = ray.ray.origin, d = ray.ray.direction, above = (t) => o.y + d.y * t - hAt(o.x + d.x * t, o.z + d.z * t);
        if (above(0) <= 0) return null;
        for (let t = 0.5; t < 4000; ) {   // 4km より先(空)は探さない
          const t1 = t + Math.max(0.5, t * 0.008);
          if (above(t1) <= 0) { let a = t, b = t1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (above(m) > 0) a = m; else b = m; } return d.clone().multiplyScalar((a + b) / 2).add(o); }
          t = t1;
        }
        return null;
      }
      if (OSAKA_COURSE && gunmaCourse?.floorHeightAt) {   // 大阪の地表: 道路・建物を通りぬけて、地面(川・堀の高さも)を指す
        plane.constant = 0; let p = ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
        for (let k = 0; k < 3 && p; k++) { plane.constant = -gunmaCourse.floorHeightAt(p.x, p.z); p = ray.ray.intersectPlane(plane, hit) ? hit.clone() : p; }
        plane.constant = 0; return p;
      }
      return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
    };
    // 立体: 見えている物(建物・道路など)の表面を指す。開発ツールの表示そのものは除く
    const pickSolid = (cx, cy) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); ray.far = 4000;
      const hs = ray.intersectObjects(scene.children, true);
      for (const h of hs) { let o = h.object, skip = !o.visible; while (o && !skip) { if (o === group || o.name === 'sky' || o.isSky) skip = true; o = o.parent; } if (!skip && h.object.isMesh) return h.point.clone(); }
      return pickGround(cx, cy);
    };
    const pickAt = (cx, cy) => (dev.surf === 'solid' ? pickSolid(cx, cy) : pickGround(cx, cy));
    // 高さ: 地表は地面(大阪は道路を除いた地面)、立体は点を打った所の高さ
    const floorY = (x, z) => (OSAKA_COURSE ? (gunmaCourse?.floorHeightAt?.(x, z) ?? 0) : gunmaCourse?.groundHeightAt ? gunmaCourse.groundHeightAt(x, z) : 0);
    const groundY = (x, z, fallback) => (fallback !== undefined && fallback !== null && dev.surfNow === 'solid' ? fallback : floorY(x, z));
    const snap = (v) => Math.round(v / dev.step) * dev.step;   // 点は選んだきざみの位置に打つ
    const q25 = (v) => String(Math.round(v / dev.step) * dev.step).replace(/(\.\d{2})\d+$/, '$1');
    // 地面の上の表示(線・塗り)。どこからでも見えるよう、地面に隠れない描き方
    const group = new THREE.Group(); group.name = 'dev-tool-marks'; scene.add(group);
    const lineMat = COLORS.map(([, css]) => new THREE.LineBasicMaterial({ color: css, depthTest: false, transparent: true }));
    const fillMat = COLORS.map(([, css]) => new THREE.MeshBasicMaterial({ color: css, depthTest: false, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
    const dotGeo = new THREE.SphereGeometry(0.12, 8, 6);
    const dense = (pts, closed) => {   // 地形に沿うよう、線を 1m おきに細かくして高さを取り直す
      const out = [], P = closed && pts.length > 2 ? pts.concat([pts[0]]) : pts;
      for (let k = 0; k + 1 < P.length; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az))); for (let t = 0; t < m; t++) { const x = ax + (bx - ax) * t / m, z = az + (bz - az) * t / m, sy = P[k][2] != null && P[k + 1][2] != null ? P[k][2] + (P[k + 1][2] - P[k][2]) * t / m : null; out.push(new THREE.Vector3(x, groundY(x, z, sy) + 0.3, z)); } }
      const L = P[P.length - 1]; out.push(new THREE.Vector3(L[0], groundY(L[0], L[1], L[2]) + 0.3, L[1])); return out;
    };
    const buildObj = (it) => {
      const g = new THREE.Group(), ci = it.fill ?? it.color; dev.surfNow = it.surf;
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(dense(it.pts, it.closed)), lineMat[ci]); l.renderOrder = 999; g.add(l);
      for (const [x, z, y] of it.pts) { const s = new THREE.Mesh(dotGeo, lineMat[ci]); s.position.set(x, groundY(x, z, y) + 0.3, z); s.renderOrder = 999; g.add(s); }
      if (it.fill !== undefined && it.pts.length > 2) {
        const tri = THREE.ShapeUtils.triangulateShape(it.pts.map(([x, z]) => new THREE.Vector2(x, z)), []), v = [];
        for (const t of tri) for (const k of t) { const [x, z, y] = it.pts[k]; v.push(x, groundY(x, z, y) + 0.3, z); }
        const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        const m = new THREE.Mesh(gg, fillMat[ci]); m.renderOrder = 998; g.add(m);
      }
      return g;
    };
    const redraw = (it) => { if (it.obj) group.remove(it.obj); it.obj = buildObj(it); group.add(it.obj); };
    const writeOut = () => {
      outEl.value = dev.items.filter((it) => it.pts.length >= 2).map((it, n) => `${n + 1}. ${COLORS[it.fill ?? it.color][0]} ${it.fill !== undefined ? '塗り' : it.closed ? '線(閉じた)' : '線'}${it.surf === 'solid' ? '(立体)' : ''}: ${it.pts.map(([x, z]) => `${q25(x)},${q25(z)}`).join(' ')}`).join('\n');
    };
    const inside = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    const area = (pts) => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(a / 2); };
    // 線: 引いている途中の線(dev.drawing)と、カーソルまでの仮の線
    let rubber = null;
    const setRubber = (p) => {
      if (rubber) { group.remove(rubber); rubber = null; }
      const D = dev.drawing; if (!D || !p || !D.pts.length) return;
      dev.surfNow = D.surf; const L0 = D.pts[D.pts.length - 1];
      rubber = new THREE.Line(new THREE.BufferGeometry().setFromPoints(dense([L0, [snap(p.x), snap(p.z), D.surf === 'solid' ? p.y : null]], false)), lineMat[D.color]); rubber.renderOrder = 999; group.add(rubber);
    };
    const endLine = () => {
      const D = dev.drawing; dev.drawing = null; setRubber(null);
      if (!D) return;
      if (D.pts.length < 2) { group.remove(D.obj); dev.items.splice(dev.items.indexOf(D), 1); }
      writeOut();
    };
    const screenOf = (x, z, y) => { dev.surfNow = dev.drawing?.surf; const v = new THREE.Vector3(x, groundY(x, z, y), z).project(camera), r = renderer.domElement.getBoundingClientRect(); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; };
    const clickAt = (cx, cy) => {
      const p = pickAt(cx, cy); if (!p) return;
      if (dev.tool === 'line') {
        let D = dev.drawing;
        if (!D) { D = { color: dev.color, pts: [], closed: false, surf: dev.surf }; dev.items.push(D); dev.drawing = D; dev.history.push({ type: 'add', it: D }); }
        if (D.pts.length >= 3) { const [sx, sy] = screenOf(D.pts[0][0], D.pts[0][1], D.pts[0][2]); if (Math.hypot(sx - cx, sy - cy) < 12) { D.closed = true; redraw(D); endLine(); return; } }   // 最初の点をクリック → 閉じる
        const x = snap(p.x), z = snap(p.z), last = D.pts[D.pts.length - 1];
        if (last && Math.hypot(last[0] - x, last[1] - z) < 0.05) return;   // 同じ所(ダブルクリックの 2 回目など)
        D.pts.push(dev.surf === 'solid' ? [x, z, p.y] : [x, z]); dev.history.push({ type: 'point', it: D }); redraw(D); writeOut();
      } else if (dev.tool === 'fill') {
        const cand = dev.items.filter((it) => it !== dev.drawing && it.pts.length >= 3 && inside(it.pts, p.x, p.z)).sort((a, b) => area(a.pts) - area(b.pts));
        const it = cand[0]; if (!it) return;
        dev.history.push({ type: 'fill', it, prev: it.fill, prevClosed: it.closed });
        it.fill = dev.color; it.closed = true; redraw(it); writeOut();
      }
    };
    let downAt = null;
    window.addEventListener('pointerdown', (e) => {   // 画面の上に重なった表示の上からでも使える(ボタンなどは除く)
      if (!dev.on || dev.tool === 'hand' || e.button !== 0 || e.target.closest?.('#dev-tool, button, input, textarea, select, a')) { downAt = null; return; }
      downAt = [e.clientX, e.clientY];
    });
    window.addEventListener('pointerup', (e) => {   // 動かさずに離したらクリック(少しでもドラッグしたら視点を動かしただけ)
      if (!downAt) return; const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]); downAt = null;
      if (moved < 6) clickAt(e.clientX, e.clientY);
    });
    window.addEventListener('dblclick', () => { if (dev.on && dev.tool === 'line') endLine(); });
    window.addEventListener('keydown', (e) => { if (!dev.on) return; if (e.key === 'Enter') endLine(); if (e.key === 'Escape' && dev.drawing) { e.stopPropagation(); endLine(); } }, true);
    let pendingMove = null;
    window.addEventListener('pointermove', (e) => {   // 1 コマに 1 回だけ地面を調べる(重くしない)
      if (!dev.on) return;
      const first = !pendingMove; pendingMove = e; if (!first) return;
      requestAnimationFrame(() => { const ev = pendingMove; pendingMove = null; const p = pickAt(ev.clientX, ev.clientY); curEl.textContent = p ? `${q25(p.x)},${q25(p.z)}` : ''; setRubber(p); });
    });
    panel.querySelector('#dev-undo').onclick = () => {
      const h = dev.history.pop(); if (!h) return;
      if (h.type === 'point') { h.it.pts.pop(); if (!h.it.pts.length) { group.remove(h.it.obj); dev.items.splice(dev.items.indexOf(h.it), 1); if (dev.drawing === h.it) dev.drawing = null; dev.history = dev.history.filter((x) => x.it !== h.it); } else { h.it.closed = false; redraw(h.it); } }
      else if (h.type === 'fill') { h.it.fill = h.prev; h.it.closed = h.prevClosed; redraw(h.it); }
      else if (h.type === 'add') { group.remove(h.it.obj); dev.items.splice(dev.items.indexOf(h.it), 1); if (dev.drawing === h.it) dev.drawing = null; }
      setRubber(null); writeOut();
    };
    panel.querySelector('#dev-clear').onclick = () => { for (const it of dev.items) group.remove(it.obj); dev.items = []; dev.history = []; dev.drawing = null; setRubber(null); writeOut(); };
    panel.querySelector('#dev-copy').onclick = () => {
      endLine(); const text = outEl.value; if (!text) return;
      const done = () => { const b = panel.querySelector('#dev-copy'); b.textContent = 'コピーしました'; setTimeout(() => { b.textContent = '指示内容コピー'; }, 900); };
      (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(done).catch(() => { outEl.select(); try { document.execCommand('copy'); done(); } catch (_) {} });
    };
    renderButtons();
    devToolBusy = () => dev.on && dev.tool !== 'hand';
    toggleDevTool = () => {
      dev.on = !dev.on; panel.style.display = dev.on ? 'block' : 'none'; group.visible = dev.on;
      if (!dev.on) { endLine(); dev.tool = 'hand'; renderButtons(); }
      document.body.dataset.devTool = String(dev.on);
      if (OSAKA_COURSE && osakaDay !== dev.on) {   // 夜間モード(星・窓明かり・街灯など)も開いている間だけ切る。閉じたら元に戻す
        osakaDay = dev.on;
        if (osakaDay) { osakaNightBeforeDay = nightMode; nightMode = false; } else nightMode = osakaNightBeforeDay;
        applyNight();
      }   // 大阪: 開発ツールを開いている間は昼の明るさ
    };
    window.__devTool = dev;
  }
  // ダブルクリックで視点の中心を車に戻す
  renderer.domElement.addEventListener('dblclick', () => { if (!devToolBusy()) { if (pedestrian?.active) pedestrian.recentre(); else cam.panX = cam.panZ = 0; } });
  window.addEventListener('pointerup', () => {
    // 動かしていないタップ(視点切替)や、画面外のボタンを押しただけでは「カメラを動かした」と数えない
    if ((cam.dragging || cam.panning) && !(demoActive && demoTapMove < 12)) cam.lastDrag = performance.now();
    cam.dragging = false;
    cam.panning = false;
    // デモ中、ほぼ動かさずに離した(クリック/タップ)なら視点を切り替える。
    // ドラッグした場合はデモを継続し、カメラだけ動かす。
    // 4コースデモを終わるのは左上の「戻る」ボタンだけ(PC・スマホ共通)。
    if (demoActive && (DEMO_SEQUENCE_ACTIVE || CAR2_MODE) && demoTapMove < 12) {
      if (DEMO_SEQUENCE_ACTIVE) demoTapStep();
      else if (IS_MOBILE) switchBonnetView();
      else exitCar2Demo();
    }
    demoTapMove = 1e9;
  });
  window.addEventListener('pointermove', (e) => {
    if(pedestrian?.active){
      if(e.target===renderer.domElement&&!pauseMode&&!musicMode){
        if(e.buttons&2)pedestrian.pan(e.movementX,e.movementY);
        else if(e.buttons&1)pedestrian.look(e.movementX,e.movementY);
      }
      return;
    }
    if (cam.panning) {
      // 画面の左右・上下の動きを、カメラの向きに合わせた地面の向きへ(遠いほど大きく動く)
      const a = player.heading + Math.PI + cam.yaw, k = Math.max(0.05, cam.dist * 0.0022);
      const rx = Math.cos(a), rz = -Math.sin(a), fx = -Math.sin(a), fz = -Math.cos(a);
      cam.panX += (-e.movementX * rx + e.movementY * fx) * k * 2;
      cam.panZ += (-e.movementX * rz + e.movementY * fz) * k * 2;
      return;
    }
    if (!cam.dragging) return;
    demoTapMove += Math.abs(e.movementX) + Math.abs(e.movementY);
    cam.yaw -= e.movementX * 0.005;
    const pitchMin = bonnetView === 2 ? CAM_PITCH_MIN_FIRST_PERSON : CAM_PITCH_MIN;
    cam.pitch = clamp(cam.pitch + e.movementY * 0.004, pitchMin, CAM_PITCH_MAX);
    cam.lastDrag = performance.now();
  });

  // デモは画面に触れるとカメラを振れるが、それだけでは終われない。
  // 触れている間と離してから3.5秒だけ、左上に「戻る」を出して逃げ道にする。
  // ボタンはcanvasの外なのでdemoTapMoveが0にならず、押しても視点は切り替わらない。
  const DEMO_BACK_BUTTON_LINGER_MS = 3500;
  let demoBackButton = null;
  let demoBackButtonHideTimer = 0;
  function ensureDemoBackButton() {
    if (demoBackButton) return demoBackButton;
    const button = document.createElement('button');
    button.id = 'demo-back-btn';
    button.type = 'button';
    button.textContent = '戻る';
    button.style.cssText =
      'position:fixed;left:14px;top:14px;z-index:80;'
      + 'padding:10px 22px;border:2px solid #fff;border-radius:6px;'
      + 'background:transparent;color:#fff;'
      + 'font:800 16px/1 "Arial Black","Yu Gothic",Meiryo,sans-serif;'
      + 'letter-spacing:0.18em;cursor:pointer;'
      + 'opacity:0;pointer-events:none;transition:opacity 160ms ease;'
      + 'touch-action:manipulation;-webkit-tap-highlight-color:transparent;';
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      exitDemoSequenceToTitle();
    });
    document.body.append(button);
    demoBackButton = button;
    return button;
  }
  // 「戻る」(と「Music」)を出す / 隠す
  // 「戻る」と操作の説明(スワイプでカメラ / タップで視点切替)を出す/隠す
  function setDemoButtonsVisible(on) {
    if (demoBackButton) {
      demoBackButton.style.opacity = on ? '1' : '0';
      demoBackButton.style.pointerEvents = on ? 'auto' : 'none';
    }
    const hint = document.querySelector('#demo .hint');
    if (hint) hint.style.opacity = on ? '1' : '0';
    const word = DEMO_STAY && document.querySelector('#demo .word');   // スマホのデモの「PC PLAY ONLY」も一緒に
    if (word) word.style.opacity = on ? '1' : '0';
    document.body.dataset.demoBackButtonVisible = String(on);
  }
  function showDemoBackButton() {
    if (!DEMO_SEQUENCE_ACTIVE || !demoActive || musicMode) return;   // 音楽画面を開いている間は出さない
    const button = ensureDemoBackButton();
    clearTimeout(demoBackButtonHideTimer);
    demoBackButtonHideTimer = 0;
    setDemoButtonsVisible(true);
  }
  function scheduleHideDemoBackButton() {
    if (!demoBackButton || !DEMO_SEQUENCE_ACTIVE) return;
    clearTimeout(demoBackButtonHideTimer);
    demoBackButtonHideTimer = setTimeout(() => setDemoButtonsVisible(false), DEMO_BACK_BUTTON_LINGER_MS);
  }
  window.addEventListener('pointerdown', showDemoBackButton, { capture: true });
  window.addEventListener('pointerup', scheduleHideDemoBackButton);
  window.addEventListener('pointercancel', scheduleHideDemoBackButton);
  window.addEventListener('wheel', (e) => {
    if (musicMode) return;   // 音楽メニュー中はホイールを曲選択に使う
    if(pedestrian?.active){
      if(!pauseMode)pedestrian.zoomBy(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1));
      return;
    }
    // 日本橋はビルを眺められるよう、ずっと遠くまで引ける
    cam.dist = clamp(cam.dist * (1 + e.deltaY * 0.001), 5.5, WIDE_ZOOM_COURSE ? 4000 : 28);
  }, { passive: true });

  // スマホ: 2本指でつまむ/広げるとカメラが寄る/引く(PC のホイールと同じ範囲)。
  // つまんでいる間は 1 本指のカメラ回転とタップの視点切替はしない。ページ自体は拡大しない。
  if (IS_MOBILE) {
    renderer.domElement.style.touchAction = 'none';
    const pinchPts = new Map();
    let pinch = null;   // { d0: 始めの指の間隔, dist0: 始めのカメラ距離 }
    // 指の本数が変わったら基準を取り直す。ちょうど 2 本ならその 2 本と今の距離から、それ以外はつまむのをやめる
    const resetPinch = () => {
      pinch = pinchPts.size === 2 ? { d0: fingerGap(), dist0: cam.dist } : null;
    };
    const fingerGap = () => {
      const [p1, p2] = [...pinchPts.values()];
      return Math.max(1, Math.hypot(p1.x - p2.x, p1.y - p2.y));
    };
    renderer.domElement.addEventListener('pointerdown', (e) => {
      pinchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      resetPinch();
      if (pinchPts.size >= 2) {
        cam.dragging = false;
        cam.panning = false;
        demoTapMove = 1e9;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!pinchPts.has(e.pointerId)) return;
      pinchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || pinchPts.size < 2 || musicMode) return;
      cam.dist = clamp(pinch.dist0 * pinch.d0 / fingerGap(), 5.5, WIDE_ZOOM_COURSE ? 4000 : 28);
      cam.dragging = false;
      cam.lastDrag = performance.now();   // デモ中も、つまんだ距離をそのまま保つ
      demoTapMove = 1e9;
    });
    for (const type of ['pointerup', 'pointercancel']) {
      window.addEventListener(type, (e) => {
        if (!pinchPts.delete(e.pointerId)) return;
        resetPinch();
      });
    }
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    if (tapeTown) renderer.setPixelRatio(sharpCar ? carScale() : tapeScale());
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Follow the map's road surface: cast a ray down from above the car —
  // 車の高さ(約2.7m)×1.2 の位置から — so the car rides on top of the road
  // slab instead of sinking into it, climbs bridges/slopes, and still never
  // pops up onto rooftops (the ray starts below them). Falls back to y=0.
  const RIDE_RAY = 2.7 * 1.2;
  const groundCaster = new THREE.Raycaster();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const UP = new THREE.Vector3(0, 1, 0);
  const rayOrigin = new THREE.Vector3();
  const roadSurfaceNormal = new THREE.Vector3();
  const roadSurfaceLocalUp = new THREE.Vector3();
  const roadTiltEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const roadTiltTarget = new THREE.Quaternion();
  const aiRoadNormal = new THREE.Vector3();
  const driveTiltEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const driveTiltTarget = new THREE.Quaternion();
  const smoothedRoadTilt = new THREE.Quaternion();
  const combinedTiltTarget = new THREE.Quaternion();
  const seaBridgeInverse = new THREE.Matrix4();
  const seaBridgeWorldNormal = new THREE.Vector3();
  const seaBridgeLocalNormal = new THREE.Vector3();
  function ignoresRoadTriangleWalls(object) {
    return (
      Boolean(MAP_CONFIG.ignoreRoadTriangleWalls)
        && roadMeshes.includes(object)
    ) || (
      STRAIGHT_SEQUENCE_COURSE
        && car2DrivableMeshes.includes(object)
    );
  }
  function minimumGroundNormalY(object) {
    // インディアナポリスのM06/M07バンクは、ほぼ垂直に近い分割面も走行面として
    // 扱う。道路以外の壁材質には適用しない。
    if (COURSE_KEY === 'indy' && roadMeshes.includes(object)) return 0.02;
    return ignoresRoadTriangleWalls(object) ? 0.2 : 0.55;
  }
  function raycastHeightAt(x, z, targets, startY = null) {
    if (!targets || !targets.length) return null;
    const y = startY ?? mapRayTop;
    rayOrigin.set(x, y, z);
    groundCaster.set(rayOrigin, DOWN);
    groundCaster.far = Math.max(20, y - mapRayBottom + 20);
    const hit = groundCaster.intersectObjects(targets, true).find((candidate) => {
      if (!candidate.face) return true;
      wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
      // glTF 変換時に面の表裏が反転していても、水平に近い面なら地表として扱う。
      // ぐんまーのバンク道路は三角形ごとの傾斜が大きいため、道路材質だけ
      // より急な面まで支持面として認識する。
      const minGroundNormalY = minimumGroundNormalY(candidate.object);
      return Math.abs(wallNormal.y) > minGroundNormalY;
    });
    return hit ? hit.point.y : null;
  }
  function getRoadHeightAt(x, z) {
    return raycastHeightAt(x, z, roadMeshes);
  }
  function getRoadHeightNear(x, z, referenceY) {
    if (!roadMeshes.length) return null;
    rayOrigin.set(x, mapRayTop, z);
    groundCaster.set(rayOrigin, DOWN);
    groundCaster.far = Math.max(20, mapRayTop - mapRayBottom + 20);
    const candidates = groundCaster.intersectObjects(roadMeshes, true)
      .filter((candidate) => {
        if (!candidate.face) return false;
        wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
        const minGroundNormalY = minimumGroundNormalY(candidate.object);
        return Math.abs(wallNormal.y) > minGroundNormalY;
      })
      .sort((left, right) =>
        Math.abs(left.point.y - referenceY) - Math.abs(right.point.y - referenceY));
    return candidates[0]?.point.y ?? null;
  }
  function getRoadSurfaceAt(x, z, referenceY) {
    if (!roadMeshes.length) return null;
    rayOrigin.set(x, mapRayTop, z);
    groundCaster.set(rayOrigin, DOWN);
    groundCaster.far = Math.max(20, mapRayTop - mapRayBottom + 20);
    const candidates = groundCaster.intersectObjects(roadMeshes, true)
      .filter((candidate) => {
        if (!candidate.face) return false;
        wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
        const minGroundNormalY = minimumGroundNormalY(candidate.object);
        return Math.abs(wallNormal.y) > minGroundNormalY;
      })
      .sort((left, right) =>
        Math.abs(left.point.y - referenceY) - Math.abs(right.point.y - referenceY));
    return candidates[0] ?? null;
  }
  function getDrivableSurfacesAt(x, z) {
    if (!car2DrivableMeshes.length) return null;
    rayOrigin.set(x, mapRayTop, z);
    groundCaster.set(rayOrigin, DOWN);
    groundCaster.far = Math.max(20, mapRayTop - mapRayBottom + 20);
    return groundCaster.intersectObjects(car2DrivableMeshes, true)
      .filter((candidate) => {
        if (!candidate.face) return false;
        wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
        const minGroundNormalY = minimumGroundNormalY(candidate.object);
        return Math.abs(wallNormal.y) > minGroundNormalY;
      });
  }
  function getDrivableSurfaceAt(x, z, referenceY) {
    const candidates = getDrivableSurfacesAt(x, z);
    if (!candidates?.length) return null;
    candidates.sort((left, right) =>
      Math.abs(left.point.y - referenceY) - Math.abs(right.point.y - referenceY));
    const hit = candidates[0];
    return hit && Math.abs(hit.point.y - referenceY) < 3 ? hit : null;
  }
  function getTopDrivableHeightAt(x, z) {
    return getDrivableSurfacesAt(x, z)?.[0]?.point.y ?? null;
  }
  function getDrivableHeightAt(x, z, referenceY) {
    return getDrivableSurfaceAt(x, z, referenceY)?.point.y ?? null;
  }
  function getMapSurfacesAt(x, z) {
    const supportMeshes = MAP_CONFIG.fallOutsideRoad
      ? roadMeshes
      : MAP_CONFIG.supportSurfaceMode === 'drivable'
        ? car2DrivableMeshes
        : mapSurfaceMeshes;
    if (!supportMeshes.length) return [];
    rayOrigin.set(x, mapRayTop, z);
    groundCaster.set(rayOrigin, DOWN);
    groundCaster.far = Math.max(20, mapRayTop - mapRayBottom + 20);
    const hits = groundCaster.intersectObjects(supportMeshes, true)
      .filter((candidate) => {
        if (!candidate.face) return false;
        wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
        const minGroundNormalY = minimumGroundNormalY(candidate.object);
        return Math.abs(wallNormal.y) > minGroundNormalY;
      });
    // 嵐が丘の草原はどこでも走れる。巨大な地面メッシュへはレイを飛ばさず、
    // 高さの格子から直接、地面の面を作って返す。
    if (GRID_GROUND_COURSE && gunmaCourse?.ground) {
      // 大阪: 床は地面(高架の下も走れる)。高架・ランプの路面はレイで拾い、車の高さに近い方を使う
      const y = gunmaCourse.floorHeightAt ? gunmaCourse.floorHeightAt(x, z) : gunmaCourse.groundHeightAt(x, z);
      // 富士: 路面(コース・分かれ道)の下の地面(路面より 0.6m 下)は拾わない。拾うと車が路面の下へ沈んだまま走る
      if ((FUJI_COURSE || AKAGI_COURSE) && !gunmaCourse.floorHeightAt && hits.some((h) => h.point.y > y + 0.05)) return hits;
      hits.push({
        point: new THREE.Vector3(x, y, z),
        face: { normal: gunmaCourse.groundNormalAt(x, z) },
        object: gunmaCourse.ground,
        distance: mapRayTop - y,
      });
    }
    return hits;
  }
  function roadSeamAssistHeight(object) {
    const baseHeight = playerClimbHeight;
    if (
      Number.isFinite(MAP_CONFIG.drivableSeamAssistRatio)
      && car2DrivableMeshes.includes(object)
    ) {
      return Math.max(
        baseHeight,
        playerVehicleHeight * MAP_CONFIG.drivableSeamAssistRatio
      );
    }
    // 強いアシストは道路として指定されたメッシュだけ。緑地・建物・側壁など
    // その他の材質は従来どおり車高の1/4を越えると通過できない。
    if (!roadMeshes.includes(object)) return baseHeight;
    return Math.max(
      baseHeight,
      playerVehicleHeight * (MAP_CONFIG.roadSeamAssistRatio ?? 0.25)
    );
  }
  function getMapSurfaceAt(x, z, referenceY, allowLayerJump = false) {
    // 橋・トンネル・山道が上下に重なる場所で、レイが一瞬だけ現在の面を
    // 外しても数m下の別レイヤーへ落ちないようにする。
    const maxLayerDrop = Math.max(1.2, playerVehicleHeight * 1.25);
    const candidates = getMapSurfacesAt(x, z).filter((candidate) => {
      const rise = candidate.point.y - referenceY;
      const maxStep = Math.max(0.05, roadSeamAssistHeight(candidate.object) - 0.01);
      const maxDrop = Math.max(maxLayerDrop, roadSeamAssistHeight(candidate.object));
      wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
      // 平らな段差は車高の1/4未満だけ許可する。連続した坂面は高さ差では
      // 拒否しないが、遠い上層・屋根へ一度に飛ばない高さ内に限定する。
      const isContinuousLayer = allowLayerJump || rise > -maxDrop;
      const maxSlopeRise = Math.max(maxStep, playerVehicleHeight * 1.25);
      const isSlope = Math.abs(wallNormal.y) < 0.995;
      return isContinuousLayer && (rise < maxStep || (isSlope && rise < maxSlopeRise));
    });
    candidates.sort((left, right) =>
      Math.abs(left.point.y - referenceY) - Math.abs(right.point.y - referenceY));
    return candidates[0] ?? null;
  }
  function seaBridgeHeightAt(bridge, x, z) {
    const along = (x - bridge.startX) * bridge.directionX
      + (z - bridge.startZ) * bridge.directionZ;
    const linearT = clamp(along / bridge.length, 0, 1);
    const smoothT = linearT * linearT * (3 - 2 * linearT);
    return bridge.startY + (bridge.targetY - bridge.startY) * smoothT;
  }
  function getSeaForwardBridgeSurface(referenceY) {
    if (COURSE_KEY !== 'sea') return null;
    const speed = player.vel.length();
    if (speed <= 0.3) return null;
    const directionX = player.vel.x / speed;
    const directionZ = player.vel.z / speed;

    if (
      seaSurfaceBridge
      && directionX * seaSurfaceBridge.directionX
        + directionZ * seaSurfaceBridge.directionZ < 0.35
    ) {
      seaSurfaceBridge = null;
    }
    if (!seaSurfaceBridge) {
      // 砂浜・草地・道路の境界にできた無面区間の先を探す。見つけた面へ
      // 即座にワープせず、現在高から次の面まで仮想スロープを作る。
      const lookAheadDistances = [0.6, 1.2, 1.8, 2.5, 3.3, 4.2, 5.2];
      for (const distance of lookAheadDistances) {
        const surface = getMapSurfaceAt(
          player.pos.x + directionX * distance,
          player.pos.z + directionZ * distance,
          referenceY,
          true
        );
        if (!surface) continue;
        seaSurfaceBridge = {
          startX: player.pos.x,
          startZ: player.pos.z,
          startY: player.pos.y
            - CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset - 0.012,
          targetY: surface.point.y,
          directionX,
          directionZ,
          // 高さ差が大きい境界ほど長い仮想坂にして、1フレームでの上下量と
          // 車体角度の急変を抑える。実メッシュが始まっても終点まではこの坂を使う。
          length: Math.max(
            distance,
            Math.min(7.5, 3 + Math.abs(surface.point.y - (
              player.pos.y - CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset - 0.012
            )) * 1.5)
          ),
          surface,
        };
        break;
      }
    }
    const bridge = seaSurfaceBridge;
    if (!bridge) return null;
    const along = (player.pos.x - bridge.startX) * bridge.directionX
      + (player.pos.z - bridge.startZ) * bridge.directionZ;
    if (along < -0.5 || along > bridge.length + 0.75) {
      seaSurfaceBridge = null;
      return null;
    }
    const linearT = clamp(along / bridge.length, 0, 1);
    const height = seaBridgeHeightAt(bridge, player.pos.x, player.pos.z);
    const derivative = (bridge.targetY - bridge.startY)
      * 6 * linearT * (1 - linearT) / bridge.length;
    seaBridgeWorldNormal.set(
      -bridge.directionX * derivative,
      1,
      -bridge.directionZ * derivative
    ).normalize();
    seaBridgeInverse.copy(bridge.surface.object.matrixWorld).invert();
    seaBridgeLocalNormal.copy(seaBridgeWorldNormal)
      .transformDirection(seaBridgeInverse)
      .normalize();
    return {
      ...bridge.surface,
      point: new THREE.Vector3(player.pos.x, height, player.pos.z),
      face: {
        ...bridge.surface.face,
        normal: seaBridgeLocalNormal.clone(),
      },
      seaBridgeInfo: bridge,
    };
  }
  function groundHeightAt(x, y, z) {
    if (!mapRoot) return 0;
    rayOrigin.set(x, y + RIDE_RAY, z);
    groundCaster.set(rayOrigin, DOWN);
    groundCaster.far = rayOrigin.y + 100;   // reach the ground from any height
    const hit = groundCaster.intersectObject(mapRoot, true)[0];
    return hit ? hit.point.y : y;
  }

  // 垂直の構築物(建物・壁)との当たり判定: 乗越え限界の少し上から進行方向へ短い
  // レイを3本飛ばし、ほぼ垂直な面に当たったら壁とみなして滑らせて止める。
  // 車高の1/4以下の白線・小段差はレイより下になるため壁扱いされず、
  // 坂や橋のスロープ(面が上を向いている)も素通りするので登坂を妨げない。
  const wallCaster = new THREE.Raycaster();
  const wallDir = new THREE.Vector3();
  const wallOrigin = new THREE.Vector3();
  const wallNormal = new THREE.Vector3();
  const wallFaceVertex = new THREE.Vector3();
  function wallFaceHeight(hit) {
    const position = hit.object?.geometry?.attributes?.position;
    if (!position || !hit.face) return Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const index of [hit.face.a, hit.face.b, hit.face.c]) {
      const y = wallFaceVertex
        .fromBufferAttribute(position, index)
        .applyMatrix4(hit.object.matrixWorld).y;
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    return maxY - minY;
  }
  function indyRoadContinuesPastWall(distance) {
    if (COURSE_KEY !== 'indy') return false;
    const maxHeightDifference = playerVehicleHeight * 10;
    return [0.6, 2.0].every((extraDistance) => {
      const roadAhead = getRoadSurfaceAt(
        player.pos.x + wallDir.x * (distance + extraDistance),
        player.pos.z + wallDir.z * (distance + extraDistance),
        player.pos.y
      );
      return roadAhead
        && Math.abs(roadAhead.point.y - player.pos.y) < maxHeightDifference;
    });
  }
  // ---- 赤城山のループ: くだりで駐車場を過ぎる / のぼりで草原を抜ける手前 → 2 秒で暗転 → 反対側の端を走っている状態に戻る(のぼりはふもとの直線の上) ----
  const akagiLoop = { fadeStart: 0, to: null, el: null, clearAt: 0, bottom: -1, top: -1 };
  function akagiLoopStep() {
    if (gunmaCourse.closed) return;   // 榛名湖: 一周の輪なので、そのまま走り続けられる(暗転しない)
    const route = gunmaCourse.route, n = route.length, L = akagiLoop, now = performance.now();
    if (!L.el) {
      // 暗転の幕: カメラのすぐ前に置いた黒い板(画面の合成に頼らないので、重くならない)
      L.el = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
      L.el.position.z = -0.7; L.el.renderOrder = 9999; L.el.visible = false; L.el.frustumCulled = false;
      if (!camera.parent) scene.add(camera);
      camera.add(L.el);
      // 下の端: 駐車場を過ぎて左へ曲がり終え、まっすぐな道に入った所(道の終わりから 110m 手前まで)。上の端: 草原に入る点から 100m ふもと側
      // 曲がり終え = 向きの変わりが 10 点(30m)続けて 1 度未満になった最初の点。カーブの途中で暗くならないように
      const head = (i) => Math.atan2(route[i + 1].x - route[i].x, route[i + 1].z - route[i].z);
      let straightAt = gunmaCourse.parkingEnd > 0 ? gunmaCourse.parkingEnd : n - 40;
      for (let i = straightAt; i < n - 12; i++) {
        let calm = true;
        for (let k = i; k < i + 10 && calm; k++) { let dh = Math.abs(head(k + 1) - head(k)); if (dh > Math.PI) dh = 2 * Math.PI - dh; calm = dh < Math.PI / 180; }
        if (calm) { straightAt = i; break; }
      }
      L.bottom = Math.min(n - 37, straightAt + 8);   // 直線に入って 24m 走ってから
      if (gunmaCourse.fadeIndex > 0) L.bottom = gunmaCourse.fadeIndex;   // 決めた所(榛名山: 駐車場B に着いたら)
      document.body.dataset.akagiLoopBottom = String(L.bottom);
      L.top = Math.max(gunmaCourse.start + 4, (gunmaCourse.meadowFrom ?? gunmaCourse.start) + 33);
    }
    // 幕の濃さ: 暗転は 2 秒かけて 0 → 1、戻ったあとは 0.5 秒で 1 → 0
    const dark = L.to ? Math.min(1, (now - L.fadeStart) / 2000) : L.clearAt ? THREE.MathUtils.clamp(1 - (now - L.clearAt) / 500, 0, 1) : 0;
    if (!L.to && L.clearAt && dark <= 0) L.clearAt = 0;
    L.el.material.opacity = dark; L.el.visible = dark > 0;
    let ci = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = (player.pos.x - route[i].x) ** 2 + (player.pos.z - route[i].z) ** 2; if (d < bd) { bd = d; ci = i; } }
    if (bd > 30 * 30) return;   // 道から離れている
    const a = route[Math.max(0, ci - 1)], b = route[Math.min(n - 1, ci + 1)];
    const along = player.vel.x * (b.x - a.x) + player.vel.z * (b.z - a.z);   // > 0: くだり
    if (!L.to) {
      if (Math.hypot(player.vel.x, player.vel.z) < 2) return;   // 止まっているときは何もしない
      if (along > 0 && ci >= L.bottom) L.to = 'top'; else if (along < 0 && ci <= L.top) L.to = 'bottom';
      if (L.to) L.fadeStart = now;
      return;
    }
    if (now - L.fadeStart < 2000 && ci > 2 && ci < n - 3) return;   // 暗転のあいだ(道の端まで来たらすぐ)
    // 反対側の端へ: くだり = 案内所の前、のぼり = ふもとの直線の上。車線は開始位置を選んだときと同じ
    const down = L.to === 'top'; let index = gunmaCourse.loopTopIndex ?? gunmaCourse.start;   // くだり: 決めた所(赤城山: のばした直線の上)、なければ案内所の前
    if (!down) index = Math.min(n - 3, (gunmaCourse.bottomStraight ?? n - 40) + 45);   // のぼり: ふもとの直線の上(道の終わりから 135m 先)。上り向きで直線を走ってから駐車場の前へ
    const p = route[index], nx = route[down ? Math.min(n - 1, index + 1) : Math.max(0, index - 1)], nn = gunmaCourse.tangents[index], off = down ? 1.2 : -1.8;
    const heading = Math.atan2(nx.x - p.x, nx.z - p.z), speed = Math.hypot(player.vel.x, player.vel.z);
    player.pos.set(p.x + nn.x * off, p.y + 0.05, p.z + nn.z * off);
    player.heading = heading; player.vel.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
    car2LastRoadPos.copy(player.pos);
    L.to = null; L.clearAt = now + 150;   // 0.15 秒は真っ暗のまま、そのあと明るくする
    document.body.dataset.akagiLoopCount = String(Number(document.body.dataset.akagiLoopCount || 0) + 1);
  }
  function collideWalls(dt) {
    if (!mapRoot || MAP_CONFIG.ignoreMapWallCollisions) return false;
    const speed = player.vel.length();
    if (speed < 0.3) return false;
    wallDir.copy(player.vel).multiplyScalar(1 / speed);
    const reach = 2.5 + speed * dt;
    wallCaster.far = reach;
    let collided = false;
    for (const side of [-0.85, 0, 0.85]) {
      wallOrigin.set(
        player.pos.x - wallDir.z * side,
        player.pos.y + Math.max(0.05, playerClimbHeight + 0.005),
        player.pos.z + wallDir.x * side
      );
      wallCaster.set(wallOrigin, wallDir);
      const hit = ((FUJI_COURSE || AKAGI_COURSE) && gunmaCourse?.colliders ? wallCaster.intersectObjects([mapRoot, ...gunmaCourse.colliders], true) : wallCaster.intersectObject(mapRoot, true)).find((candidate) => {
        if (!candidate.face) return false;
        if (COURSE_KEY === 'harunako' && (autoDrive || demoActive) && candidate.object.name === 'akagi-parked-car-hit') return false;
        // 地理データの街(TOKYO・湘南): 元の地図(GLB)は隠してあり、建物の当たりは地図データ側で判定する。
        // 隠した元の地図の建物に当たると、今の道路の上に見えない壁ができるので通す
        if (OSM_COURSE) { for (let o = candidate.object; o; o = o.parent) if (!o.visible) return false; }
        // このマップ群では道路と壁の材質色が必ず異なる。道路色として登録した
        // メッシュは、垂直に見える三角面も坂・バンクの継ぎ目なので壁にしない。
        if (
          roadMeshes.includes(candidate.object)
          || nonWallMeshes.includes(candidate.object)
          || (COURSE_KEY === 'indy' && car2DrivableMeshes.includes(candidate.object))
        ) {
          return false;
        }
        wallNormal.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld);
        // 道路色以外のうち「明らかに垂直」な面だけを壁にする。85度未満の
        // 地形斜面・粗い三角面はここで止めず、路面追従へ渡す。
        if (Math.abs(wallNormal.y) > 0.08) return false;
        // 森林マップ同士の接続位置に残った横断方向の終端片は壁ではない。
        // 道路沿いの外壁（主にX法線）は維持し、接続面（主にZ法線）だけ通す。
        if (
          COURSE_KEY === 'forest'
          && Math.abs(wallNormal.z) > 0.7
          && [...mapSequenceSeamZs, ...mapSequenceLoopSeamZs]
            .some((seamZ) => Math.abs(candidate.point.z - seamZ) <= 5)
        ) {
          document.body.dataset.forestSeamWallPasses = String(
            Number(document.body.dataset.forestSeamWallPasses || 0) + 1
          );
          return false;
        }
        // 森林地帯の道路脇には変換時に細い縦リップが混ざる。車高の約1/3以下は
        // 路面の微細な凹凸として通過させ、木や明確な壁だけを衝突対象に残す。
        if (
          COURSE_KEY === 'forest'
          && wallFaceHeight(candidate) <= playerVehicleHeight * 0.35
        ) {
          document.body.dataset.forestMicroBumpPasses = String(
            Number(document.body.dataset.forestMicroBumpPasses || 0) + 1
          );
          return false;
        }
        if (indyRoadContinuesPastWall(candidate.distance)) {
          // 道路が壁面のさらに先まで続いているなら、それは外周壁ではなく
          // バンク内部の立った継ぎ目。上り・下り・横滑りを問わず通過させる。
          document.body.dataset.indyBankSeamPasses = String(
            Number(document.body.dataset.indyBankSeamPasses || 0) + 1
          );
          return false;
        }
        // 地図設定で壁色と明示された面は、細かな三角分割で1面の高さが低くても
        // 垂直である限り必ず壁として止める。
        if (wallMeshes.includes(candidate.object)) return true;
        // 垂直面の乗越え限界は常に車高1/4。急坂追従用の roadSeamAssistRatio は
        // 高さ・姿勢計算だけに使い、垂直壁の通過許可には使わない。
        return wallFaceHeight(candidate) > playerClimbHeight + 0.005;
      });
      if (!hit || !hit.face) continue;
      collided = true;
      wallNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      if (wallNormal.dot(wallDir) > 0) wallNormal.negate(); // 面の向きを車側へ
      const into = player.vel.x * wallNormal.x + player.vel.z * wallNormal.z;
      if (into < 0) {
        player.vel.x -= wallNormal.x * into;                // 壁沿いに滑らせる
        player.vel.z -= wallNormal.z * into;
        player.vel.multiplyScalar(0.9);
      }
      const pen = Math.min(reach - hit.distance, 0.5);
      player.pos.x += wallNormal.x * pen;
      player.pos.z += wallNormal.z * pen;
    }
    if (collided) {
      mapWallCollisionCount++;
      document.body.dataset.mapWallCollisionCount = String(mapWallCollisionCount);
    }
    return collided;
  }

  const TOKYO_LOOP_EDGE_Z = 1652.25;
  // 「1周ぶん」の距離。CPU車の走行ラインの端から端(z=+1644〜-1644)と同じ値にする。
  // 地図コピーの間隔・自車のループ周期・CPU車の巻き戻し量をすべてこれに揃える。
  // 揃っていないと、継ぎ目でCPU車が跳ねたり、コピーの道路から外れた場所
  // (壁の中や空中)に描かれたりする。CPU車は走行ラインから2.8m以上離れると
  // 引き戻されるので、巻き戻し量はライン長を超えられない＝この値が上限。
  const TOKYO_LOOP_PERIOD_Z = 3288;
  const TOKYO_LOOP_ENTRY_Z = TOKYO_LOOP_PERIOD_Z - TOKYO_LOOP_EDGE_Z;   // 1635.75
  const car2LastRoadPos = new THREE.Vector3();

  function setupMapLoopPortal() {
    mapLoopPortal = null;
    mapLoopCount = 0;
    document.body.dataset.mapLoopCount = '0';
    document.body.dataset.mapLoopReady = 'false';
    if (!['vertical', 'sequence'].includes(MAP_CONFIG.loopMode)) return;
    if (!mapRoot || !mapSpawn || !mapBounds || mapBounds.isEmpty()) return;

    if (CAR2_MODE) {
      mapLoopPortal = {
        minZ: -TOKYO_LOOP_EDGE_Z,
        maxZ: TOKYO_LOOP_EDGE_Z,
        entryMinZ: -TOKYO_LOOP_ENTRY_Z,
        entryMaxZ: TOKYO_LOOP_ENTRY_Z,
      };
    } else {
      const inset = Math.max(0.5, Math.min(2, (mapBounds.max.z - mapBounds.min.z) * 0.002));
      mapLoopPortal = {
        minZ: mapBounds.min.z,
        maxZ: mapBounds.max.z,
        entryMinZ: mapBounds.min.z + inset,
        entryMaxZ: mapBounds.max.z - inset,
      };
    }
    document.body.dataset.mapLoopReady = 'true';
    document.body.dataset.mapLoopMinZ = mapLoopPortal.minZ.toFixed(3);
    document.body.dataset.mapLoopMaxZ = mapLoopPortal.maxZ.toFixed(3);
    document.body.dataset.mapLoopEntryMinZ = mapLoopPortal.entryMinZ.toFixed(3);
    document.body.dataset.mapLoopEntryMaxZ = mapLoopPortal.entryMaxZ.toFixed(3);
  }

  function wrapMapAtRoadEnds() {
    if (!mapLoopPortal) return false;
    const outwardMin = player.pos.z < mapLoopPortal.minZ && player.vel.z < 0;
    const outwardMax = player.pos.z > mapLoopPortal.maxZ && player.vel.z > 0;
    if (!outwardMin && !outwardMax) return false;

    // 縦に同じ地図をつないだだけのループ。X・向き・速度は変えない。
    player.pos.z = outwardMin
      ? mapLoopPortal.entryMaxZ
      : mapLoopPortal.entryMinZ;
    // ループ先だけは反対端との標高差を許可し、着地点の最寄り面へ移す。
    const loopSurface = getMapSurfaceAt(player.pos.x, player.pos.z, player.pos.y, true);
    player.pos.y = loopSurface?.point.y ?? mapSpawn?.y ?? player.pos.y;
    car2LastRoadPos.copy(player.pos);
    mapLoopCount++;
    document.body.dataset.mapLoopCount = String(mapLoopCount);
    if (CAR2_MODE) document.body.dataset.car2LoopCount = String(mapLoopCount);
    return true;
  }

  function isCar2RoadAt(x, z) {
    if (!car2DrivableMeshes.length) return true;
    return getDrivableHeightAt(x, z, player.pos.y) !== null;
  }

  function keepCar2OnRoad() {
    if (!mapRoot || !mapSurfaceMeshes.length) return null;
    if (wrapMapAtRoadEnds()) {
      return getMapSurfaceAt(player.pos.x, player.pos.z, player.pos.y);
    }
    if (COURSE_KEY === 'sea' && seaSurfaceBridge) {
      const onBlockedSurface =
        raycastHeightAt(player.pos.x, player.pos.z, blockedSurfaceMeshes) !== null;
      if (!onBlockedSurface) {
        const bridgeSurface = getSeaForwardBridgeSurface(player.pos.y);
        if (bridgeSurface) return bridgeSurface;
      }
      seaSurfaceBridge = null;
    }
    if (AKAGI_COURSE && gunmaCourse?.route.length) akagiLoopStep();
    if (TOUGE_COURSE && gunmaCourse?.route.length) {
      // Past either end the road is a copy of the other end: warp by one seam.
      const seam = gunmaCourse.seam;
      const warp = player.pos.x > seam.endX ? -1 : player.pos.x < seam.startX ? 1 : 0;
      if (warp) {
        player.pos.x += seam.offset.x * warp;
        player.pos.z += seam.offset.z * warp;
        mapLoopCount++;
        document.body.dataset.mapLoopCount = String(mapLoopCount);
      }
      if (NEO_COURSE) neoCrossTransfer();
      // 嵐が丘は南北にも繰り返す草原。周期の端を越えたら反対側へ移す。
      const zWrap = gunmaCourse.zWrap;
      if (zWrap) {
        const half = zWrap.period / 2;
        if (player.pos.z > zWrap.center + half) player.pos.z -= zWrap.period;
        else if (player.pos.z < zWrap.center - half) player.pos.z += zWrap.period;
      }
    }
    if ((COURSE_KEY === 'gunma' || NEO_COURSE) && gunmaCourse?.route.length) {
      // The car body reaches the white guardrail before its centre leaves the road.
      // Slide along the rail while retaining longitudinal speed.
      const route = gunmaCourse.route;
      let closest = 0, best = Infinity;
      for (let i = 0; i < route.length; i++) {
        const distance2 = (player.pos.x - route[i].x) ** 2
          + (player.pos.z - route[i].z) ** 2;
        if (distance2 < best) { best = distance2; closest = i; }
      }
      const point = route[closest], normal = gunmaCourse.tangents[closest];
      const lateral = (player.pos.x - point.x) * normal.x
        + (player.pos.z - point.z) * normal.z;
      // 街並みは歩道・駐車場まで走れる。止めるのは走行面の端(道路中心から±60m)の手前。
      const limit = NEO_COURSE ? NEO_DRIVABLE_HALF - 2 : 3.87;
      if (Math.abs(lateral) > limit) {
        const side = Math.sign(lateral);
        const correction = lateral - side * limit;
        player.pos.x -= normal.x * correction;
        player.pos.z -= normal.z * correction;
        const outwardSpeed = (player.vel.x * normal.x + player.vel.z * normal.z) * side;
        if (outwardSpeed > 0) {
          const speed = Math.hypot(player.vel.x, player.vel.z);
          const tangentX = -normal.z, tangentZ = normal.x;
          const direction = Math.sign(player.vel.x * tangentX + player.vel.z * tangentZ) || 1;
          player.vel.x = tangentX * speed * direction;
          player.vel.z = tangentZ * speed * direction;
        }
        document.body.dataset.gunmaGuardrailContacts = String(
          Number(document.body.dataset.gunmaGuardrailContacts || 0) + 1
        );
      }
    }
    const townBlocker = (NEO_COURSE && neoCity) || (TOKYOEKI_COURSE && tokyoEkiCity?.isBlocked && tokyoEkiCity);
    if (townBlocker) {
      // 街並み・東京駅: 建物・塀・電柱・駐車中の車にぶつかったら、ぶつかる前の位置へ戻して止める。
      // 当たり判定はゆるめ: 車体の前・中・後ろの3点を、車体の半幅より小さい円で調べる。
      // 向きを変えただけで鼻先が障害物にかかった時(止まる前の位置でも当たる時)は、
      // 車の中心が入り込まない限り動けるようにして、引っ掛かって抜け出せなくなるのを防ぐ。
      const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
      const hitAt = (x, z) => [-1.4, 0, 1.4].some((d) => townBlocker.isBlocked(
        x + fx * d, z + fz * d, d === 0 ? 0.7 : 0.5));
      const last = neoLastFreePos;
      if (last && townBlocker.setBlockFrom) townBlocker.setBlockFrom(last.x, last.z);   // 湘南: 護岸の段差の基準
      const lastOverlaps = last && hitAt(last.x, last.z);
      const blocked = (x, z) => (lastOverlaps
        ? townBlocker.isBlocked(x, z, 0.3) : hitAt(x, z));
      if (last && blocked(player.pos.x, player.pos.z)) {
        // 壁に沿って滑らせる: x だけ、z だけ動かして通れる方を使う(道路も建物も x・z にそろっている)。
        if (!blocked(player.pos.x, last.z)) {
          player.pos.z = last.z;
          player.vel.z = 0;
        } else if (!blocked(last.x, player.pos.z)) {
          player.pos.x = last.x;
          player.vel.x = 0;
        } else {
          // 正面から当たった時は止める(R でバックすれば出られる)。
          player.pos.x = last.x;
          player.pos.z = last.z;
          player.vel.x *= -0.15;
          player.vel.z *= -0.15;
        }
        document.body.dataset.neoBuildingContacts = String(
          Number(document.body.dataset.neoBuildingContacts || 0) + 1);
        neoLastFreePos = { x: player.pos.x, z: player.pos.z };
      } else {
        neoLastFreePos = { x: player.pos.x, z: player.pos.z };
      }
    }
    const surface = getMapSurfaceAt(player.pos.x, player.pos.z, player.pos.y);
    if (surface) {
      seaSurfaceBridge = null;
      car2LastRoadPos.copy(player.pos);
      return surface;
    }
    if (MAP_CONFIG.blockOutsideDrivableSurface) {
      if (COURSE_KEY === 'sea') {
        const onBlockedSurface =
          raycastHeightAt(player.pos.x, player.pos.z, blockedSurfaceMeshes) !== null;
        const insideMapX = mapBounds
          && player.pos.x > mapBounds.min.x + 0.2
          && player.pos.x < mapBounds.max.x - 0.2;
        if (!onBlockedSurface && insideMapX) {
          const bridgeSurface = getSeaForwardBridgeSurface(player.pos.y);
          if (bridgeSurface) {
            // 高い草地斜面を少し先で検出した時点で車体を路面高へ持ち上げる。
            // 砂浜側の低い高さを保持したまま斜面へ刺さる現象を防止する。
            car2LastRoadPos.copy(player.pos);
            document.body.dataset.mapSeaForwardBridgeUses = String(
              Number(document.body.dataset.mapSeaForwardBridgeUses || 0) + 1
            );
            return bridgeSurface;
          }
          // 海岸線内の道路・草地・路肩の境界には、変換時に生じた細い無面区間が
          // ある。海H07とX端以外では直前位置へ戻さず、そのまま通過させる。
          // 高さは次の支持面を拾うまで維持するので段差へ車体が刺さらない。
          car2LastRoadPos.copy(player.pos);
          document.body.dataset.mapUnsupportedSeamPasses = String(
            Number(document.body.dataset.mapUnsupportedSeamPasses || 0) + 1
          );
          document.body.dataset.mapSeaGapPassPolicy = 'pass-except-h07-and-x-edge';
          return null;
        }
      }
      // 海面・地図外・X方向端では、空中へ進ませず直前の砂地/草地/道路へ戻す。
      // Z方向の外端はこの前にwrapMapAtRoadEnds()が処理するため、縦ループは維持される。
      player.pos.copy(car2LastRoadPos);
      player.vel.multiplyScalar(0.15);
      document.body.dataset.mapBlockedSurfaceStops = String(
        Number(document.body.dataset.mapBlockedSurfaceStops || 0) + 1
      );
      return getMapSurfaceAt(player.pos.x, player.pos.z, player.pos.y);
    }
    // 色による路外制限は行わない。面が無い場所では位置を戻さず、
    // 壁判定と地図端ループだけに任せる。
    return null;
  }

  let mapMotionSweepSteps = 1;
  let mapFallVelocity = 0;
  let mapMissingSurfaceTime = 0;
  function advancePlayerAcrossMap(moveX, moveZ) {
    const maxStep = MAP_CONFIG.roadMotionStep ?? 0;
    const distance = Math.hypot(moveX, moveZ);
    if (!mapRoot || maxStep <= 0 || distance <= maxStep) {
      player.pos.x += moveX;
      player.pos.z += moveZ;
      mapMotionSweepSteps = 1;
      return;
    }

    // 高速時も前フレーム位置から移動先までを小刻みに追う。各点で得た路面高を
    // 次点の基準高にするため、急坂の入口を一気に飛び越えて地中へ入らない。
    const steps = Math.min(16, Math.ceil(distance / maxStep));
    const stepX = moveX / steps;
    const stepZ = moveZ / steps;
    let referenceY = player.pos.y;
    for (let i = 0; i < steps; i++) {
      player.pos.x += stepX;
      player.pos.z += stepZ;
      const surface = getMapSurfaceAt(player.pos.x, player.pos.z, referenceY);
      if (!surface) continue;
      referenceY = surface.point.y
        + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.012;
      player.pos.y = referenceY;
    }
    mapMotionSweepSteps = steps;
  }

  // 街灯: 道路の両側・壁の向こう側に、車7台分(約34m)間隔で設置する。
  // ポール+アームとランプヘッドを InstancedMesh にまとめ、前後の周回コピー分も
  // 同じメッシュへ含める。夜間はヘッドのマテリアルを発光へ差し替え、
  // ランプ位置に光球スプライト(ハロ)を表示する。
  const STREET_LIGHT_SPACING = 4.8 * 7;    // 車7台分
  const STREET_LIGHT_WALL_SEARCH = 80;
  const STREET_LIGHT_WALL_CLEARANCE = 1.5;
  const streetWallCaster = new THREE.Raycaster();
  const streetWallOrigin = new THREE.Vector3();
  const streetWallDirection = new THREE.Vector3();
  const streetWallReverseDirection = new THREE.Vector3();
  let streetLampHeads = null;
  let streetLampHeadDayMat = null;
  let streetLampHeadNightMat = null;

  function findStreetLightOutsideWall(x, y, z, directionX, directionZ) {
    if (!wallMeshes.length) return null;
    streetWallDirection.set(directionX, 0, directionZ).normalize();
    streetWallOrigin.set(
      x,
      y + Math.max(0.35, playerClimbHeight + 0.02),
      z
    );
    streetWallCaster.set(streetWallOrigin, streetWallDirection);
    streetWallCaster.far = STREET_LIGHT_WALL_SEARCH;
    let verticalHits = streetWallCaster.intersectObjects(wallMeshes, true)
      .filter((hit) => {
        if (!hit.face) return false;
        wallNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        return Math.abs(wallNormal.y) <= 0.08;
      });
    let reverseDetected = false;
    let wallDistances = verticalHits.map((hit) => hit.distance);
    if (!wallDistances.length) {
      // SketchUp由来の片面壁が道路側からレイを受けない場合は、外側から逆向きに
      // 探し、道路中心から見た距離へ戻す。
      streetWallOrigin.set(
        x + streetWallDirection.x * STREET_LIGHT_WALL_SEARCH,
        y + Math.max(0.35, playerClimbHeight + 0.02),
        z + streetWallDirection.z * STREET_LIGHT_WALL_SEARCH
      );
      streetWallReverseDirection.copy(streetWallDirection).negate();
      streetWallCaster.set(streetWallOrigin, streetWallReverseDirection);
      streetWallCaster.far = STREET_LIGHT_WALL_SEARCH;
      verticalHits = streetWallCaster.intersectObjects(wallMeshes, true)
        .filter((hit) => {
          if (!hit.face) return false;
          wallNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
          return Math.abs(wallNormal.y) <= 0.08;
        });
      wallDistances = verticalHits
        .map((hit) => STREET_LIGHT_WALL_SEARCH - hit.distance)
        .filter((distance) => distance >= 0)
        .sort((left, right) => left - right);
      reverseDetected = wallDistances.length > 0;
    }
    if (!wallDistances.length) return null;
    const firstDistance = wallDistances[0];
    let outerDistance = firstDistance;
    // 厚みのある壁では入口面だけでなく出口面も越えてから街灯を置く。
    for (const distance of wallDistances) {
      if (distance > firstDistance + 4) break;
      outerDistance = Math.max(outerDistance, distance);
    }
    return {
      x: x + streetWallDirection.x * (outerDistance + STREET_LIGHT_WALL_CLEARANCE),
      z: z + streetWallDirection.z * (outerDistance + STREET_LIGHT_WALL_CLEARANCE),
      reverseDetected,
    };
  }

  function buildCar2StreetLights(loopSpan) {
    const route = CAR2_CPU_ROUTE;
    // 街灯位置は旧版と同じ「道路本体の外側」を基準にする。
    // 白線・薄灰色面まで含む共通走行判定を使うと、外側探索が遠くなり配置数が変わる。
    const isPrimaryRoadAt = (x, z) => {
      const height = getRoadHeightAt(x, z);
      return height !== null && Math.abs(height - player.pos.y) < 3;
    };
    const spots = [];                      // {x, z, yaw} 両側分
    let wallAnchoredCount = 0;
    let wallReverseAnchoredCount = 0;
    let fallbackCount = 0;
    let acc = 0;                           // 前回の街灯からの距離
    for (let i = 0; i + 1 < route.length; i++) {
      const [ax, az] = route[i], [bx, bz] = route[i + 1];
      const segX = bx - ax, segZ = bz - az;
      const segLen = Math.hypot(segX, segZ);
      if (segLen < 1e-6) continue;
      const tx = segX / segLen, tz = segZ / segLen;
      const nx = -tz, nz = tx;             // 左向きの法線
      let remaining = segLen, base = 0;
      while (acc + remaining >= STREET_LIGHT_SPACING) {
        const step = STREET_LIGHT_SPACING - acc;
        base += step; remaining -= step; acc = 0;
        const px = ax + tx * base, pz = az + tz * base;
        const roadY = getRoadHeightAt(px, pz) ?? player.pos.y;
        for (const side of [-1, 1]) {
          const outsideWall = findStreetLightOutsideWall(
            px, roadY, pz, nx * side, nz * side
          );
          let x = outsideWall?.x ?? 0;
          let z = outsideWall?.z ?? 0;
          let placed = Boolean(outsideWall);
          if (outsideWall) {
            wallAnchoredCount++;
            if (outsideWall.reverseDetected) wallReverseAnchoredCount++;
          } else {
            // M05壁が取れない地点へ推測配置すると道路内に立つ恐れがあるため省略する。
            continue;
          }
          if (!placed) continue;                  // 外へ出られない区間は立てない
          const dx = -nx * side, dz = -nz * side; // アームを道路側へ向ける
          spots.push({ x, z, yaw: Math.atan2(-dz, dx) });
        }
      }
      acc += remaining;
    }
    document.body.dataset.streetLightWallAnchoredCount = String(wallAnchoredCount);
    document.body.dataset.streetLightWallReverseAnchoredCount =
      String(wallReverseAnchoredCount);
    document.body.dataset.streetLightFallbackCount = String(fallbackCount);
    document.body.dataset.streetLightWallClearance = STREET_LIGHT_WALL_CLEARANCE.toFixed(2);
    document.body.dataset.streetLightInsideRoadCount = String(
      spots.filter((spot) => isPrimaryRoadAt(spot.x, spot.z)).length
    );
    if (!spots.length) return;

    // 高さは車の縦幅3台分(4.8m×3≈14.4m)。直立の棒の頂部が道路側へ折れて
    // 短い水平アームになり、その先端に地表を向いた平らなランプが付く。
    const POLE_H = 13.8;                   // 直立部分
    const ELBOW_LEN = 0.7, ELBOW_A = Math.PI / 4;
    const ARM_LEN = 0.9;
    const elbowX = Math.sin(ELBOW_A) * ELBOW_LEN;
    const elbowY = POLE_H + Math.cos(ELBOW_A) * ELBOW_LEN;   // アーム高さ ≈14.3m
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.12, POLE_H, 6).translate(0, POLE_H / 2, 0);
    const elbowGeo = new THREE.CylinderGeometry(0.06, 0.06, ELBOW_LEN, 5);
    elbowGeo.rotateZ(-ELBOW_A);
    elbowGeo.translate(elbowX / 2, POLE_H + Math.cos(ELBOW_A) * ELBOW_LEN / 2, 0);
    const armGeo = new THREE.CylinderGeometry(0.055, 0.055, ARM_LEN, 5);
    armGeo.rotateZ(Math.PI / 2);           // 水平アーム(+X=道路側)
    armGeo.translate(elbowX + ARM_LEN / 2, elbowY, 0);
    const poleMerged = mergeGeometries([poleGeo, elbowGeo, armGeo], false);
    // ランプはアーム先端に水平マウント。薄い平板で発光面が地表を向く。
    const tipX = elbowX + ARM_LEN;
    const headGeo = new THREE.BoxGeometry(0.85, 0.1, 0.4).translate(tipX - 0.2, elbowY - 0.1, 0);
    streetLampHeadDayMat = new THREE.MeshLambertMaterial({ color: 0xe8ecef });
    streetLampHeadNightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const zOffsets = [-loopSpan, 0, loopSpan];
    const total = spots.length * zOffsets.length;
    const poles = new THREE.InstancedMesh(
      poleMerged, new THREE.MeshLambertMaterial({ color: 0x3f444a }), total);
    streetLampHeads = new THREE.InstancedMesh(
      headGeo,
      streetLightsShouldBeVisible() ? streetLampHeadNightMat : streetLampHeadDayMat,
      total
    );
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    let index = 0;
    for (const zOff of zOffsets) {
      for (const s of spots) {
        rotation.setFromAxisAngle(up, s.yaw);
        matrix.compose(new THREE.Vector3(s.x, 0, s.z + zOff), rotation, one);
        poles.setMatrixAt(index, matrix);
        streetLampHeads.setMatrixAt(index, matrix);
        index++;
      }
    }
    poles.instanceMatrix.needsUpdate = true;
    streetLampHeads.instanceMatrix.needsUpdate = true;
    poles.frustumCulled = false;           // インスタンスが広域に散るため
    streetLampHeads.frustumCulled = false;
    scene.add(poles);
    scene.add(streetLampHeads);

    // 夜のハロ(光球)と地表の光だまりはメイン地図分だけ。
    // nightLampGroups 経由で夜だけ表示する。
    const halos = new THREE.Group();
    halos.visible = streetLightsShouldBeVisible();
    const streetPoolGeo = new THREE.PlaneGeometry(33, 33);   // 照射範囲3倍
    for (const s of spots) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: headGlowTex, color: 0xffffff, blending: THREE.AdditiveBlending,
        transparent: true, depthWrite: false, opacity: 0.95,
      }));
      halo.position.set(
        s.x + Math.cos(s.yaw) * 1.2,
        14.2,
        s.z - Math.sin(s.yaw) * 1.2
      );
      halo.scale.setScalar(3.0);           // 光量4倍(面積4倍+不透明度アップ)
      halos.add(halo);

      // 街灯の真下(やや道路側)の地表に、薄い光だまりを落とす
      const pool = new THREE.Mesh(
        streetPoolGeo,
        new THREE.MeshBasicMaterial({
          map: headGlowTex, color: 0xfff2c8, blending: THREE.AdditiveBlending,
          transparent: true, opacity: 0.2, depthWrite: false,
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(
        s.x + Math.cos(s.yaw) * 4.0,
        0.13,
        s.z - Math.sin(s.yaw) * 4.0
      );
      pool.renderOrder = 2;
      halos.add(pool);
    }
    scene.add(halos);
    nightLampGroups.push(halos);
    document.body.dataset.streetLightCount = String(spots.length);
  }

  // インディアナポリス: 道路外周の「直線2本＋上下半円」を追跡し、外周壁より
  // さらに外側へだけ街灯を配置する。内周・道路内・建物周辺には置かない。
  function buildIndyOuterWallStreetLights() {
    if (!mapRoadBounds || mapRoadBounds.isEmpty()) return;
    const centerX = (mapRoadBounds.min.x + mapRoadBounds.max.x) * 0.5;
    const centerZ = (mapRoadBounds.min.z + mapRoadBounds.max.z) * 0.5;
    const wallRadius = (mapRoadBounds.max.x - mapRoadBounds.min.x) * 0.5;
    const halfSpanZ = (mapRoadBounds.max.z - mapRoadBounds.min.z) * 0.5;
    const straightHalf = Math.max(0, halfSpanZ - wallRadius);
    const topCenterZ = centerZ + straightHalf;
    const bottomCenterZ = centerZ - straightHalf;
    const dense = [];
    const arcSteps = Math.max(24, Math.ceil(Math.PI * wallRadius / 4));
    const straightSteps = Math.max(2, Math.ceil(straightHalf * 2 / 4));
    for (let i = 0; i <= arcSteps; i++) {
      const angle = i / arcSteps * Math.PI;
      dense.push({
        x: centerX + Math.cos(angle) * wallRadius,
        z: topCenterZ + Math.sin(angle) * wallRadius,
      });
    }
    for (let i = 1; i <= straightSteps; i++) {
      dense.push({
        x: centerX - wallRadius,
        z: topCenterZ + (bottomCenterZ - topCenterZ) * i / straightSteps,
      });
    }
    for (let i = 1; i <= arcSteps; i++) {
      const angle = Math.PI + i / arcSteps * Math.PI;
      dense.push({
        x: centerX + Math.cos(angle) * wallRadius,
        z: bottomCenterZ + Math.sin(angle) * wallRadius,
      });
    }
    for (let i = 1; i <= straightSteps; i++) {
      dense.push({
        x: centerX + wallRadius,
        z: bottomCenterZ + (topCenterZ - bottomCenterZ) * i / straightSteps,
      });
    }

    const spots = [];
    let accumulated = 0;
    for (let i = 0; i < dense.length; i++) {
      const a = dense[i];
      const b = dense[(i + 1) % dense.length];
      const segX = b.x - a.x;
      const segZ = b.z - a.z;
      const length = Math.hypot(segX, segZ);
      if (length < 1e-6) continue;
      const tx = segX / length;
      const tz = segZ / length;
      let base = 0;
      let remaining = length;
      while (accumulated + remaining >= STREET_LIGHT_SPACING) {
        const step = STREET_LIGHT_SPACING - accumulated;
        base += step;
        remaining -= step;
        accumulated = 0;
        const wallX = a.x + tx * base;
        const wallZ = a.z + tz * base;
        let outwardX = -tz;
        let outwardZ = tx;
        if (outwardX * (wallX - centerX) + outwardZ * (wallZ - centerZ) < 0) {
          outwardX = -outwardX;
          outwardZ = -outwardZ;
        }
        const x = wallX + outwardX * STREET_LIGHT_WALL_CLEARANCE;
        const z = wallZ + outwardZ * STREET_LIGHT_WALL_CLEARANCE;
        // アーム(+Xローカル)を外側から道路中心へ向ける。
        const inwardX = -outwardX;
        const inwardZ = -outwardZ;
        spots.push({ x, z, yaw: Math.atan2(-inwardZ, inwardX) });
      }
      accumulated += remaining;
    }
    if (!spots.length) return;

    const POLE_H = 13.8;
    const ELBOW_LEN = 0.7;
    const ELBOW_A = Math.PI / 4;
    const ARM_LEN = 0.9;
    const elbowX = Math.sin(ELBOW_A) * ELBOW_LEN;
    const elbowY = POLE_H + Math.cos(ELBOW_A) * ELBOW_LEN;
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.12, POLE_H, 6)
      .translate(0, POLE_H / 2, 0);
    const elbowGeo = new THREE.CylinderGeometry(0.06, 0.06, ELBOW_LEN, 5);
    elbowGeo.rotateZ(-ELBOW_A);
    elbowGeo.translate(
      elbowX / 2,
      POLE_H + Math.cos(ELBOW_A) * ELBOW_LEN / 2,
      0
    );
    const armGeo = new THREE.CylinderGeometry(0.055, 0.055, ARM_LEN, 5);
    armGeo.rotateZ(Math.PI / 2);
    armGeo.translate(elbowX + ARM_LEN / 2, elbowY, 0);
    const poleMerged = mergeGeometries([poleGeo, elbowGeo, armGeo], false);
    const tipX = elbowX + ARM_LEN;
    const headGeo = new THREE.BoxGeometry(0.85, 0.1, 0.4)
      .translate(tipX - 0.2, elbowY - 0.1, 0);
    streetLampHeadDayMat = new THREE.MeshLambertMaterial({ color: 0xe8ecef });
    streetLampHeadNightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const poles = new THREE.InstancedMesh(
      poleMerged,
      new THREE.MeshLambertMaterial({ color: 0x3f444a }),
      spots.length
    );
    streetLampHeads = new THREE.InstancedMesh(
      headGeo,
      streetLightsShouldBeVisible() ? streetLampHeadNightMat : streetLampHeadDayMat,
      spots.length
    );
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    spots.forEach((spot, index) => {
      rotation.setFromAxisAngle(up, spot.yaw);
      matrix.compose(new THREE.Vector3(spot.x, 0, spot.z), rotation, one);
      poles.setMatrixAt(index, matrix);
      streetLampHeads.setMatrixAt(index, matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    streetLampHeads.instanceMatrix.needsUpdate = true;
    scene.add(poles);
    scene.add(streetLampHeads);

    const halos = new THREE.Group();
    halos.visible = streetLightsShouldBeVisible();
    const streetPoolGeo = new THREE.PlaneGeometry(33, 33);
    for (const spot of spots) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: headGlowTex,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      }));
      halo.position.set(
        spot.x + Math.cos(spot.yaw) * 1.2,
        14.2,
        spot.z - Math.sin(spot.yaw) * 1.2
      );
      halo.scale.setScalar(3);
      halos.add(halo);
      const pool = new THREE.Mesh(
        streetPoolGeo,
        new THREE.MeshBasicMaterial({
          map: headGlowTex,
          color: 0xfff2c8,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(
        spot.x + Math.cos(spot.yaw) * 4,
        0.13,
        spot.z - Math.sin(spot.yaw) * 4
      );
      pool.renderOrder = 2;
      halos.add(pool);
    }
    scene.add(halos);
    nightLampGroups.push(halos);
    document.body.dataset.streetLightCount = String(spots.length);
    document.body.dataset.indyOuterStreetLightCount = String(spots.length);
    document.body.dataset.indyOuterStreetLightClearance =
      STREET_LIGHT_WALL_CLEARANCE.toFixed(2);
    document.body.dataset.indyStreetLightInsideRoadCount = String(
      spots.filter((spot) => getRoadHeightAt(spot.x, spot.z) !== null).length
    );
    document.body.dataset.indyStreetLightBounds = [
      Math.min(...spots.map((spot) => spot.x)).toFixed(3),
      Math.max(...spots.map((spot) => spot.x)).toFixed(3),
      Math.min(...spots.map((spot) => spot.z)).toFixed(3),
      Math.max(...spots.map((spot) => spot.z)).toFixed(3),
    ].join(',');
  }

  // インディアナポリスの外周バンクから、右回り専用の走行中心線を生成する。
  // 外周形状（直線2本＋上下半円）から道路内側へ横断レイを送り、最初に
  // 見つかる道路帯の中央を採用するので、バンク角や道路幅が変わっても追従する。
  function buildIndyBankedRoute() {
    if (!mapRoadBounds || mapRoadBounds.isEmpty() || !roadMeshes.length) return [];
    const centerX = (mapRoadBounds.min.x + mapRoadBounds.max.x) * 0.5;
    const centerZ = (mapRoadBounds.min.z + mapRoadBounds.max.z) * 0.5;
    const outerRadius = (mapRoadBounds.max.x - mapRoadBounds.min.x) * 0.5;
    const halfSpanZ = (mapRoadBounds.max.z - mapRoadBounds.min.z) * 0.5;
    const straightHalf = Math.max(0, halfSpanZ - outerRadius);
    const topCenterZ = centerZ + straightHalf;
    const bottomCenterZ = centerZ - straightHalf;
    const outer = [];
    const routeStep = 6;
    const arcSteps = Math.max(28, Math.ceil(Math.PI * outerRadius / routeStep));
    const straightSteps = Math.max(2, Math.ceil(straightHalf * 2 / routeStep));

    // 上半円右端→左端、左直線を-Z、下半円左端→右端、右直線を+Z。
    // インディの開始方向（左側を-Zへ進む）と同じ右回りになる並び。
    for (let i = 0; i <= arcSteps; i++) {
      const angle = i / arcSteps * Math.PI;
      outer.push({
        x: centerX + Math.cos(angle) * outerRadius,
        z: topCenterZ + Math.sin(angle) * outerRadius,
      });
    }
    for (let i = 1; i <= straightSteps; i++) {
      outer.push({
        x: centerX - outerRadius,
        z: topCenterZ + (bottomCenterZ - topCenterZ) * i / straightSteps,
      });
    }
    for (let i = 1; i <= arcSteps; i++) {
      const angle = Math.PI + i / arcSteps * Math.PI;
      outer.push({
        x: centerX + Math.cos(angle) * outerRadius,
        z: bottomCenterZ + Math.sin(angle) * outerRadius,
      });
    }
    for (let i = 1; i < straightSteps; i++) {
      outer.push({
        x: centerX + outerRadius,
        z: bottomCenterZ + (topCenterZ - bottomCenterZ) * i / straightSteps,
      });
    }

    const route = [];
    const roadWidths = [];
    const scanLimit = Math.min(80, outerRadius * 0.95);
    const scanStep = 1.5;
    for (let i = 0; i < outer.length; i++) {
      const point = outer[i];
      const before = outer[(i - 1 + outer.length) % outer.length];
      const after = outer[(i + 1) % outer.length];
      const length = Math.hypot(after.x - before.x, after.z - before.z) || 1;
      const tx = (after.x - before.x) / length;
      const tz = (after.z - before.z) / length;
      let inwardX = -tz;
      let inwardZ = tx;
      if (inwardX * (centerX - point.x) + inwardZ * (centerZ - point.z) < 0) {
        inwardX = -inwardX;
        inwardZ = -inwardZ;
      }

      let runStart = null;
      let runEnd = null;
      let chosen = null;
      for (let offset = -3; offset <= scanLimit; offset += scanStep) {
        const x = point.x + inwardX * offset;
        const z = point.z + inwardZ * offset;
        const y = getRoadHeightAt(x, z);
        if (y !== null) {
          if (runStart === null) runStart = offset;
          runEnd = offset;
        } else if (runStart !== null) {
          if (runEnd - runStart >= 4.5) {
            chosen = { start: runStart, end: runEnd };
            break;
          }
          runStart = null;
          runEnd = null;
        }
      }
      if (!chosen && runStart !== null && runEnd - runStart >= 4.5) {
        chosen = { start: runStart, end: runEnd };
      }
      // CPUは道路中央ではなく外側寄り34%のバンクラインを基本走行する。
      // start側が外周、end側が内周なので比率を小さくするとバンク上へ寄る。
      const centerOffset = chosen
        ? chosen.start + (chosen.end - chosen.start) * 0.34
        : outerRadius * 0.28;
      const x = point.x + inwardX * centerOffset;
      const z = point.z + inwardZ * centerOffset;
      const y = getRoadHeightAt(x, z);
      if (y === null) continue;
      route.push({ x, y, z });
      if (chosen) roadWidths.push(chosen.end - chosen.start + scanStep);
    }
    if (route.length < 12) return [];

    // 最寄り地点で自車の開始方向と照合し、必ず同方向（右回り）へ揃える。
    let nearest = 0;
    let nearestD2 = Infinity;
    for (let i = 0; i < route.length; i++) {
      const d2 = (route[i].x - player.pos.x) ** 2 + (route[i].z - player.pos.z) ** 2;
      if (d2 < nearestD2) {
        nearestD2 = d2;
        nearest = i;
      }
    }
    const routeNext = route[(nearest + 1) % route.length];
    const routePrev = route[(nearest - 1 + route.length) % route.length];
    const tangentX = routeNext.x - routePrev.x;
    const tangentZ = routeNext.z - routePrev.z;
    const headingDot =
      tangentX * Math.sin(player.heading) + tangentZ * Math.cos(player.heading);
    if (headingDot < 0) route.reverse();

    document.body.dataset.indyCpuRoutePoints = String(route.length);
    document.body.dataset.indyCpuDirection = 'right-clockwise';
    document.body.dataset.indyCpuBankLineRatio = '0.34';
    document.body.dataset.indyCpuRouteHeadingAligned = String(headingDot >= 0);
    if (roadWidths.length) {
      document.body.dataset.indyCpuRoadWidthRange = [
        Math.min(...roadWidths).toFixed(1),
        (roadWidths.reduce((sum, width) => sum + width, 0) / roadWidths.length).toFixed(1),
        Math.max(...roadWidths).toFixed(1),
      ].join(',');
    }
    return route;
  }

  // インディのレーン。バンク幅は33〜45m(平均39m)と広く、基準線は外側34%＝
  // ユーザー車が走る「中央より外」の位置。CPUはそこから内側へ寄せてバンク中央を基本にする。
  //   通常＝中央 / 前が詰まる＝外側 / 後ろから速い車＝もっと外側 / 外が混む＝内側
  // インディは出現タイマーを使わず、常に10台がコース上を周回する。
  const INDY_CPU_COUNT = 10;
  const INDY_CPU_CENTER_OFFSET = -6.3;   // 基準線(34%)からバンク中央(50%)まで
  const INDY_LANE_SPACING = 2.2;
  const INDY_CROWD_LOOK_M = 55;              // 隣のラインの混み具合を見る距離
  // レーンを決めたら最低この秒数は保つ（毎フレーム決め直すとフラつく）。
  const CPU_LANE_HOLD_S = 1.5;
  // 車線変更の速さ。大きいほど素早く寄る（3だと横へワープしたように見えた）。
  const CPU_LANE_CHANGE_RATE = 1.2;
  // バンクのコーナーをドリフトで回る確率。1=全車が必ずドリフト（ユーザー指定。
  // ドリフトしないのは直線のみ）。グリップ走行の分岐は将来の調整用に残してある。
  const INDY_DRIFT_CHANCE = 1;
  // コーナー上限速度（ユーザー車と同じ旋回性能の絶対値）。グリップなら200km/h超の
  // まま曲がれるが、ドリフトは150km/h近辺まで減速する。ランク差は最高速(直線)にだけ
  // 現れ、コーナーはどの車も同じ物理に従う。上限より遅い車はコーナーで減速しない。
  const INDY_CORNER_GRIP_KMH = 205;
  // ドリフト時のコーナー速度。152km/hから一律15%削減（ユーザー指定）。
  const INDY_CORNER_DRIFT_KMH = 129;
  // インディのSは最高速を10%・Aは5%落とす（ユーザー指定。直線でも速すぎたため。
  // Aを10%落とすとBより遅くなり順位が逆転するため5%）。
  const INDY_RANK_SPEED_ADJUST = { S: 0.9, A: 0.95 };
  // ユーザー車と同じ加速度カーブ（最高段ギア基準）。CPUの加速はこれを上限とし、
  // ユーザー車を超える加速は絶対にさせない。トルクは速度が伸びるほど細る。
  function playerLikeMaxAccel(speed) {
    const gear = GEARS[GEARS.length - 1];
    const factor = clamp(1 - Math.max(speed / gear.vmax, 0), 0, 1);
    return gear.acc * PLAYER_ACCEL_MULTIPLIER * factor;
  }
  // ドリフトの横滑りが速度を削る強さ（m/s^2 / rad）。横滑り角0.45radで約13.5m/s^2。
  // 205km/h→152km/hをコーナー前半の約1秒で削り切る＝ユーザー車のドリフト減速感。
  const CPU_DRIFT_SCRUB_DECEL = 30;
  // 走行ラインから膨らみすぎた車を引き戻すときの減速(m/s^2)。ユーザー車の
  // ブレーキ(11m/s^2)と同じ。以前は最高速の85%へ即座に落としていたため、
  // Sだと162→138km/hの24km/hが1フレームで消えて急失速に見えた。
  const CPU_LINE_PULLBACK_DECEL = 11;
  // レースらしく見せるため「抜く側が空いているラインへ動く」形にする。
  // 譲る動きは入れない（抜かれる側は自分のラインを守る）。
  function indyLaneShiftFor(blocked, outerBusy, innerBusy) {
    if (!blocked) return 0;                        // 通常はバンク中央
    if (!outerBusy) return INDY_LANE_SPACING;      // 外が空いていれば外から抜く
    if (!innerBusy) return -INDY_LANE_SPACING;     // 外が塞がっていれば内から
    return 2 * INDY_LANE_SPACING;                  // どちらも詰まればさらに外へ
  }
  function buildIndyCpuLane(route, offsetMeters = 4.5) {
    if (route.length < 3) return route;
    return route.map((point, index) => {
      const before = route[(index - 1 + route.length) % route.length];
      const after = route[(index + 1) % route.length];
      const dx = after.x - before.x;
      const dz = after.z - before.z;
      const length = Math.hypot(dx, dz) || 1;
      // 右回りルートの進行方向右側＝バンク外側へ分離する。
      const x = point.x + (dz / length) * offsetMeters;
      const z = point.z - (dx / length) * offsetMeters;
      const y = getRoadHeightAt(x, z);
      return {
        x,
        y: y ?? point.y,
        z,
      };
    });
  }

  function findIndyBankCrossSection() {
    if (COURSE_KEY !== 'indy' || !mapRoadBounds || mapRoadBounds.isEmpty()) return null;
    const centerX = (mapRoadBounds.min.x + mapRoadBounds.max.x) * 0.5;
    const centerZ = (mapRoadBounds.min.z + mapRoadBounds.max.z) * 0.5;
    const halfZ = (mapRoadBounds.max.z - mapRoadBounds.min.z) * 0.5;
    const halfX = (mapRoadBounds.max.x - mapRoadBounds.min.x) * 0.5;
    let best = null;
    for (const zOffset of [0, -halfZ * 0.2, halfZ * 0.2]) {
      const z = centerZ + zOffset;
      for (const side of [-1, 1]) {
        const samples = [];
        for (let distance = 0; distance <= halfX; distance += 0.5) {
          const x = centerX + side * distance;
          const y = getRoadHeightAt(x, z);
          if (y === null) {
            if (samples.length >= 10) break;
            samples.length = 0;
            continue;
          }
          samples.push({ x, y, z });
        }
        if (samples.length < 10) continue;
        let lowIndex = 0;
        let highIndex = 0;
        for (let i = 1; i < samples.length; i++) {
          if (samples[i].y < samples[lowIndex].y) lowIndex = i;
          if (samples[i].y > samples[highIndex].y) highIndex = i;
        }
        if (highIndex <= lowIndex + 6) continue;
        const targetIndex = Math.max(
          lowIndex + 4,
          Math.round(lowIndex + (highIndex - lowIndex) * 0.85)
        );
        const start = samples[lowIndex];
        const target = samples[Math.min(targetIndex, samples.length - 1)];
        const rise = target.y - start.y;
        if (rise < 0.5 || Math.abs(target.x - start.x) < 3) continue;
        if (!best || rise > best.rise) best = { start, target, rise };
      }
    }
    return best;
  }

  // 縦ループの地図は前後に1周ぶんのコピーを置いて継ぎ目をつないでいる。
  // ループ地点をまたいだCPU車は、ユーザー車から見て一番近いコピーの位置へ描く。
  // ずらす量は必ずコピー間隔の整数倍にすること。半端にずらすとコピーの道路から
  // 横へ外れ、壁を突き抜けたり空中を走ったりする。
  // 継ぎ目では車の描画位置が数十m跳ねるが、これは地図側の都合で、走行ラインの
  // 端から端(約3277m)とコピーの間隔(約3320m)が一致していないため。
  // 跳ねを消そうと整数倍でないずらし方をすると、上の「道路から外れる」を招く。
  function updateLoopDrawZ(ai) {
    if (!(car2VisualLoopSpanZ > 0)) {
      ai.drawRelZ = ai.pos.z - player.pos.z;
      return ai.pos.z;
    }
    const copies = Math.round((player.pos.z - ai.pos.z) / car2VisualLoopSpanZ);
    const z = ai.pos.z + copies * car2VisualLoopSpanZ;
    ai.drawRelZ = z - player.pos.z;
    return z;
  }

  function nearestRouteIndexTo(wps, x, z) {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < wps.length; i++) {
      const d2 = (wps[i].x - x) ** 2 + (wps[i].z - z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  // 走行ライン一周の距離。ループ端の座標ジャンプは
  // routeIndexAheadByDistance と同じ基準で距離に数えない。
  function routeTotalLength(wps) {
    let total = 0;
    for (let i = 0; i + 1 < wps.length; i++) {
      const gap = Math.hypot(wps[i + 1].x - wps[i].x, wps[i + 1].z - wps[i].z);
      if (gap > 0.001 && gap < 80) total += gap;
    }
    return total;
  }

  // 各ウェイポイントまでの累積距離。ユーザー車とCPUの道なり距離を求めるのに使う。
  function buildRouteDistanceTable(wps) {
    const table = new Float64Array(wps.length);
    for (let i = 1; i < wps.length; i++) {
      const gap = Math.hypot(wps[i].x - wps[i - 1].x, wps[i].z - wps[i - 1].z);
      table[i] = table[i - 1] + (gap > 0.001 && gap < 80 ? gap : 0);
    }
    return table;
  }

  // anchor から道なりに distance 進んだ点。負の値は後方（一周ぶん回り込む）。
  function routeIndexAlongFrom(wps, anchorIndex, distance) {
    const total = car2RouteLengthMeters || routeTotalLength(wps);
    const forward = distance >= 0 ? distance : Math.max(0, total + distance);
    return routeIndexAheadByDistance(wps, anchorIndex, forward);
  }

  // ユーザー車から見たCPUの道なり位置。前方が正で、±半周に収める。
  function car2AlongFromPlayer(aiIndex, playerIndex) {
    const total = car2RouteLengthMeters;
    let along = car2RouteDistances[aiIndex] - car2RouteDistances[playerIndex];
    if (along > total / 2) along -= total;
    if (along < -total / 2) along += total;
    return along;
  }

  function routeIndexAheadByDistance(wps, anchorIndex, distance) {
    if (wps.length < 2) return 0;
    let index = clamp(anchorIndex, 0, wps.length - 1);
    let travelled = 0;
    // ループ端の座標ジャンプは距離に数えず、次周の先頭へ継続する。
    for (let step = 0; step < wps.length * 2; step++) {
      const next = (index + 1) % wps.length;
      const gap = Math.hypot(
        wps[next].x - wps[index].x,
        wps[next].z - wps[index].z
      );
      if (gap > 0.001 && gap < 80) travelled += gap;
      index = next;
      if (travelled >= distance) break;
    }
    // car2Loopの終端処理は最終点を通過後に行うため、初期配置点として
    // 最終点そのものは使わず先頭へ戻す。
    return index >= wps.length - 1 ? 0 : index;
  }

  function closedRouteLength(wps) {
    if (wps.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < wps.length; i++) {
      const next = (i + 1) % wps.length;
      const gap = Math.hypot(
        wps[next].x - wps[i].x,
        wps[next].z - wps[i].z
      );
      // ルート生成上の欠損を結ぶ長い座標ジャンプは周回距離へ含めない。
      if (gap > 0.001 && gap < 80) total += gap;
    }
    return total;
  }

  function spawnIndyCpuCars(route, vehicles) {
    if (route.length < 12 || !vehicles.length) return;
    const carVehicles = vehicles.filter((vehicle) => !isKabuVoxUrl(vehicle.url));
    const pool = carVehicles.length ? carVehicles : vehicles;
    // コース全体が見渡せるので、最初から一周へ均等に散らして置く。
    // 車種は cpu_car_list.txt の上から順に10台。
    const count = Math.min(INDY_CPU_COUNT, pool.length);
    const lapDistance = closedRouteLength(route);
    const speeds = [];
    const anchor = nearestRouteIndexTo(route, player.pos.x, player.pos.z);
    for (let index = 0; index < count; index++) {
      const start = routeIndexAheadByDistance(
        route,
        anchor,
        lapDistance * ((index + 1) / (count + 1))
      );
      const next = (start + 1) % route.length;
      const a = route[start];
      const b = route[next];
      const vehicle = pool[index];
      // 速度はランク基準（インディのユーザー車は250km/h）。同ランクは
      // リストの上の行ほど少し速くして、並んだまま抜けなくなるのを防ぐ。
      const listBonus = 1 + (count - 1 - index) * CAR2_CPU_LIST_SPEED_STEP;
      const rankAdjust = INDY_RANK_SPEED_ADJUST[cpuRankFor(vehicle.url)] ?? 1;
      const speedKmh = Math.round(
        cpuTopSpeedKmhFor(vehicle.url) * listBonus * rankAdjust
      );
      speeds.push(speedKmh);
      const group = makeCarGroup(vehicle.mesh.clone(), false, false);
      const base = speedKmh / 3.6;
      aiCars.push({
        group: group.group,
        tilt: group.tilt,
        pos: new THREE.Vector3(a.x, a.y, a.z),
        heading: Math.atan2(b.x - a.x, b.z - a.z),
        v: base,
        base,
        wps: route,
        idx: next,
        radius: carRadiusFor(false, group.group),
        kabu: false,
        cornerSlowdown: 0.25,
        turnRate: 3.2,
        car2Loop: true,
        roadCheckIn: 0,
        speedKmh,
        indyBanked: true,
        // インディはコース全体が見渡せるので、CPUをユーザー車の前方へ
        // 跳ばすと移動が見えてしまう。素直に周回させる。
        maxRouteOffset: 2.2,
        // バンク中央を基本に、空いているラインへ出て抜く。
        indyLane: true,
        // 周回コース。ルート終端で座標を書き換えず、目標だけ先頭へ戻す。
        closedLoop: true,
        // バンク上では道路判定の瞬間的なレイ抜けによる復帰・減速を禁止する。
        skipRoadRecovery: true,
      });
    }
    // インディは出現・退場を使わず、常に全車がコース上を周回する。
    document.body.dataset.indyCpuCount = String(speeds.length);
    document.body.dataset.indyCpuSpeedsKmh = speeds.join(',');
    document.body.dataset.indyCpuRanks = pool.slice(0, count)
      .map((vehicle) => cpuRankFor(vehicle.url)).join(',');
    document.body.dataset.indyCpuLapDistanceMeters = lapDistance.toFixed(1);
    document.body.dataset.indyCpuSpacingMeters = (lapDistance / (count + 1)).toFixed(1);
    document.body.dataset.indyCpuCollisionMode = 'fantasy-road-lock-no-stall';
  }

  // 走行ライン上で今まさに通過中／これから入るカーブの曲がり角の合計を返す。
  // 合計60度未満なら0（ドリフトしない）。符号は曲がる向き。
  // 1点ごとの角度では、なだらかに曲がる大きなカーブを見逃すため合計で見る。
  // トラックはドリフトしない（noDrift）。
  const CAR2_CPU_DRIFT_TURN = Math.PI / 3;  // 60度
  const CAR2_CPU_DRIFT_LOOKAHEAD = 4;       // 何点先まで見てドリフトを構えるか
  function car2SharpTurnAhead(ai) {
    if (!ai.wps || !ai.wps.length || ai.noDrift) return 0;
    let total = 0;
    const from = Math.max(0, ai.idx - 1);
    const to = Math.min(ai.wps.length - 1, ai.idx + CAR2_CPU_DRIFT_LOOKAHEAD);
    for (let s = from; s <= to; s++) {
      const turn = ai.wps[s]?.turn;
      if (Number.isFinite(turn)) total += turn;
    }
    return Math.abs(total) >= CAR2_CPU_DRIFT_TURN ? Math.sign(total) * Math.min(1, Math.abs(total) / 2) : 0;
  }

  // 首都高のコーナー上限速度（ユーザー車と同じ旋回性能・絶対値）。
  // 先の数点の曲がり角を合計してカーブの種類を判定する。
  //   U字(合計約137度以上)    : ドリフトで90km/h以下
  //   垂直(合計約69度以上)    : グリップ150km/h・ドリフト115km/h以下
  //   単発の45度など(約29度以上): グリップ170・ドリフト130
  // 上限より遅い車（B・C等）はそのカーブでは減速しない。
  function car2CornerCapKmh(ai) {
    // 近い窓(+4)で垂直/単発を、広い窓(+7)でU字（90度2連の複合区間）を判定する。
    // 実経路ではU字は窓+7でだけ検出できる（idx33-35, 209-223などの合計180度区間）。
    let nearTotal = 0;
    let farTotal = 0;
    const from = Math.max(0, ai.idx - 1);
    const nearTo = Math.min(ai.wps.length - 1, ai.idx + 4);
    const farTo = Math.min(ai.wps.length - 1, ai.idx + 7);
    for (let s = from; s <= farTo; s++) {
      const turn = ai.wps[s]?.turn;
      if (!Number.isFinite(turn)) continue;
      farTotal += Math.abs(turn);
      if (s <= nearTo) nearTotal += Math.abs(turn);
    }
    if (nearTotal < 0.5 && farTotal < 2.4) return null;
    const drifting = car2SharpTurnAhead(ai) !== 0;
    // ドリフト中の上限はユーザー車がドリフトで抜ける速さより少し低め。
    // 直線の速い車(S・A)はカーブでさらに遅くし、ユーザー車がカーブで抜けるようにする。
    const rankScale = CAR2_CPU_CORNER_RANK_SCALE[ai.rank] ?? 1;
    if (farTotal >= 2.4) return (drifting ? 90 : 110) * rankScale;
    if (nearTotal >= 1.2) return (drifting ? 115 : 150) * rankScale;
    return (drifting ? 130 : 170) * rankScale;
  }

  // 首都高速のCPU専用ライン。
  // 直線ではユーザー車の自動運転ライン（＝中心線そのもの）から横へ寄せて追突を防ぎ、
  // カーブでは寄せ量を0に戻して中心線をなぞる。
  // 寄せたままカーブへ入ると、曲がりの内外どちらかで壁側へはみ出すため。
  const CAR2_CPU_STRAIGHT_TURN = 0.06;  // これ以下の曲がり角は直線扱い（約3.4度）
  const CAR2_CPU_CURVE_TURN = 0.20;     // これ以上はカーブ扱い（約11.5度）。間は線形に補間
  const CAR2_CPU_CURVE_MARGIN = 2;      // カーブの何点手前から中心線へ戻し始めるか
  function buildCar2CpuRoute() {
    const centerRoute = CAR2_CPU_ROUTE.map(([x, z]) => ({ x, z }));
    const last = centerRoute.length - 1;
    if (last < 2) return centerRoute;

    // 各点の曲がり角（ラジアン）。ドリフト判定にもそのまま使う。
    const turns = centerRoute.map((point, i) => {
      // 南北の端点は前後の片方が取れない。ループの継ぎ目はどちらも直線なので0にする。
      if (i === 0 || i === last) return 0;
      const before = centerRoute[i - 1];
      const after = centerRoute[i + 1];
      const inAngle = Math.atan2(point.x - before.x, point.z - before.z);
      const outAngle = Math.atan2(after.x - point.x, after.z - point.z);
      let turn = outAngle - inAngle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      return turn;
    });

    // 直線らしさ（1=直線・寄せる / 0=カーブ・中心線）。
    const straightness = turns.map((turn) => {
      const amount = Math.abs(turn);
      if (amount <= CAR2_CPU_STRAIGHT_TURN) return 1;
      if (amount >= CAR2_CPU_CURVE_TURN) return 0;
      return 1 - (amount - CAR2_CPU_STRAIGHT_TURN)
        / (CAR2_CPU_CURVE_TURN - CAR2_CPU_STRAIGHT_TURN);
    });
    // カーブの手前と直後も中心線へ戻す（寄せたまま進入・脱出しない）。
    const gated = straightness.map((_, i) => {
      let value = 1;
      for (let s = Math.max(0, i - CAR2_CPU_CURVE_MARGIN);
        s <= Math.min(last, i + CAR2_CPU_CURVE_MARGIN); s++) {
        value = Math.min(value, straightness[s]);
      }
      return value;
    });
    // 横移動が階段状にならないよう平滑化する。
    const weights = gated.map((_, i) => {
      let sum = 0, count = 0;
      for (let s = Math.max(0, i - CAR2_CPU_CURVE_MARGIN);
        s <= Math.min(last, i + CAR2_CPU_CURVE_MARGIN); s++) {
        sum += gated[s];
        count++;
      }
      return sum / count;
    });

    // CPUの基準は中心線そのもの。直線でどのレーンへ寄るかはランクごとに
    // laneShift で与える（car2LaneShiftFor）。straightness が1なら直線、0ならカーブ。
    return centerRoute.map((point, i) => ({
      x: point.x,
      z: point.z,
      turn: turns[i],
      straightness: weights[i],
    }));
  }

  // ランクごとの直線レーン。中心線を0として、左が負・右が正。道路幅は車5台分なので
  // 1.8m刻みの5本（-3.6 / -1.8 / 0 / +1.8 / +3.6）に割り当てる。
  //   C = 最も左 / B = 中央 / ユーザー車 = 中央 / A = 中央 / S = 最も右
  // 前が詰まったら B は中央の左、A は中央の右へ出て抜く。
  // C・S は中央へ出て抜くが、ユーザー車が近いときは中央を空けて1本内側に留める。
  // カーブでは全員が中心線へ戻る（レーンは直線だけ）。
  function car2LaneShiftFor(ai, blocked, playerNearby) {
    const straightness = ai.wps[ai.idx]?.straightness ?? 0;
    if (straightness < 0.5) return 0;
    const spacing = CAR2_LANE_SPACING;
    // ランクごとに別のレーンを持たせる。中央(0)はユーザー車の自動運転ライン。
    // 前にCPU車がいたら隣のレーンへ出て、数珠つなぎにならないようにする。
    const home = { C: -2 * spacing, B: -spacing, A: spacing, S: 2 * spacing }[ai.rank] ?? 0;
    if (!blocked) return home;
    switch (ai.rank) {
      case 'C': return -spacing;
      case 'B': return playerNearby ? -2 * spacing : 0;
      case 'A': return playerNearby ? 2 * spacing : 0;
      case 'S': return spacing;
      default: return spacing;
    }
  }

  // 海岸線・森林地帯: 道路面をZ方向へ一定間隔で輪切りにし、
  // 直線・曲線の両方に追従する道路中央ラインを作る。
  function buildSequenceRoadCenterline(sampleStep = 3) {
    if (!mapBounds || mapBounds.isEmpty()) return [];
    if (STRAIGHT_SEQUENCE_COURSE) {
      const startZ = mapBounds.max.z - 3;
      const endZ = mapBounds.min.z + 3;
      const spanZ = startZ - endZ;
      if (!(spanZ > sampleStep)) return [];
      const centerX = Number(MAP_CONFIG.cpuCenterLineEntryX);
      if (!Number.isFinite(centerX)) return [];
      const sampleCount = Math.ceil(spanZ / sampleStep) + 1;
      const route = Array.from({ length: sampleCount }, (_, index) => ({
        x: centerX,
        y: 0,
        z: Math.max(endZ, startZ - index * sampleStep),
        width: Math.abs(MAP_CONFIG.cpuLaneOffset) * 2 + 0.8,
      }));
      document.body.dataset.seaCpuCenterLineMode = 'fixed-straight-x';
      document.body.dataset.seaCpuCenterLineX = centerX.toFixed(3);
      document.body.dataset.seaCpuCenterLineSamples = String(route.length);
      document.body.dataset.seaCpuInterpolatedSamples = '0';
      return route;
    }
    const useWholeRoadSurface = COURSE_KEY === 'forest';
    const routeMeshes = useWholeRoadSurface
      ? roadMeshes
      : mapSurfaceMeshes.filter((mesh) => {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        return materials.some((material) => Boolean(material?.userData?.sequenceCenterLine));
      });
    if (!routeMeshes.length) return [];
    const startZ = mapBounds.max.z - 3;
    const endZ = mapBounds.min.z + 3;
    const spanZ = startZ - endZ;
    if (!(spanZ > sampleStep)) return [];
    const sampleCount = Math.ceil(spanZ / sampleStep) + 1;
    const samples = Array.from({ length: sampleCount }, (_, index) => ({
      z: Math.max(endZ, startZ - index * sampleStep),
      hits: [],
    }));
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const intersections = [];
    const addEdgeIntersection = (left, right, targetZ) => {
      const dz = right.z - left.z;
      if (Math.abs(dz) < 1e-8) {
        if (Math.abs(targetZ - left.z) < 1e-5) {
          intersections.push({ x: left.x, y: left.y }, { x: right.x, y: right.y });
        }
        return;
      }
      const t = (targetZ - left.z) / dz;
      if (t < -1e-5 || t > 1.00001) return;
      intersections.push({
        x: left.x + (right.x - left.x) * t,
        y: left.y + (right.y - left.y) * t,
      });
    };

    for (const mesh of routeMeshes) {
      mesh.updateWorldMatrix(true, false);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const isCenterLineMesh = useWholeRoadSurface || materials.some((material) =>
        Boolean(material?.userData?.sequenceCenterLine));
      const geometry = mesh.geometry;
      const position = geometry?.attributes?.position;
      if (!position) continue;
      const index = geometry.index;
      const elementCount = index ? index.count : position.count;
      const vertexIndex = (offset) => index ? index.getX(offset) : offset;
      for (let offset = 0; offset + 2 < elementCount; offset += 3) {
        a.fromBufferAttribute(position, vertexIndex(offset)).applyMatrix4(mesh.matrixWorld);
        b.fromBufferAttribute(position, vertexIndex(offset + 1)).applyMatrix4(mesh.matrixWorld);
        c.fromBufferAttribute(position, vertexIndex(offset + 2)).applyMatrix4(mesh.matrixWorld);
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        if (Math.abs(ab.cross(ac).normalize().y) < 0.55) continue;
        // 最白色は白線専用なので高さ上限を設けない。
        // 坂・バンク上の白線もそのままCPU基準線として追跡する。
        const surfaceY = (a.y + b.y + c.y) / 3;
        if (surfaceY < -0.1) continue;
        const triangleMinZ = Math.min(a.z, b.z, c.z);
        const triangleMaxZ = Math.max(a.z, b.z, c.z);
        let first = Math.ceil((startZ - triangleMaxZ) / sampleStep - 1e-6);
        let last = Math.floor((startZ - triangleMinZ) / sampleStep + 1e-6);
        first = clamp(first, 0, sampleCount - 1);
        last = clamp(last, 0, sampleCount - 1);
        for (let sampleIndex = first; sampleIndex <= last; sampleIndex++) {
          const sample = samples[sampleIndex];
          intersections.length = 0;
          addEdgeIntersection(a, b, sample.z);
          addEdgeIntersection(b, c, sample.z);
          addEdgeIntersection(c, a, sample.z);
          if (intersections.length < 2) continue;
          sample.hits.push({
            minX: Math.min(...intersections.map((point) => point.x)),
            maxX: Math.max(...intersections.map((point) => point.x)),
            minY: Math.min(...intersections.map((point) => point.y)),
            maxY: Math.max(...intersections.map((point) => point.y)),
            centerLine: isCenterLineMesh,
          });
        }
      }
    }

    const configuredCenterX = Number(MAP_CONFIG.cpuCenterLineEntryX);
    const desiredEntryCenterX = useWholeRoadSurface
      ? player.pos.x
      : Number.isFinite(configuredCenterX)
      ? configuredCenterX
      : mapRoadBounds && !mapRoadBounds.isEmpty()
        ? (mapRoadBounds.min.x + mapRoadBounds.max.x) * 0.5
        : MAP_CONFIG.spawnReferenceX;
    let previousCenterX = desiredEntryCenterX;
    let centerLineSampleCount = 0;
    const selected = samples.map((sample) => {
      const mergeIntervals = (hits, joinGap) => {
        const merged = [];
        for (const hit of [...hits].sort((left, right) => left.minX - right.minX)) {
          const current = merged[merged.length - 1];
          if (current && hit.minX <= current.maxX + joinGap) {
            current.maxX = Math.max(current.maxX, hit.maxX);
            current.minY = Math.min(current.minY, hit.minY);
            current.maxY = Math.max(current.maxY, hit.maxY);
          } else {
            merged.push({ ...hit });
          }
        }
        return merged;
      };
      const centerLineCandidates = mergeIntervals(
        sample.hits.filter((hit) => hit.centerLine),
        0.08
      ).filter((interval) => {
        const width = interval.maxX - interval.minX;
        return width > 0.03;
      });
      if (centerLineCandidates.length) {
        centerLineCandidates.sort((left, right) => {
          const leftCenter = (left.minX + left.maxX) / 2;
          const rightCenter = (right.minX + right.maxX) / 2;
          return Math.abs(leftCenter - previousCenterX) - Math.abs(rightCenter - previousCenterX);
        });
        const centerLine = centerLineCandidates[0];
        centerLineSampleCount++;
        previousCenterX = (centerLine.minX + centerLine.maxX) / 2;
        return {
          x: previousCenterX,
          y: Math.max(-0.02, centerLine.minY),
          z: sample.z,
          width: useWholeRoadSurface
            ? Math.max(0.5, centerLine.maxX - centerLine.minX)
            : 4.5,
        };
      }
      return null;
    });
    document.body.dataset.seaCpuCenterLineSamples = String(centerLineSampleCount);
    document.body.dataset.seaCpuInterpolatedSamples =
      String(sampleCount - centerLineSampleCount);
    // 三角面の端とサンプル線が数値上重ならない点だけ、前後の道路中心を補間する。
    for (let index = 0; index < selected.length; index++) {
      if (selected[index]) continue;
      let before = index - 1;
      let after = index + 1;
      while (before >= 0 && !selected[before]) before--;
      while (after < selected.length && !selected[after]) after++;
      if (before < 0 && after >= selected.length) continue;
      if (before < 0) selected[index] = { ...selected[after], z: samples[index].z };
      else if (after >= selected.length) selected[index] = { ...selected[before], z: samples[index].z };
      else {
        const t = (index - before) / (after - before);
        selected[index] = {
          x: THREE.MathUtils.lerp(selected[before].x, selected[after].x, t),
          y: THREE.MathUtils.lerp(selected[before].y, selected[after].y, t),
          z: samples[index].z,
          width: THREE.MathUtils.lerp(selected[before].width, selected[after].width, t),
        };
      }
    }
    const rawRoute = selected.filter(Boolean);
    if (!rawRoute.length) return [];
    const entryCenterBiasX = desiredEntryCenterX - rawRoute[0].x;
    const exitCenterBiasX = desiredEntryCenterX - rawRoute[rawRoute.length - 1].x;
    // SketchUpの細かな三角分割による左右ブレだけを平均化し、カーブ形状は残す。
    return rawRoute.map((point, index) => {
      const from = Math.max(0, index - 2);
      const to = Math.min(rawRoute.length - 1, index + 2);
      let x = 0;
      let width = 0;
      for (let i = from; i <= to; i++) {
        x += rawRoute[i].x;
        width += rawRoute[i].width;
      }
      const count = to - from + 1;
      // 指定開始車線への位置合わせは入口・出口の40mだけで滑らかに適用する。
      // コース途中へ固定X補正を持ち込まず、曲線では抽出した道路中心を保つ。
      const entryBlend = 1 - clamp((point.z - rawRoute[0].z) / -40, 0, 1);
      const exitBlend = 1 - clamp((rawRoute[rawRoute.length - 1].z - point.z) / -40, 0, 1);
      return {
        ...point,
        x: x / count + entryCenterBiasX * entryBlend + exitCenterBiasX * exitBlend,
        width: width / count,
      };
    });
  }

  function offsetSequenceLane(centerRoute, laneOffsetOverride = null) {
    return centerRoute.map((point, index) => {
      const before = centerRoute[Math.max(0, index - 1)];
      const after = centerRoute[Math.min(centerRoute.length - 1, index + 1)];
      const dx = after.x - before.x;
      const dz = after.z - before.z;
      const length = Math.hypot(dx, dz) || 1;
      const laneOffset = laneOffsetOverride ?? MAP_CONFIG.cpuLaneOffset
        ?? clamp(point.width * 0.25, 1.2, 2.1);
      return {
        x: point.x + (dz / length) * laneOffset,
        y: point.y,
        z: point.z - (dx / length) * laneOffset,
      };
    });
  }

  // 海岸線の交通量と内訳。対向7:同方向3、対向車だけランク速度から50%落とす。
  const SEA_TRAFFIC_TOTAL = 20;
  const SEA_ONCOMING_RATIO = 0.7;
  const SEA_ONCOMING_SPEED_SCALE = 0.5;
  const GUNMA_CPU_SAME = 6;
  const FUJI_CPU_FACTORS = [0.9, 0.8, 1.0, 0.85, 1.1, 0.9, 0.95, 1.05, 0.9];   // 富士の CPU 車の速さ(自車の何倍か)。0.9倍を中心に
  const OSAKA_RIVAL_FACTORS = [1.0, 1.05, 0.9, 1.0, 1.05, 0.9, 1.0, 1.05, 0.9];   // 大阪のライバル: 最高速は自車と同じ・5% 上・10% 下(利用者の指示)
  const GUNMA_CPU_ONCOMING = 6;
  // 赤城は全12台を登り・下りに6台ずつ固定配分。route[0]→route末尾は観光案内所から姫百合への下り。
  const AKAGI_CPU_DOWNHILL = 4;
  const AKAGI_CPU_UPHILL = 4;

  // 赤城山: 駐車場に停まっている車を CPU 車の模型にする(走らない・灯りなし)。当たり判定は akagi-map.js の箱
  // 車種は決まった 7 台(トラック・軽トラは入れない。1 台ずつ別の車種)
  const AKAGI_PARKED_VOX = ['nissan3.vox', 'vw04.vox', 'nissan180sx0.vox', 'toyotaprobox.vox', 'volvo_sedan.vox', 'vw01.vox', 'nissan2.vox'];
  async function placeAkagiParkedCars() {
    if (!gunmaCourse?.parkedCars?.length) return;
    // 赤城山・榛名山: 駐車の車は vox ではなく簡易な車(大阪のモブの車にミラー・バンパーなどを足したもの)。まとめて描くので軽い(利用者の指示)
    const n = placeParkedMobCars(THREE, scene, gunmaCourse.parkedCars, { smoked: COURSE_KEY === 'harunako' ? .5 : .7 });   // 榛名湖はレトロ風に、スモークの車は半分(利用者の指示)
    document.body.dataset.akagiParkedCars = 'mob x' + n;
    return;
    // 台数が多い所(榛名山の拡張の駐車)は車種を増やす(それでもトラック・軽トラは入れない)
    const names = gunmaCourse.parkedCars.length > AKAGI_PARKED_VOX.length
      ? AKAGI_PARKED_VOX.concat(['vw02.vox', 'nissan4.vox', 'nissan180sx1.vox', 'volvo1.vox', 'toyotahigh03.vox', 'toyotahigh02.vox', 'roadstar0.vox', 'subaru0.vox', 'roadstar01.vox', 'subaru01.vox'])
      : AKAGI_PARKED_VOX;
    const models = await loadCpuCars(names.map((name) => 'vox/' + encodeURIComponent(name)));
    if (!models.length) return;
    gunmaCourse.parkedCars.forEach((p, i) => {
      const mesh = i < models.length ? models[i].mesh : models[(i * 7 + 3) % models.length].mesh.clone();
      mesh.rotation.y = MODEL_YAW;
      mesh.position.y = -CAR_SINK;
      mesh.castShadow = false;
      const group = new THREE.Group();
      group.add(mesh);
      group.add(makeBlobShadow({ w: CAR_SHADOW.w * bodyWidthRatio(mesh), h: CAR_SHADOW.h * bodyLengthRatio(mesh) }));
      group.position.set(p.x, p.y, p.z);
      group.rotation.order = 'YXZ'; group.rotation.set(p.pitch || 0, p.heading, p.roll || 0);   // 地面の傾きに合わせる
      group.name = 'akagi-parked-car';
      scene.add(group);
    });
    document.body.dataset.akagiParkedCars = models.map((m) => decodeURIComponent(m.url.split('/').pop())).join(',');
  }

  function spawnGunmaTrafficCpuCars(vehicles) {
    if (!gunmaCourse?.route.length || !vehicles.length) return;
    // 街並みは車線が広い(中央線から車線中央まで2.8m)。
    const paths = buildGunmaTrafficPaths(gunmaCourse.route, gunmaCourse.tangents,
      NEO_COURSE || FUJI_COURSE || DESERT_COURSE ? MAP_CONFIG.laneOffset : 2.05, gunmaCourse.seam.offset);
    const anchor = nearestRouteIndexTo(gunmaCourse.route, player.pos.x, player.pos.z);
    const starts = {
      same: paths.same.distances[anchor] + 95,
      oncoming: paths.oncoming.distances[paths.oncoming.points.length - 1 - anchor] - 90,
    };
    let created = 0;
    // 街並みも二車線の対面通行。左車線が自分と同じ向き、右車線が対向車。
    const trafficPlan = FUJI_COURSE
      ? [['same', Math.round(GUNMA_CPU_SAME * 1.5), (OSAKA_COURSE ? OSAKA_RIVAL_FACTORS : FUJI_CPU_FACTORS).map((f) => f * PLAYER_TOP_SPEED_KMH)]]   // サーキットは同じ向きだけ。台数 1.5倍、自車の最高速の 0.8〜1.1倍
      : AKAGI_COURSE
        ? [
          ['same', AKAGI_CPU_DOWNHILL, [65, 75, 85]],       // 下り: 観光案内所 → 姫百合駐車場
          ['oncoming', AKAGI_CPU_UPHILL, [55, 65, 75]],     // 上り: 姫百合駐車場 → 観光案内所
        ]
        : [
          ['same', GUNMA_CPU_SAME * (DESERT_COURSE ? 2 : 1), DESERT_COURSE ? [85, 95, 110] : [65, 75, 85]],
          ['oncoming', GUNMA_CPU_ONCOMING * (DESERT_COURSE ? 2 : 1), DESERT_COURSE ? [80, 90, 100] : [55, 65, 75]],
        ];
    for (const [direction, count, speeds] of trafficPlan) {
      const path = paths[direction];
      for (let i = 0; i < count; i++) {
        const endDistance = path.distances[path.points.length - 1];
        // 赤城山は湘南と同じ方式。CPU車は固定地点に並べず、
        // 自車から離れた範囲にだけ出し、走行に合わせて再配置する。
        const akagiOffset = [-550, -180, 180, 550][i % 4];
        const playerRouteIndex = anchor;
        const playerLaneDistance = direction === 'same'
          ? paths.same.distances[playerRouteIndex]
          : paths.oncoming.distances[paths.oncoming.points.length - 1 - playerRouteIndex];
        const distance = AKAGI_COURSE
          ? playerLaneDistance + akagiOffset
          : starts[direction] + i * path.length / count;
        const spawnable = gunmaCourse.closed || (distance >= 20 && distance <= endDistance - 20);
        const initialDistance = gunmaCourse.closed ? ((distance % path.length) + path.length) % path.length : clamp(distance, 0, endDistance);   // 榛名湖: 輪なので回り込む
        const at = sampleGunmaTrafficPath(path, initialDistance);
        const ahead = sampleGunmaTrafficPath(path, Math.min(initialDistance + 4, endDistance));
        // 赤城山・榛名山は同じ数台の車を、自車の前後へ何度も出し直す。最初にバイクを選ぶと何度も出てきてしまうので、
        // 車で作り、バイクは別に 1 台ぶん用意しておいて、出し直すたびに 25 台に 1 台(夜は 50 台に 1 台)の割合で入れかえる
        const carOnly = vehicles.filter((v) => !isKabuVoxUrl(v.url)), bikeList = vehicles.filter((v) => isKabuVoxUrl(v.url));
        const vehicle = AKAGI_COURSE && carOnly.length ? carOnly[created % carOnly.length] : pickCpuVehicle(vehicles, created);
        const bike = isKabuVoxUrl(vehicle.url);
        const car = makeCarGroup(vehicle.mesh.clone(), false, bike, 'gunmaCpuBoost');
        let alt = null;
        if (AKAGI_COURSE && bikeList.length) { const bv = bikeList[created % bikeList.length], bc = makeCarGroup(bv.mesh.clone(), false, true, 'gunmaCpuBoost'); bc.group.visible = false; alt = { group: bc.group, tilt: bc.tilt, radius: carRadiusFor(true, bc.group), kabu: true }; }
        // 街並み: 対向車の前照灯を2倍明るく見せる。光球の芯はすでに白く飽和していて
        // 色を強めても変わらないので、光球の大きさを2倍にして光る量を増やす。
        // トラック(前面が黄色いマーカーランプ)は元の明るさのまま。
        if (NEO_COURSE && direction === 'oncoming' && vehicle.mesh.userData.lampLayout !== 'truck') {
          for (const sprite of car.group.userData.nightLights?.userData.headSprites ?? []) {
            // さらに1.3倍(合わせて2.6倍)。
            sprite.material.color.multiplyScalar(2 * 1.3);
            sprite.scale.multiplyScalar(2 * 1.3);
          }
        }
        const speedKmh = speeds[i % speeds.length];
        const ai = {
          group: car.group,
          tilt: car.tilt,
          pos: new THREE.Vector3(at.x, at.y, at.z),
          heading: Math.atan2(ahead.x - at.x, ahead.z - at.z),
          v: speedKmh / 3.6,
          base: speedKmh / 3.6,
          radius: carRadiusFor(bike, car.group),
          kabu: bike,
          gunmaTraffic: direction,
          gunmaPath: path,
          gunmaDistance: AKAGI_COURSE ? initialDistance : ((distance % path.length) + path.length) % path.length,
          ...(AKAGI_COURSE ? { akagiOffsetMeters: akagiOffset, active: spawnable, nightRest: COURSE_KEY !== 'harunaRetro' && i % 2 === (direction === 'same' ? 0 : 1) } : {}),
          speedKmh,
        };
        if (alt) { ai.looks = { car: { group: car.group, tilt: car.tilt, radius: ai.radius, kabu: bike }, bike: alt }; }
        if (AKAGI_COURSE) addFarProxy(car.group);   // 遠く(150m より先)では簡単な形で描く(軽くするため。利用者の指示)
        ai.group.position.copy(ai.pos);
        ai.group.rotation.y = ai.heading;
        if (AKAGI_COURSE) ai.group.visible = spawnable;
        aiCars.push(ai);
        created++;
      }
    }
    if (OSAKA_COURSE && !osakaMob) {   // 大阪: vox の CPU 車はライバル(抜きつ抜かれつ)、簡易な車はモブ(自車のまわりにたくさん)
      osakaMob = createOsakaMob(THREE, scene, { route: gunmaCourse.route, tangents: gunmaCourse.tangents, lanes: gunmaCourse.lanes, spurs: gunmaCourse.spurs, bank: gunmaCourse.bank },
        { count: 35, playerTopSpeed: PLAYER_TOP_SPEED });   // 53 台の 2/3(利用者の指示)
      document.body.dataset.osakaMobCars = String(osakaMob.cars.length);
    }
    document.body.dataset.gunmaCpuSameDirection = String(FUJI_COURSE ? created : AKAGI_COURSE ? AKAGI_CPU_DOWNHILL : GUNMA_CPU_SAME);
    document.body.dataset.gunmaCpuSpeedsKmh = aiCars.filter((a) => a.gunmaTraffic).map((a) => Math.round(a.speedKmh)).join(',');
    document.body.dataset.gunmaCpuOncoming = String(AKAGI_COURSE ? AKAGI_CPU_UPHILL : GUNMA_CPU_ONCOMING);
    if (AKAGI_COURSE) {
      document.body.dataset.akagiCpuDownhill = String(AKAGI_CPU_DOWNHILL);
      document.body.dataset.akagiCpuUphill = String(AKAGI_CPU_UPHILL);
      document.body.dataset.akagiCpuDirectionBalance = '50:50';
    }
    document.body.dataset.gunmaCpuLaneOffsetMeters = '2.05';
    document.body.dataset.gunmaCpuRouteLengthMeters = paths.same.length.toFixed(0);
  }

  function spawnSequenceTrafficCpuCars(centerRoute, vehicles) {
    if (centerRoute.length < 2 || !vehicles.length) return;
    const carVehicles = vehicles.filter((vehicle) => !isKabuVoxUrl(vehicle.url));
    const pool = carVehicles.length ? carVehicles : vehicles;
    const sameDirectionRoute = offsetSequenceLane(centerRoute);
    const oncomingRoute = offsetSequenceLane([...centerRoute].reverse());
    // 海岸線は 対向7 : 同方向3 の割合。総交通量20台は従来どおり維持する。
    const total = SEA_TRAFFIC_TOTAL;
    const oncomingTarget = Math.round(total * SEA_ONCOMING_RATIO);
    const sameDirectionTarget = total - oncomingTarget;
    let sameDirectionCount = 0;
    let oncomingCount = 0;
    for (let i = 0; i < total; i++) {
      const oncoming = i < oncomingTarget;
      const wps = oncoming ? oncomingRoute : sameDirectionRoute;
      const laneRange = oncoming
        ? MAP_CONFIG.cpuOncomingLaneRangeX
        : MAP_CONFIG.cpuSameDirectionLaneRangeX;
      // 対向・同方向それぞれで道なりに等間隔へ散らす。
      const laneIndex = oncoming ? i : i - oncomingTarget;
      const carsInLane = oncoming ? oncomingTarget : sameDirectionTarget;
      const start = Math.min(
        wps.length - 2,
        Math.max(0, Math.floor((laneIndex + 1) * (wps.length - 1) / (carsInLane + 1)))
      );
      const next = start + 1;
      const a = wps[start];
      const b = wps[next];
      const vehicle = pool[i % pool.length];
      // 速度は cpu_car_list.txt のランク(S/A/B/C)基準。対向車だけそこから50%落とす。
      const rankSpeedKmh = cpuTopSpeedKmhFor(vehicle.url);
      // コースごとの全体倍率(ルート66は1/3)をさらに掛ける。
      // 同方向車の速度を範囲で指定したコース(ルート66)は、その範囲に均等に散らす。
      const sameRange = MAP_CONFIG.cpuSameDirectionSpeedRangeKmh;
      const speedKmh = !oncoming && sameRange
        ? Math.round(sameRange[0] + (sameRange[1] - sameRange[0])
          * ((laneIndex * 0.618) % 1))
        : (oncoming
          ? Math.round(rankSpeedKmh * SEA_ONCOMING_SPEED_SCALE)
            * (MAP_CONFIG.cpuOncomingSpeedScale ?? 1)
          : rankSpeedKmh) * (MAP_CONFIG.cpuSpeedScale ?? 1);
      const base = speedKmh / 3.6;
      const bike = isKabuVoxUrl(vehicle.url);
      const group = makeCarGroup(vehicle.mesh.clone(), false, bike, 'seaCpuBoost');
      aiCars.push({
        group: group.group,
        tilt: group.tilt,
        pos: new THREE.Vector3(a.x, a.y, a.z),
        heading: Math.atan2(b.x - a.x, b.z - a.z),
        v: base,
        base,
        wps,
        idx: next,
        radius: carRadiusFor(bike, group.group),
        kabu: bike,
        cornerSlowdown: 0.45,
        turnRate: 2.8,
        car2Loop: true,
        roadCheckIn: Math.random() * 0.25,
        speedKmh,
        sequenceTraffic: oncoming ? 'oncoming' : 'same',
        fixedRouteX: a.x,
        laneMinX: laneRange?.[0] ?? a.x,
        laneMaxX: laneRange?.[1] ?? a.x,
        maxRouteOffset: 0.05,
        // 白線基準の密な経路へ常時拘束するため、三角面継ぎ目で誤作動する
        // 低頻度レイ復帰は海岸線CPUには使わない。
        skipRoadRecovery: true,
      });
      if (oncoming) oncomingCount++;
      else sameDirectionCount++;
    }
    document.body.dataset.seaCpuRoutePoints = String(centerRoute.length);
    document.body.dataset.seaCpuSameDirection = String(sameDirectionCount);
    document.body.dataset.seaCpuOncoming = String(oncomingCount);
    document.body.dataset.seaCpuSameDirectionSpeedsKmh =
      [...new Set(aiCars
        .filter((ai) => ai.sequenceTraffic === 'same')
        .map((ai) => ai.speedKmh))].join(',');
    document.body.dataset.seaCpuOncomingSpeedsKmh =
      [...new Set(aiCars
        .filter((ai) => ai.sequenceTraffic === 'oncoming')
        .map((ai) => ai.speedKmh))].join(',');
    document.body.dataset.seaCpuSameDirectionLaneRangeX =
      (MAP_CONFIG.cpuSameDirectionLaneRangeX ?? []).join(',');
    document.body.dataset.seaCpuOncomingLaneRangeX =
      (MAP_CONFIG.cpuOncomingLaneRangeX ?? []).join(',');
    document.body.dataset.seaCpuHeadlightVisibilityMultiplier = '3';
    document.body.dataset.seaCpuHeadlightGlowMultiplier = '2.5';
    document.body.dataset.seaCpuBoostedHeadlightCars = String(total);
    document.body.dataset.seaCpuBoostedHeadlightSprites = String(total * 4);
    document.body.dataset.seaRoadEntryY = centerRoute[0].y.toFixed(3);
    document.body.dataset.seaRoadExitY = centerRoute[centerRoute.length - 1].y.toFixed(3);
    const largestGap = centerRoute.slice(1).reduce((largest, point, index) => {
      const previous = centerRoute[index];
      const distance = Math.hypot(point.x - previous.x, point.z - previous.z);
      return distance > largest.distance
        ? { distance, previous, point, index: index + 1 }
        : largest;
    }, { distance: 0, previous: centerRoute[0], point: centerRoute[0], index: 0 });
    document.body.dataset.seaCpuRouteMaxGap = largestGap.distance.toFixed(3);
    document.body.dataset.seaCpuRouteMaxGapDetail = [
      largestGap.index,
      largestGap.previous.x.toFixed(3),
      largestGap.previous.z.toFixed(3),
      largestGap.point.x.toFixed(3),
      largestGap.point.z.toFixed(3),
    ].join(',');
    document.body.dataset.seaCpuRouteLargeGaps = centerRoute.slice(1)
      .map((point, index) => {
        const previous = centerRoute[index];
        return {
          distance: Math.hypot(point.x - previous.x, point.z - previous.z),
          previous,
          point,
        };
      })
      .filter((gap) => gap.distance > 10)
      .map((gap) => [
        gap.distance.toFixed(3),
        gap.previous.x.toFixed(3),
        gap.previous.z.toFixed(3),
        gap.point.x.toFixed(3),
        gap.point.z.toFixed(3),
      ].join(','))
      .join('|');
  }

  // 首都高速の交通量。車種は cpu_car_list.txt から順に巡回して割り当てるので、
  // リストの行数とは独立に台数を決められる。
  // 交通量は「時間」で決める。速度差と密度から間接的に作ると頻度が読めず、
  // 同速の車が並んで数珠つなぎにもなるため、出現そのものをタイマーで管理する。
  // 最大15台をつくり置きし、平均10秒(5〜25秒)ごとに1台ずつ順不同で走らせる。
  const CAR2_CPU_POOL_MAX = 15;
  const CAR2_CPU_APPEAR_MIN_S = 5;
  const CAR2_CPU_APPEAR_MAX_S = 25;
  const CAR2_CPU_APPEAR_MEAN_S = 10;
  // 出現位置（ユーザー車からの道なり距離）。前方はフォグ(near500)で霞む距離に置き、
  // いきなり現れたように見えないようにする。後方は速い車が抜きに来る距離。
  const CAR2_CPU_APPEAR_AHEAD_M = [520, 820];
  const CAR2_CPU_APPEAR_BEHIND_M = [160, 320];
  // ここまで離れたら引き上げて、次の出番を待たせる。
  const CAR2_CPU_RETIRE_AHEAD_M = 1150;
  const CAR2_CPU_RETIRE_BEHIND_M = 700;
  // スタート時に置いておく3台の位置。1台目にすぐ追いつける距離から並べる。
  const CAR2_CPU_HEAD_START_M = [90, 220, 380];
  // デモの首都高だけは、後ろに速い1台を足して追い抜かれるところを見せる。
  // 前の車は通常プレイと同じ CAR2_CPU_HEAD_START_M の配置のまま。
  const CAR2_CPU_DEMO_START = [
    { rank: 'S', along: -120 },           // 後方: 速い車が追い抜いていく
  ];
  // 同ランクでもリストの上の行ほど速くする量（1行あたり）。
  const CAR2_CPU_LIST_SPEED_STEP = 0.005;
  const CAR2_CPU_TRAFFIC_MAX = CAR2_CPU_POOL_MAX;
  const CAR2_CPU_TRAFFIC_OVERRIDE = Math.max(0, Math.min(
    CAR2_CPU_TRAFFIC_MAX, Math.round(Number(pageQuery.get('cpuCars'))) || 0
  ));
  // すれ違い判定の距離。ここへ入ってから離れるまでを1回と数える。
  const CAR2_CPU_ENCOUNTER_M = 45;
  // 追い越し車線。前方に自分より遅いCPUがいると、基準ラインから横へ寄って抜く。
  // これがないとCPU同士が同じ線上で重なり、団子になって溜まっていく。
  const CAR2_CPU_OVERTAKE_LOOK_M = 38;   // 何m前まで見て詰まりと判断するか
  const CAR2_CPU_OVERTAKE_LATERAL_M = 2.4; // 同じ車線とみなす横のずれ
  // CPU同士はすり抜ける（衝突判定も減速もしない）。抜けない場面で速度を合わせると
  // 抜けない車が後ろへ連なって数珠つなぎになるため、詰まってもそのまま通す＝ユーザー指定。
  // 首都高の直線レーン間隔。道路幅は車5台分＝約9mなので、中心線から±3.6mまで使う。
  const CAR2_LANE_SPACING = Number(pageQuery.get('laneSpacing')) || 1.8;
  // ユーザー車がこの距離にいる間は、CPUは中央レーンを空ける。
  const CAR2_PLAYER_LANE_CLEAR_M = 70;
  // 中心線から左右へ何mまで路面が続くかを測る。直線のレーンを置ける幅の確認用。
  // 路面メッシュが揃ってから呼ぶこと（生成時点ではまだ何も拾えない）。
  function measureCar2RoadHalfWidths() {
    const route = CAR2_CPU_ROUTE;
    let left = Infinity, right = Infinity;
    const step = Math.max(1, Math.floor(route.length / 60));
    for (let i = 0; i + 1 < route.length; i += step) {
      const [ax, az] = route[i], [bx, bz] = route[i + 1];
      const ex = bx - ax, ez = bz - az;
      const length = Math.hypot(ex, ez) || 1;
      const nx = ez / length, nz = -ex / length;   // 進行方向の右手法線
      for (const side of [1, -1]) {
        let reach = 0;
        for (let d = 0.5; d <= 10; d += 0.5) {
          // car2DrivableMeshes へのレイは首都高では当たらない（中心線上でも null）。
          // 街灯配置と同じく roadMeshes 側で路面の有無を見る。
          if (getRoadHeightAt(ax + nx * side * d, az + nz * side * d) === null) break;
          reach = d;
        }
        if (side > 0) right = Math.min(right, reach);
        else left = Math.min(left, reach);
      }
    }
    return { left, right };
  }

  // CPU車は最初に全台つくっておき、走らせるのは出番が来たものだけにする。
  // 出番はタイマーで管理し、ユーザー車の視界へ順に現れさせる（下の updateCar2CpuTraffic）。
  function spawnCar2LoopCpuCars(wps, vehicles) {
    if (wps.length < 2 || !vehicles.length) return;
    car2RouteLengthMeters = routeTotalLength(wps);
    car2CpuRoute = wps;
    car2RouteDistances = buildRouteDistanceTable(wps);
    const poolSize = Math.min(
      CAR2_CPU_POOL_MAX, CAR2_CPU_TRAFFIC_OVERRIDE || CAR2_CPU_POOL_MAX
    );
    for (let i = 0; i < poolSize; i++) {
      const listIndex = i % vehicles.length;
      const vehicle = vehicles[listIndex];
      // ランクはあくまで目安。同じランクでもリストの上の行ほど少し速くする。
      // 完全に同速だと追い越し条件を満たせず、並んだまま数珠つなぎになるため。
      const listBonus = 1 + (vehicles.length - 1 - listIndex) * CAR2_CPU_LIST_SPEED_STEP;
      // トラックは一番大きく、一番遅い車。ドリフトもしない。
      const truck = voxBaseModel(vehicle.url) === 'track';
      const speedKmh = truck
        ? Math.round(PLAYER_TOP_SPEED_KMH * CAR2_TRUCK_SPEED_RATIO)
        : Math.round(cpuTopSpeedKmhFor(vehicle.url) * listBonus);
      const base = speedKmh / 3.6;
      const bike = isKabuVoxUrl(vehicle.url);
      const g = makeCarGroup(vehicle.mesh.clone(), false, bike);
      g.group.visible = false;
      const ai = {
        group: g.group, tilt: g.tilt,
        pos: new THREE.Vector3(wps[0].x, wps[0].y ?? 0, wps[0].z),
        heading: 0,
        v: base, base,
        wps, idx: 1, radius: carRadiusFor(bike, g.group), kabu: bike,
        cornerSlowdown: 0.55,
        turnRate: 3.4,
        car2Loop: true,
        roadCheckIn: Math.random() * 0.25,
        speedKmh,
        rank: cpuRankFor(vehicle.url),
        // 20度より大きい曲がり角はドリフトで回る。
        driftOnSharpCurve: true,
        noDrift: truck,
        // ドリフトで膨らむ分の余裕。カーブでは専用ラインが中心線へ戻るため、
        // 中心線からの最大距離は従来（右2.4m＋膨らみ2.5m）より小さくなる。
        maxRouteOffset: 2.8,
        // 専用ラインは常に道路内を通るので、レイ復帰は使わない。
        // 三角面の継ぎ目でレイが抜けると復帰と逸脱を毎フレーム繰り返し、
        // カーブ手前で震えて止まったように見えるため（海岸線・インディと同じ扱い）。
        skipRoadRecovery: true,
        // 直線ではランクごとのレーンを走り、前が詰まったら隣へ出て抜く。
        rankLane: true,
        // レーンに乗っている間は膨らみ代を絞る（端のレーンで道路外へ出さない）。
        overtakeMaxRouteOffset: 0.9,
        // 出番待ち。走るのは出現してから。
        appearManaged: true,
        active: false,
      };
      aiCars.push(ai);
      car2CpuPool.push(ai);
    }
    // 走り出してすぐ1台目に出会えるよう、近いところから順に3台置いておく。
    // スタート時点で置く車なので、近くても湧いたようには見えない。
    // 追いつけない車を前に置いても離れていくだけなので、遅めのB・Cから選ぶ。
    // ただしCばかりに偏らせず、B・Cの中からランダムに取る。
    // BとCを交互に取る。まとめてシャッフルするとCばかりの回ができるため。
    const bCars = shuffleArray(car2CpuPool.filter((ai) => ai.rank === 'B'));
    const cCars = shuffleArray(car2CpuPool.filter((ai) => ai.rank === 'C'));
    const fallback = [...car2CpuPool].sort((left, right) => left.base - right.base);
    const headStartPool = [];
    while (headStartPool.length < CAR2_CPU_HEAD_START_M.length) {
      const next = (headStartPool.length % 2 === 0 ? bCars : cCars).shift()
        ?? bCars.shift() ?? cCars.shift() ?? fallback.shift();
      if (!next) break;
      if (!headStartPool.includes(next)) headStartPool.push(next);
    }
    CAR2_CPU_HEAD_START_M.forEach((distance, i) => {
      if (headStartPool[i]) activateCar2Cpu(headStartPool[i], distance + Math.random() * 40);
    });
    if (DEMO_SEQUENCE_ACTIVE) {
      // デモだけの追加分。前の車はそのままに、指定のランクを決まった位置へ足す。
      const byRank = {
        B: bCars,
        C: cCars,
        S: shuffleArray(car2CpuPool.filter((ai) => ai.rank === 'S')),
      };
      const takeUnused = (list) => {
        while (list.length) {
          const next = list.shift();
          if (!next.active) return next;
        }
        return null;
      };
      for (const { rank, along, kmh } of CAR2_CPU_DEMO_START) {
        const ai = takeUnused(byRank[rank] ?? []) ?? takeUnused(fallback);
        if (!ai) continue;
        if (kmh) {
          ai.speedKmh = kmh;
          ai.base = kmh / 3.6;
        }
        activateCar2Cpu(ai, along);   // v は base から入るので速度指定はこの前に
      }
    }
    car2CpuAppearIn = nextCar2CpuAppearInterval();
    document.body.dataset.tokyoCpuPoolSize = String(car2CpuPool.length);
    document.body.dataset.tokyoCpuSpeedsKmh =
      car2CpuPool.map((ai) => ai.speedKmh).join(',');
    document.body.dataset.tokyoCpuRanks =
      car2CpuPool.map((ai) => ai.rank).join(',');
  }

  // ユーザー車の平均速度で出現間隔を案分する。距離あたりの遭遇数をそろえる考え方で、
  // 速く走るほど次々に車へ追いつき、ゆっくりなら出会う回数も減る。
  // 150km/hで平均10秒（＝約420mに1台）を基準に、150・130・110km/hの3段階で案分する。
  function car2AppearSpeedScale() {
    if (car2PlayerAvgSpeedKmh >= 140) return 1;           // 150km/h帯: 平均10.0秒
    if (car2PlayerAvgSpeedKmh >= 120) return 150 / 130;   // 130km/h帯: 平均11.5秒
    return 150 / 110;                                     // 110km/h帯: 平均13.6秒
  }

  // 次に車が現れるまでの秒数。5〜25秒・平均10秒になるよう指数分布から引く。
  function nextCar2CpuAppearInterval() {
    const spread = -Math.log(1 - Math.random())
      * (CAR2_CPU_APPEAR_MEAN_S - CAR2_CPU_APPEAR_MIN_S);
    const seconds = (CAR2_CPU_APPEAR_MIN_S + spread) * car2AppearSpeedScale();
    return clamp(seconds, CAR2_CPU_APPEAR_MIN_S, CAR2_CPU_APPEAR_MAX_S);
  }

  // 1台を走行ライン上へ出す。距離を渡さない場合は速度差から前後を決める。
  // ユーザー車より遅い車は前方（追いつかせる）、速い車は後方（抜かせる）へ置く。
  function activateCar2Cpu(ai, alongMeters = null) {
    if (!car2CpuRoute) return;
    const playerSpeed = Math.hypot(player.vel.x, player.vel.z);
    const along = alongMeters ?? (ai.base <= Math.max(playerSpeed, 22)
      ? CAR2_CPU_APPEAR_AHEAD_M[0]
        + Math.random() * (CAR2_CPU_APPEAR_AHEAD_M[1] - CAR2_CPU_APPEAR_AHEAD_M[0])
      : -(CAR2_CPU_APPEAR_BEHIND_M[0]
        + Math.random() * (CAR2_CPU_APPEAR_BEHIND_M[1] - CAR2_CPU_APPEAR_BEHIND_M[0])));
    const anchor = nearestRouteIndexTo(car2CpuRoute, player.pos.x, player.pos.z);
    const index = routeIndexAlongFrom(car2CpuRoute, anchor, along);
    const nextIndex = Math.min(car2CpuRoute.length - 1, index + 1);
    const at = car2CpuRoute[index], after = car2CpuRoute[nextIndex];
    ai.pos.set(
      at.x,
      Number.isFinite(at.y) ? at.y : groundHeightAt(at.x, 6, at.z),
      at.z
    );
    ai.heading = Math.atan2(after.x - at.x, after.z - at.z);
    ai.dir = ai.heading;
    ai.idx = nextIndex;
    ai.v = ai.base;
    ai.laneShift = 0;
    ai.playerNear = false;
    ai.travelFromX = undefined;
    ai.travelFromZ = undefined;
    ai.stepPrevX = undefined;   // 出現の瞬間移動はワープ検出に数えない
    ai.active = true;
    ai.group.visible = true;
    car2CpuAppearTotal++;
  }

  function retireCar2Cpu(ai) {
    ai.active = false;
    ai.group.visible = false;
  }

  // 出現タイマーと、離れすぎた車の引き上げ。
  function updateCar2CpuTraffic(dt) {
    if (!car2CpuPool.length || !car2RouteDistances) return;
    if (!car2RoadWidthMeasured && car2DrivableMeshes.length) {
      car2RoadWidthMeasured = true;
      const widths = measureCar2RoadHalfWidths();
      document.body.dataset.tokyoRoadHalfWidthLeft = widths.left.toFixed(1);
      document.body.dataset.tokyoRoadHalfWidthRight = widths.right.toFixed(1);
      const [px, pz] = CAR2_CPU_ROUTE[60];
      document.body.dataset.tokyoWidthProbe = [
        `meshes=${car2DrivableMeshes.length}`,
        `rayTop=${mapRayTop}`, `rayBottom=${mapRayBottom}`,
        `center=${getTopDrivableHeightAt(px, pz)}`,
        `x+2=${getTopDrivableHeightAt(px + 2, pz)}`,
        `x-2=${getTopDrivableHeightAt(px - 2, pz)}`,
        `z+2=${getTopDrivableHeightAt(px, pz + 2)}`,
        `playerY=${player.pos.y.toFixed(2)}`,
      ].join(' ');
    }
    // 出現間隔の案分に使う平均速度。時定数10秒でならす。
    const speedKmh = Math.hypot(player.vel.x, player.vel.z) * 3.6;
    car2PlayerAvgSpeedKmh += (speedKmh - car2PlayerAvgSpeedKmh) * Math.min(1, dt * 0.1);
    const anchor = nearestRouteIndexTo(car2CpuRoute, player.pos.x, player.pos.z);
    for (const ai of car2CpuPool) {
      if (!ai.active) continue;
      const along = car2AlongFromPlayer(ai.idx, anchor);
      if (along > CAR2_CPU_RETIRE_AHEAD_M || along < -CAR2_CPU_RETIRE_BEHIND_M) {
        retireCar2Cpu(ai);
      }
    }
    car2CpuAppearIn -= dt;
    if (car2CpuAppearIn > 0) return;
    car2CpuAppearIn = nextCar2CpuAppearInterval();
    // 出す車は毎回ランダムに選ぶ（同じ順番で並ばせない）。
    const waiting = car2CpuPool.filter((ai) => !ai.active);
    if (!waiting.length) return;
    activateCar2Cpu(waiting[Math.floor(Math.random() * waiting.length)]);
  }

  // --------------------------------------------------------------- init ---
  // Soft contact shadow that sits directly under a car at all times —
  // the directional shadow alone lands beside the body when the sun is low.
  // 車体の実サイズにほぼ合わせた接地影。幅=横, 奥行き=縦(進行方向)。
  const CAR_SHADOW = { w: 2.1, h: 4.6 };
  // kabu(スーパーカブ)はバイク。影はタイヤ一個分くらいの小さく細いものに。
  const BIKE_SHADOW = { w: 0.75, h: 2.0 };
  // 普通車の vox は縦80ボクセル。track.vox のように縦100の車もあるので、
  // 影と当たり判定の長さは決め打ちにせず、この80との比で伸ばす。
  // 比べるのは編集グリッドの大きさ。車体は枠いっぱいには詰まっていないため、
  // 実際に置かれたボクセルで測ると車種ごとに数十cmずれてしまう。
  const CAR_VOX_LENGTH = 80;
  const CAR_VOX_WIDTH = 36;
  // 当たり判定の長方形の半分の長さ・幅
  //（普通車2.1×0.95 = 実車4.8×2.16mよりやや小さい4.2×1.9m）。
  const CAR_COLLIDE_HALF_LENGTH = 2.1;
  const CAR_COLLIDE_HALF_WIDTH = 0.95;
  const BIKE_COLLIDE_HALF_LENGTH = 0.9;
  const BIKE_COLLIDE_HALF_WIDTH = 0.32;
  // vox の縦(=前後)・横のボクセル数を普通車と比べた倍率。分からない車は1倍。
  const voxRatio = (mesh, axis, standard) => {
    const size = mesh?.userData?.voxSize?.[axis];
    return size > 0 ? size / standard : 1;
  };
  const bodyLengthRatio = (mesh) => voxRatio(mesh, 'y', CAR_VOX_LENGTH);
  const bodyWidthRatio = (mesh) => voxRatio(mesh, 'x', CAR_VOX_WIDTH);
  let blobTex = null;
  function makeBlobShadow(size) {
    if (!blobTex) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 128;
      const ctx = cv.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(0.65, 'rgba(0,0,0,0.38)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      blobTex = new THREE.CanvasTexture(cv);
    }
    const s = size || CAR_SHADOW;
    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(s.w, s.h),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.12;          // above the road surface + markings
    return blob;
  }

  function makeCarGroup(mesh, castShadow, bike, lightProfile = 'default') {
    const tilt = new THREE.Group();
    mesh.rotation.y = MODEL_YAW;
    mesh.position.y = -CAR_SINK;
    // 多数の CPU 車はシャドウマップ描画を省いて軽量化(接地影は残る)
    if (castShadow === false) mesh.castShadow = false;
    tilt.add(mesh);
    const group = new THREE.Group();
    group.add(tilt);
    // 影と当たり判定は車体の実寸に合わせる。長い車・広い車で足りなくならない。
    // バイクは車と形が違うので、専用の値をそのまま使う。
    const lengthRatio = bike ? 1 : bodyLengthRatio(mesh);
    const widthRatio = bike ? 1 : bodyWidthRatio(mesh);
    group.userData.collideHalfLength =
      (bike ? BIKE_COLLIDE_HALF_LENGTH : CAR_COLLIDE_HALF_LENGTH) * lengthRatio;
    group.userData.collideHalfWidth =
      (bike ? BIKE_COLLIDE_HALF_WIDTH : CAR_COLLIDE_HALF_WIDTH) * widthRatio;
    const shadow = bike ? BIKE_SHADOW : CAR_SHADOW;
    const shadowSize = { w: shadow.w * widthRatio, h: shadow.h * lengthRatio };
    group.userData.bodyRadius = shadowSize.w / 2;
    if (tapeTown) { shadowSize.w *= 1.35; shadowSize.h *= 1.24; }
    group.add(makeBlobShadow(shadowSize));
    // 灯火を車体傾斜グループへ入れ、坂・バンク・荷重移動へ追随させる。
    addCarLights(tilt, bike, lightProfile, mesh.userData.lampLayout);
    group.userData.nightLights = tilt.userData.nightLights;
    // 車体が長い車種では、決まった位置のランプの光が車体の中に埋まって隠れる。
    // 車体の前端・後端を測り、光をその少し外側へ出す。
    if (!bike && group.userData.nightLights) {
      const box = new THREE.Box3().setFromObject(mesh);
      tilt.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(tilt.matrixWorld).invert();
      box.applyMatrix4(inv);
      tilt.userData.bodyBox = box.clone();
      for (const sprite of group.userData.nightLights.children) {
        if (sprite.position.z < 0) sprite.position.z = Math.min(sprite.position.z, box.min.z - 0.06);
        else sprite.position.z = Math.max(sprite.position.z, box.max.z + 0.06);
      }
    }
    scene.add(group);
    return { group, tilt };
  }

  // 当たり判定の半径は接地影の横幅の半分に合わせる(実車幅とほぼ一致)。
  // makeCarGroup が車体の幅から出した値を使い、無い時だけ普通車の値へ落とす。
  const carRadiusFor = (bike, group) =>
    group?.userData.bodyRadius ?? (bike ? BIKE_SHADOW.w : CAR_SHADOW.w) / 2;

  // タイトル画面の選択に応じてユーザー車を切り替える。
  // 車の vox は CAR_CONFIGS の model(vox/ のファイル)を使う(Volvo 240・Subaru GC8 など)。
  const PLAYER_CAR_FILE = CAR_CONFIGS[PLAYER_CAR_KEY].model.replace(/^vox\//, '');
  const PLAYER_CAR_VOX = 'vox/' + encodeURIComponent(PLAYER_CAR_FILE) + '?v=20261231-1';

  // vox/ 直下の .vox はすべて車両。選択中のプレイヤー車だけ CPU 車から除外する。
  // 樹木などのコースオブジェクトは vox/object/ に分離している。
  const RESERVED_VOX_FILES = new Set([
    PLAYER_CAR_FILE.toLowerCase(),
    'toyota86n.vox',                 // 夜間用のプレイヤー車。CPUには使わない
    'nissan180sxz01.vox', 'nissan180sxz02.vox',   // 自車の NISSAN 180SX(昼・ライト点灯)。CPUには使わない
  ]);
  const FALLBACK_CPU_VOX_FILES = [
    'nissan0.vox', 'nissan1.vox', 'volvo.vox', 'toyotaprobox.vox',
    'keitora.vox', 'vw01.vox', 'nissan180sx0.vox', 'toyotahigh00.vox', 'kabu.vox',
  ];

  // cpu_car_list.txt は「ファイル名 ランク」を1行ずつ並べたもの。
  // ランクはCPU車の最高速度をユーザー車比で決める（S=-10% / A=-30% / B=-35% / C=-45%）。
  // Sはユーザー車を抜いていく強豪。Aは自動運転の巡航130km/hより遅くして
  // 追いつけるようにしつつ、Bよりは速い位置に置く。
  const CPU_RANK_SPEED_RATIO = { S: 0.9, A: 0.7, B: 0.65, C: 0.55 };
  // 首都高速だけの比率。速い車(S)は直線ならユーザー車と同じ最高速(180km/h)。
  // カーブはドリフトで減速する(コーナー上限)ので、ドリフトするユーザー車と
  // 抜きつ抜かれつになる。Aは直線135km/h。C(90km/h)は追いついて抜ける遅い車。
  const CAR2_CPU_RANK_SPEED_RATIO = { S: 1.0, A: 0.75, B: 0.59, C: 0.5 };
  const CAR2_TRUCK_SPEED_RATIO = 0.44;   // トラック 80km/h
  // 直線の速い車のカーブ上限の倍率（S: ドリフトでU字72・垂直92・単発104km/h）。
  const CAR2_CPU_CORNER_RANK_SCALE = { S: 0.8, A: 0.9 };
  const CPU_RANK_DEFAULT = 'B';
  // 読み込む車種数の上限。cpu_car_list.txt は随時書き換わるので、行数にそのまま追従する。
  const CPU_VOX_LIMIT = 30;
  const cpuRankByFile = new Map();

  async function listedCpuVoxFiles() {
    const response = await fetch('cpu_car_list.txt', { cache: 'no-store' });
    if (!response.ok) throw new Error(`cpu_car_list.txt returned ${response.status}`);
    const names = [];
    for (const rawLine of (await response.text()).split(/\r?\n/)) {
      // 先頭のBOM・行頭行末の空白を落とす。区切りは半角/全角スペースの両方を許す。
      const line = rawLine.replace(/^﻿/, '').trim();
      if (!line || line.startsWith('#')) continue;
      const [name, rank] = line.split(/[\s　]+/);
      if (!/\.vox$/i.test(name)) continue;
      names.push(name);
      const upper = String(rank || '').toUpperCase();
      cpuRankByFile.set(
        name.toLowerCase(),
        CPU_RANK_SPEED_RATIO[upper] ? upper : CPU_RANK_DEFAULT
      );
    }
    if (!names.length) throw new Error('cpu_car_list.txt had no vehicle lines');
    return names;
  }

  function cpuRankFor(url) {
    const file = decodeURIComponent(String(url).split('?')[0].split('/').pop() || '').toLowerCase();
    return cpuRankByFile.get(file) ?? CPU_RANK_DEFAULT;
  }
  // ランクから決まるCPU車の最高速度(km/h)。
  function cpuTopSpeedKmhFor(url) {
    const ratios = CAR2_MODE ? CAR2_CPU_RANK_SPEED_RATIO : CPU_RANK_SPEED_RATIO;
    return Math.round(PLAYER_TOP_SPEED_KMH * ratios[cpuRankFor(url)]);
  }

  function cpuVoxUrls(fileNames, keepOrder = false) {
    const names = [...new Set(fileNames)]
      .map((name) => String(name).split(/[\\/]/).pop())
      .filter((name) => /\.vox$/i.test(name) && !RESERVED_VOX_FILES.has(name.toLowerCase()));
    // cpu_car_list.txt に書かれた順がそのまま配置順になるので、その時だけ並べ替えない。
    // フォルダ探索など順序が環境依存になるソースは、従来どおり名前順に揃える。
    if (!keepOrder) names.sort((a, b) => a.localeCompare(b, 'en'));
    return names.map((name) => 'vox/' + encodeURIComponent(name));
  }

  // CPU車1台ぶんの車種を選ぶ。バイク(kabu)は 25 台に 1 台(夜は 50 台に 1 台)。それ以外は車を順番に
  function pickCpuVehicle(vehicles, seq) {
    const cars = vehicles.filter((v) => !isKabuVoxUrl(v.url)), bikes = vehicles.filter((v) => isKabuVoxUrl(v.url));
    if (bikes.length && (!cars.length || Math.random() < (nightMode ? 1 / 50 : 1 / 25))) return bikes[Math.floor(Math.random() * bikes.length)];
    return cars[seq % cars.length];
  }
  function isKabuVoxUrl(url) {
    const file = decodeURIComponent(String(url).split('?')[0].split('/').pop() || '');
    return /^kabu\d*\.vox$/i.test(file);
  }

  // 車種の基本名(末尾の数字=色違いを除く)。例 keitora03->keitora, nissan180sx2->nissan180sx
  function voxBaseModel(url) {
    const file = decodeURIComponent(String(url).split('?')[0].split('/').pop() || '').replace(/\.vox$/i, '');
    return file.replace(/\d+$/, '').toLowerCase();
  }
  const shuffleArray = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  // 車種ごとに最大 perModel 台・合計 total 台まで、なるべく多様に選ぶ。Kabu は kabuMax 台まで。
  function pickDiverseCpuVox(urls, perModel, total, kabuMax) {
    const byModel = new Map();
    for (const url of urls) {
      const key = voxBaseModel(url);
      if (!byModel.has(key)) byModel.set(key, []);
      byModel.get(key).push(url);
    }
    for (const list of byModel.values()) shuffleArray(list);   // 色違いをランダムに
    const models = shuffleArray([...byModel.keys()]);          // 車種の順もランダムに
    const picked = [];
    let kabu = 0;
    for (let round = 0; round < perModel; round++) {
      for (const m of models) {
        const list = byModel.get(m);
        if (round >= list.length) continue;
        const url = list[round];
        if (isKabuVoxUrl(url)) { if (kabu >= kabuMax) continue; kabu++; }
        picked.push(url);
        if (picked.length >= total) return picked;
      }
    }
    return picked;
  }

  async function githubVoxFiles() {
    if (!location.hostname.endsWith('.github.io')) return [];
    const owner = location.hostname.slice(0, -'.github.io'.length);
    const firstPath = location.pathname.split('/').filter(Boolean)[0];
    const repo = firstPath || `${owner}.github.io`;
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/vox`,
      { cache: 'no-store' }
    );
    if (!response.ok) throw new Error(`GitHub contents API returned ${response.status}`);
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error('GitHub contents API did not return a directory');
    return entries.filter((entry) => entry.type === 'file').map((entry) => entry.name);
  }

  async function localServerVoxFiles() {
    const response = await fetch('js/vox-files.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`js/vox-files.json returned ${response.status}`);
    const names = await response.json();
    if (!Array.isArray(names)) throw new Error('js/vox-files.json is not an array');
    return names;
  }

  async function directoryListingVoxFiles() {
    const response = await fetch('vox/', { cache: 'no-store' });
    if (!response.ok) throw new Error(`vox directory returned ${response.status}`);
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    return Array.from(doc.querySelectorAll('a[href]')).map((link) => {
      const path = new URL(link.getAttribute('href'), response.url).pathname;
      try { return decodeURIComponent(path.split('/').filter(Boolean).pop() || ''); }
      catch (_) { return ''; }
    });
  }

  async function discoverCpuCarVox() {
    // 登場車種とその速度ランクは cpu_car_list.txt が正。読めない時だけ従来の探索へ落ちる。
    const sources = location.hostname.endsWith('.github.io')
      // GitHub Pages ではローカルサーバー用エンドポイントを使わない。
      ? [listedCpuVoxFiles, githubVoxFiles]
      // ダウンロード版は PLAY_*.bat の PowerShell サーバーを優先し、
      // python -m http.server のディレクトリ一覧にも対応する。
      : [listedCpuVoxFiles, localServerVoxFiles, directoryListingVoxFiles];
    for (const getFiles of sources) {
      try {
        const urls = cpuVoxUrls(await getFiles(), getFiles === listedCpuVoxFiles);
        if (urls.length) return urls;
      } catch (error) {
        console.warn('Could not inspect the vox folder with this source.', error);
      }
    }
    console.warn('No CPU vehicle listing was discovered. Using the built-in non-player CPU list.');
    return cpuVoxUrls(FALLBACK_CPU_VOX_FILES);
  }

  // 車種ごとの見た目の調整。track.vox は車体が小さいので丸ごと拡大する（ユーザー指定）。
  // scale は縦・横・高さを同じ倍率で広げる。広げた分は voxSize にも反映するので、
  // 接地影も当たり判定も一緒に追随する。
  // lamps は灯火の並び。TRUCK_LAMPS の座標は scale 適用後のモデルで実測している。
  const VOX_MODEL_TWEAKS = new Map([
    ['track.vox', { scale: 1.4, lamps: 'truck' }],
  ]);
  function applyVoxModelTweaks(url, mesh) {
    const file = decodeURIComponent(String(url).split('?')[0].split('/').pop() || '').toLowerCase();
    const tweak = VOX_MODEL_TWEAKS.get(file);
    // clone される前の1体だけを直す。以降の clone はこの形を受け継ぐ。
    if (!tweak || !mesh?.geometry) return mesh;
    if (tweak.lamps) mesh.userData.lampLayout = tweak.lamps;
    if (tweak.scale) {
      // 原点(車体の底面・中心)を基準に拡大するので、接地したまま大きくなる。
      mesh.geometry.scale(tweak.scale, tweak.scale, tweak.scale);
      const vox = mesh.userData.voxSize;
      if (vox) { vox.x *= tweak.scale; vox.y *= tweak.scale; vox.z *= tweak.scale; }
    }
    return mesh;
  }

  async function loadCpuCars(urls) {
    const nonPlayerUrls = urls.filter((url) => {
      const file = decodeURIComponent(String(url).split('?')[0].split('/').pop() || '').toLowerCase();
      return !RESERVED_VOX_FILES.has(file);
    });
    return (await Promise.all(nonPlayerUrls.map(async (url) => {
      try {
        return { url, mesh: applyVoxModelTweaks(url, await VOX.load(url, { scale: VOXEL_SCALE })) };
      } catch (error) {
        console.warn(`CPU car skipped because it could not be loaded: ${url}`, error);
        return null;
      }
    }))).filter(Boolean);
  }

  function scatterTrees(meshes, rnd) {
    // Instancing keeps draw calls low, but one huge InstancedMesh defeats
    // frustum culling — so the forest is split into sectors around the loop.
    const SECTORS = 12;
    const cityLists = meshes.map(() => []);
    const sectorLists = [];
    for (let i = 0; i < SECTORS; i++) sectorLists.push(meshes.map(() => []));

    function tryPlace(lists, x, z, roadMargin, spacing) {
      if (onAnyRoad(x, z, roadMargin)) return false;
      for (const o of obstacles) {
        const rr = o.r + spacing;
        if ((o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < rr * rr) return false;
      }
      const meshIndex = Math.floor(rnd() * meshes.length);
      const s = 0.75 + rnd() * 0.6;
      lists[meshIndex].push({ x, z, s, rot: rnd() * Math.PI * 2 });
      obstacles.push({ x, z, r: 0.9 * s });
      return true;
    }

    // 建物のある四角区画は樹木を少なくし、建物から十分に離す。
    let placed = 0, attempts = 0;
    while (placed < 16 && attempts++ < 6000) {
      const x = -310 + rnd() * 620;
      const z = (rnd() * 2 - 1) * 310;
      if (tryPlace(cityLists, x, z, 4, 7)) placed++;
    }

    // 森林コース沿いは tree01 / tree02 だけを配置。
    placed = 0; attempts = 0;
    while (placed < 756 && attempts++ < 84000) {
      const pointIndex = Math.floor(rnd() * forestLoop.length);
      const p = forestLoop[pointIndex];
      const prev = forestLoop[(pointIndex + forestLoop.length - 1) % forestLoop.length];
      const next = forestLoop[(pointIndex + 1) % forestLoop.length];
      const tangentX = next.x - prev.x;
      const tangentZ = next.z - prev.z;
      const tangentLength = Math.hypot(tangentX, tangentZ) || 1;
      const tx = tangentX / tangentLength;
      const tz = tangentZ / tangentLength;
      const nx = -tz;
      const nz = tx;
      const side = rnd() < 0.5 ? -1 : 1;
      // 道路中心から9～27m。二乗分布で道路に近い側へ集中させる。
      const roadDistance = 9 + rnd() * rnd() * 18;
      const alongRoad = (rnd() * 2 - 1) * 10;
      const x = p.x + nx * side * roadDistance + tx * alongRoad;
      const z = p.z + nz * side * roadDistance + tz * alongRoad;
      if (x < 300 || x > BOUND_X_MAX || Math.abs(z) > BOUND_Z) continue;
      const sector = Math.floor(((Math.atan2(z - FOREST_C.z, x - FOREST_C.x) + Math.PI) / (Math.PI * 2)) * SECTORS) % SECTORS;
      if (tryPlace(sectorLists[sector], x, z, 2.5, 1.25)) placed++;
    }

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    function buildInstanced(mesh, list) {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, p.rot);
        m4.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(p.s, p.s, p.s));
        inst.setMatrixAt(i, m4);
      });
      inst.computeBoundingSphere();
      inst.castShadow = true;
      inst.receiveShadow = true;
      scene.add(inst);
    }
    meshes.forEach((mesh, t) => {
      buildInstanced(mesh, cityLists[t]);
      for (const lists of sectorLists) buildInstanced(mesh, lists[t]);
    });
  }

  function placeTreesOnSurface(treeMesh, config, rnd) {
    if (!config.enabled) return 0;
    if (!treeSurfaceMeshes.length) {
      console.warn(`[Map Warning] ${MAP_CONFIG.treeSurfaceMaterial} tree surface was not found in ${MAP_GLTF}.`);
      return 0;
    }
    const triangles = [];
    let totalArea = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const ab = new THREE.Vector3(), ac = new THREE.Vector3(), normal = new THREE.Vector3();
    for (const mesh of treeSurfaceMeshes) {
      mesh.updateWorldMatrix(true, false);
      const geometry = mesh.geometry;
      const position = geometry.attributes.position;
      const index = geometry.index;
      const count = index ? index.count / 3 : position.count / 3;
      const vertex = (triangle, corner) => index ? index.getX(triangle * 3 + corner) : triangle * 3 + corner;
      for (let i = 0; i < count; i++) {
        a.fromBufferAttribute(position, vertex(i, 0)).applyMatrix4(mesh.matrixWorld);
        b.fromBufferAttribute(position, vertex(i, 1)).applyMatrix4(mesh.matrixWorld);
        c.fromBufferAttribute(position, vertex(i, 2)).applyMatrix4(mesh.matrixWorld);
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        normal.crossVectors(ab, ac).normalize();
        const slope = THREE.MathUtils.radToDeg(Math.acos(clamp(Math.abs(normal.y), 0, 1)));
        const area = new THREE.Triangle(a, b, c).getArea();
        if (area < 0.02 || slope > config.maxSlopeDegrees) continue;
        totalArea += area;
        triangles.push({ a: a.clone(), b: b.clone(), c: c.clone(), end: totalArea });
      }
    }
    if (!triangles.length || !totalArea) return 0;

    const target = Math.min(config.maxCount, Math.max(0, Math.round(totalArea * config.density)));
    document.body.dataset.mapTreeSurfaceArea = totalArea.toFixed(3);
    document.body.dataset.mapTreeTarget = String(target);
    document.body.dataset.mapTreeTriangleCount = String(triangles.length);
    const points = [];
    const buckets = new Map();
    const cellSize = config.minDistance;
    const bucketKey = (x, z) => `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
    const isNearTree = (x, z) => {
      const cx = Math.floor(x / cellSize), cz = Math.floor(z / cellSize);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        for (const point of buckets.get(`${cx + dx},${cz + dz}`) || []) {
          if ((point.x - x) ** 2 + (point.z - z) ** 2 < config.minDistance ** 2) return true;
        }
      }
      return false;
    };
    const roadTooClose = (x, y, z) => {
      if (config.roadClearance <= 0) return false;
      const samples = [[0, 0]];
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        samples.push([Math.cos(angle) * config.roadClearance, Math.sin(angle) * config.roadClearance]);
      }
      return samples.some(([dx, dz]) => {
        const roadY = getRoadHeightAt(x + dx, z + dz);
        return roadY !== null && Math.abs(roadY - y) < 2.5;
      });
    };
    for (let attempt = 0; points.length < target && attempt < target * 30 + 100; attempt++) {
      const areaPick = rnd() * totalArea;
      let low = 0, high = triangles.length - 1;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (triangles[mid].end < areaPick) low = mid + 1; else high = mid;
      }
      const triangle = triangles[low];
      let r1 = rnd(), r2 = rnd();
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const x = triangle.a.x + (triangle.b.x - triangle.a.x) * r1 + (triangle.c.x - triangle.a.x) * r2;
      const y = triangle.a.y + (triangle.b.y - triangle.a.y) * r1 + (triangle.c.y - triangle.a.y) * r2;
      const z = triangle.a.z + (triangle.b.z - triangle.a.z) * r1 + (triangle.c.z - triangle.a.z) * r2;
      if (mapSpawn && Math.hypot(x - mapSpawn.x, z - mapSpawn.z) < config.spawnExclusionRadius) {
        mapDebugStats.treeCandidatesExcluded++; continue;
      }
      if (roadTooClose(x, y, z)) {
        mapDebugStats.treesExcludedByRoad++; continue;
      }
      if (isNearTree(x, z)) { mapDebugStats.treeCandidatesExcluded++; continue; }
      const point = {
        x, y, z,
        scale: config.scaleMin + rnd() * (config.scaleMax - config.scaleMin),
        rotation: rnd() * Math.PI * 2,
      };
      points.push(point);
      const key = bucketKey(x, z);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(point);
    }
    document.body.dataset.mapTreeCandidatesExcluded = String(mapDebugStats.treeCandidatesExcluded);
    document.body.dataset.mapTreesExcludedByRoad = String(mapDebugStats.treesExcludedByRoad);
    if (!points.length) return 0;
    const instances = new THREE.InstancedMesh(treeMesh.geometry, treeMesh.material, points.length);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    points.forEach((point, i) => {
      quaternion.setFromAxisAngle(up, point.rotation);
      matrix.compose(
        new THREE.Vector3(point.x, point.y, point.z),
        quaternion,
        new THREE.Vector3(point.scale, point.scale, point.scale)
      );
      instances.setMatrixAt(i, matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
    instances.castShadow = true;
    scene.add(instances);
    mapDebugStats.treesPlaced = points.length;
    return points.length;
  }

  // Waypoints for a rectangular circuit over the grid, shifted into the
  // left lane of each leg (left-hand traffic).
  function rectLoop(xa, xb, za, zb, cw) {
    const cs = cw
      ? [[xa, za], [xb, za], [xb, zb], [xa, zb]]
      : [[xa, za], [xa, zb], [xb, zb], [xb, za]];
    const wps = [];
    for (let i = 0; i < 4; i++) {
      const p = cs[i], prev = cs[(i + 3) % 4], next = cs[(i + 1) % 4];
      const din = { x: Math.sign(p[0] - prev[0]), z: Math.sign(p[1] - prev[1]) };
      const dout = { x: Math.sign(next[0] - p[0]), z: Math.sign(next[1] - p[1]) };
      const leftIn = { x: din.z, z: -din.x };
      const leftOut = { x: dout.z, z: -dout.x };
      const vLeft = din.x === 0 ? leftIn : leftOut;   // left of the vertical leg
      const hLeft = din.x === 0 ? leftOut : leftIn;   // left of the horizontal leg
      wps.push({ x: p[0] + vLeft.x * LANE_OFF, z: p[1] + hLeft.z * LANE_OFF });
    }
    return wps;
  }

  // Converter exports (CAD/city scans) often arrive as thousands of tiny
  // meshes — merge them per material so the GPU sees a handful of draws.
  function markBrightestSequenceMaterial(root) {
    const materials = new Set();
    root.traverse((object) => {
      if (!object.isMesh) return;
      const list = Array.isArray(object.material) ? object.material : [object.material];
      list.forEach((material) => {
        if (material?.color && material.name) materials.add(material);
      });
    });
    const grayscale = [...materials].filter((material) => {
      const { r, g, b } = material.color;
      return Math.max(r, g, b) - Math.min(r, g, b) < 0.035;
    });
    if (!grayscale.length) return [];
    const brightness = (material) =>
      (material.color.r + material.color.g + material.color.b) / 3;
    const maximum = Math.max(...grayscale.map(brightness));
    const centerLineMaterials = grayscale.filter((material) =>
      Math.abs(brightness(material) - maximum) < 1e-5);
    centerLineMaterials.forEach((material) => {
      material.userData = material.userData || {};
      material.userData.sequenceCenterLine = true;
    });
    return centerLineMaterials.map((material) => material.name || '(unnamed)');
  }

  // 道路の帯だけ横(x)に広げる(ルート66)。形を区間の座標に焼き込んでから、中央線から half m の中は k 倍、
  // その外は大きさを変えずに広げた分だけ外へずらす。道に沿った向き(z)と高さ(y)は変えない。
  function stretchRoadLaterally(root, { center, half, k }) {
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), meshes = [];
    root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) {
      const g = m.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) { const d = pos.getX(i) - center, a = Math.abs(d); pos.setX(i, center + (a <= half ? d * k : Math.sign(d) * (a + (k - 1) * half))); }
      pos.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
      m.geometry = g; m.removeFromParent(); root.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    }
    root.updateMatrixWorld(true);
  }

  // 区間の中の建物だけ大きくする(box の中にまるごと入る形を、pivot を足もとの中心に factor 倍)。地面の材質(ground)は変えない
  // 区間の中の建物だけ大きくする: box の中にまるごと入る三角形を、pivot(足もと)を中心に factor 倍。地面に敷いた三角形は変えない
  // (同じ材質の形が区間全体にまたがっていることがあるので、形ごとではなく三角形ごとに見る。電線のように外へのびる三角形はそのまま)
  function scaleSegmentObjects(root, { box: [x0, z0, x1, z1], pivot: [px, pz], factor: f }) {
    let n = 0;
    root.updateMatrixWorld(true);
    const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1) continue;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(o.matrixWorld);
      const pos = g.getAttribute('position'), inside = (k) => { const x = pos.getX(k), z = pos.getZ(k); return x >= x0 && x <= x1 && z >= z0 && z <= z1; };
      // 地面に平たく敷いた三角形(3 点とも高さ 2cm 以下)は変えない(屋根などは地面と同じ材質でも大きくする)
      const groundTri = new Uint8Array(pos.count / 3);
      for (let t = 0; t < pos.count / 3; t++) if (Math.max(pos.getY(t * 3), pos.getY(t * 3 + 1), pos.getY(t * 3 + 2)) <= 0.02) groundTri[t] = 1;
      let hit = 0;
      for (let t = 0; t < pos.count / 3; t++) {
        if (groundTri[t] || !inside(t * 3) || !inside(t * 3 + 1) || !inside(t * 3 + 2)) continue;
        for (let k = t * 3; k < t * 3 + 3; k++) pos.setXYZ(k, px + (pos.getX(k) - px) * f, pos.getY(k) * f, pz + (pos.getZ(k) - pz) * f);
        hit++;
      }
      if (!hit) continue;
      pos.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
      o.geometry = g; o.removeFromParent(); root.add(o); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); n += hit;
    }
    root.updateMatrixWorld(true);
    document.body.dataset.segmentObjectsScaled = String(n);
  }

  function mergeMapMeshes(root) {
    const groups = new Map();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      g.applyMatrix4(o.matrixWorld);
      const key = o.material.uuid + '|' + Object.keys(g.attributes).sort().join(',');
      if (!groups.has(key)) groups.set(key, { mat: o.material, list: [] });
      groups.get(key).list.push(g);
    });
    const merged = new THREE.Group();
    merged.name = root.name;
    for (const { mat, list } of groups.values()) {
      const geo = mergeGeometries(list, false);
      if (!geo) continue;
      mat.side = THREE.DoubleSide;      // converted models often have flipped faces
      merged.add(new THREE.Mesh(geo, mat));
    }
    return merged;
  }

  // 連結GLBの内部端に残る、Z方向へ直交した薄い垂直な終端面だけを除去する。
  // 上向きの道路・草地面は残るため、重ねた区間の見た目と走行支持は途切れない。
  function removeSequenceEndCaps(root, capPlanesZ, bandMeters = 0.12) {
    if (!capPlanesZ.length || !(MAP_CONFIG.scale > 0)) return 0;
    const bandLocal = bandMeters / MAP_CONFIG.scale;
    // 終端の板だけを選ぶための実寸条件。木の幹などの細い垂直面は残す。
    const maximumEndCapDepthLocal = 0.45 / MAP_CONFIG.scale;
    const minimumEndCapWidthLocal = 1.25 / MAP_CONFIG.scale;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const normal = new THREE.Vector3();
    let removedTriangles = 0;
    root.traverse((object) => {
      if (!object.isMesh) return;
      const geometry = object.geometry;
      const position = geometry?.attributes?.position;
      if (!position) return;
      const sourceIndex = geometry.index;
      const elementCount = sourceIndex ? sourceIndex.count : position.count;
      const vertexIndex = (offset) => sourceIndex ? sourceIndex.getX(offset) : offset;
      const keptIndices = [];
      let removedFromMesh = 0;
      for (let offset = 0; offset + 2 < elementCount; offset += 3) {
        const indexA = vertexIndex(offset);
        const indexB = vertexIndex(offset + 1);
        const indexC = vertexIndex(offset + 2);
        a.fromBufferAttribute(position, indexA);
        b.fromBufferAttribute(position, indexB);
        c.fromBufferAttribute(position, indexC);
        const minZ = Math.min(a.z, b.z, c.z);
        const maxZ = Math.max(a.z, b.z, c.z);
        const minX = Math.min(a.x, b.x, c.x);
        const maxX = Math.max(a.x, b.x, c.x);
        const centerZ = (a.z + b.z + c.z) / 3;
        const closeToCap = capPlanesZ.some((capZ) =>
          Math.abs(centerZ - capZ) <= bandLocal
        );
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        normal.crossVectors(ab, ac).normalize();
        const transverseVerticalFace =
          maxZ - minZ <= maximumEndCapDepthLocal
          && maxX - minX >= minimumEndCapWidthLocal
          && Math.abs(normal.y) <= 0.35;
        if (closeToCap && transverseVerticalFace) {
          removedTriangles++;
          removedFromMesh++;
          continue;
        }
        keptIndices.push(indexA, indexB, indexC);
      }
      if (!removedFromMesh) return;
      geometry.setIndex(keptIndices);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    });
    document.body.dataset.mapSequenceEndCapTrianglesRemoved =
      String(removedTriangles);
    return removedTriangles;
  }

  // 森林区間の接合線を、前後の実地表から採取した材質・高さで細かく橋渡しする。
  // GLB端のサブピクセル空隙を隠すと同時に、車輪レイが必ず支持面を拾えるようにする。
  function buildForestSeamBridges() {
    if (COURSE_KEY !== 'forest' || !mapSequenceSeamZs.length || !mapBounds) return 0;
    const sampleStepX = 1;
    // GLBの地表端は外形端から僅かに内側なので、継ぎ目を中心に広めに支持する。
    const internalHalfBridgeZ = 1.6;
    const loopHalfBridgeZ = 4;
    const groups = new Map();
    const surfaceAt = (x, z) => getMapSurfacesAt(x, z)[0] ?? null;
    const previewSurfaceAt = (x, z) => {
      if (!sequenceLoopPreviewSurfaceMeshes.length) return null;
      rayOrigin.set(x, mapRayTop, z);
      groundCaster.set(rayOrigin, DOWN);
      groundCaster.far = Math.max(20, mapRayTop - mapRayBottom + 20);
      return groundCaster.intersectObjects(sequenceLoopPreviewSurfaceMeshes, true)
        .find((candidate) => {
          if (!candidate.face) return false;
          wallNormal.copy(candidate.face.normal)
            .transformDirection(candidate.object.matrixWorld);
          return Math.abs(wallNormal.y) > 0.55;
        }) ?? null;
    };
    const groupFor = (hit) => {
      const sourceMaterial = Array.isArray(hit.object.material)
        ? hit.object.material[0]
        : hit.object.material;
      if (!sourceMaterial) return null;
      const flags = {
        road: roadMeshes.includes(hit.object),
        nonWall: nonWallMeshes.includes(hit.object),
        sand: sandMeshes.includes(hit.object),
      };
      const key = `${sourceMaterial.uuid}|${flags.road}|${flags.nonWall}|${flags.sand}`;
      if (!groups.has(key)) {
        groups.set(key, {
          material: sourceMaterial,
          flags,
          positions: [],
          uvs: [],
          indices: [],
        });
      }
      return groups.get(key);
    };
    const seamEntries = [
      ...mapSequenceSeamZs.map((z) => ({ z, loop: false, mainOnHighZ: true })),
      ...mapSequenceLoopSeamZs.map((z, index) => ({
        z,
        loop: true,
        // 配列先頭はコース終端（低Z）、末尾はコース始端（高Z）。
        mainOnHighZ: index === 0,
      })),
    ];
    for (const seam of seamEntries) {
      const seamZ = seam.z;
      const halfBridgeZ = seam.loop ? loopHalfBridgeZ : internalHalfBridgeZ;
      const zBefore = seamZ + halfBridgeZ;
      const zAfter = seamZ - halfBridgeZ;
      const highSurfaceAt = seam.loop && !seam.mainOnHighZ
        ? previewSurfaceAt
        : surfaceAt;
      const lowSurfaceAt = seam.loop && seam.mainOnHighZ
        ? previewSurfaceAt
        : surfaceAt;
      for (let x0 = mapBounds.min.x; x0 < mapBounds.max.x; x0 += sampleStepX) {
        const x1 = Math.min(mapBounds.max.x, x0 + sampleStepX);
        const centerX = (x0 + x1) * 0.5;
        const beforeCenter = highSurfaceAt(centerX, zBefore);
        const afterCenter = lowSurfaceAt(centerX, zAfter);
        if (!beforeCenter && !afterCenter) continue;
        // ループ用プレビューではなく、本体側のマテリアルを補助面へ使う。
        const source = seam.loop
          ? (seam.mainOnHighZ ? beforeCenter : afterCenter)
            ?? beforeCenter ?? afterCenter
          : beforeCenter ?? afterCenter;
        const group = groupFor(source);
        if (!group) continue;
        const before0 = highSurfaceAt(x0, zBefore) ?? beforeCenter ?? afterCenter;
        const before1 = highSurfaceAt(x1, zBefore) ?? beforeCenter ?? afterCenter;
        const after0 = lowSurfaceAt(x0, zAfter) ?? afterCenter ?? beforeCenter;
        const after1 = lowSurfaceAt(x1, zAfter) ?? afterCenter ?? beforeCenter;
        if (Math.abs(
          (beforeCenter ?? afterCenter).point.y
          - (afterCenter ?? beforeCenter).point.y
        ) > 3) continue;
        const uvAt = (hit, x, z) => hit?.uv
          ? [hit.uv.x, hit.uv.y]
          : [x * 0.08, z * 0.08];
        const uvBefore0 = uvAt(before0, x0, zBefore);
        const uvBefore1 = uvAt(before1, x1, zBefore);
        const uvAfter1 = uvAt(after1, x1, zAfter);
        const uvAfter0 = uvAt(after0, x0, zAfter);
        const base = group.positions.length / 3;
        group.positions.push(
          x0, before0.point.y, zBefore,
          x1, before1.point.y, zBefore,
          x1, after1.point.y, zAfter,
          x0, after0.point.y, zAfter
        );
        group.uvs.push(
          ...uvBefore0,
          ...uvBefore1,
          ...uvAfter1,
          ...uvAfter0
        );
        group.indices.push(
          base, base + 1, base + 2,
          base, base + 2, base + 3
        );
      }
    }
    let bridgeMeshCount = 0;
    let bridgeTriangleCount = 0;
    for (const group of groups.values()) {
      if (!group.indices.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(group.positions, 3)
      );
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(group.uvs, 2));
      geometry.setIndex(group.indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const material = group.material.clone();
      material.vertexColors = false;
      material.side = THREE.DoubleSide;
      // 元地表と同じUVを使い、僅かに手前へ描画して残った空色の隙間を覆う。
      material.polygonOffset = true;
      material.polygonOffsetFactor = -0.35;
      material.polygonOffsetUnits = -0.35;
      const bridge = new THREE.Mesh(geometry, material);
      bridge.name = 'forest_seam_bridge';
      bridge.castShadow = false;
      bridge.receiveShadow = false;
      scene.add(bridge);
      mapSurfaceMeshes.push(bridge);
      car2DrivableMeshes.push(bridge);
      if (group.flags.road) roadMeshes.push(bridge);
      if (group.flags.nonWall) nonWallMeshes.push(bridge);
      if (group.flags.sand) sandMeshes.push(bridge);
      bridgeMeshCount++;
      bridgeTriangleCount += group.indices.length / 3;
    }
    document.body.dataset.mapForestSeamBridgeMeshCount = String(bridgeMeshCount);
    document.body.dataset.mapForestSeamBridgeTriangleCount =
      String(bridgeTriangleCount);
    document.body.dataset.mapForestSeamBridgeRenderMode =
      'wide-textured-support';
    document.body.dataset.mapForestLoopSeamBridgeCount =
      String(mapSequenceLoopSeamZs.length);
    return bridgeMeshCount;
  }

  function addMapEdgeOutlines(root, excludedMaterialNames) {
    if (!MAP_CONFIG.edgeOutlines) return 0;
    const targets = [];
    root.traverse((object) => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const names = materials.map((material) => (material?.name || '').trim().toUpperCase());
      if (names.some((name) => excludedMaterialNames.has(name))) return;
      targets.push(object);
    });
    const outlineMaterial = new THREE.LineBasicMaterial({
      color: MAP_CONFIG.edgeOutlineColor,
      transparent: true,
      opacity: MAP_CONFIG.edgeOutlineOpacity,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    let segmentCount = 0;
    for (const mesh of targets) {
      const geometry = new THREE.EdgesGeometry(
        mesh.geometry,
        MAP_CONFIG.edgeOutlineThresholdDegrees
      );
      segmentCount += geometry.attributes.position?.count / 2 || 0;
      const outline = new THREE.LineSegments(geometry, outlineMaterial);
      outline.name = `${mesh.name || 'map'}_outline`;
      outline.renderOrder = 2;
      outline.frustumCulled = mesh.frustumCulled;
      outline.raycast = () => {}; // 描画線を路面・壁の物理判定へ混ぜない。
      mesh.add(outline);
    }
    return segmentCount;
  }

  function addNonGroundWhiteGlow(root) {
    root.updateMatrixWorld(true);
    const sourceMeshes = [];
    root.traverse((object) => {
      if (object.isMesh && !object.userData.mapWhiteGlow) sourceMeshes.push(object);
    });
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    let glowFaces = 0;

    for (const mesh of sourceMeshes) {
      const geometry = mesh.geometry;
      const position = geometry?.attributes?.position;
      if (!position) continue;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const whiteMaterial = materials.map((material) => {
        const color = material?.color;
        return Boolean(color
          && Math.min(color.r, color.g, color.b) > 0.88
          && Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b) < 0.08);
      });
      if (!whiteMaterial.some(Boolean)) continue;

      const index = geometry.index;
      const elementCount = index ? index.count : position.count;
      const groups = geometry.groups.length
        ? geometry.groups
        : [{ start: 0, count: elementCount, materialIndex: 0 }];
      const glowIndices = [];
      const vertexIndex = (offset) => index ? index.getX(offset) : offset;

      for (const group of groups) {
        if (!whiteMaterial[group.materialIndex ?? 0]) continue;
        const end = Math.min(group.start + group.count, elementCount);
        for (let offset = group.start; offset + 2 < end; offset += 3) {
          const ia = vertexIndex(offset);
          const ib = vertexIndex(offset + 1);
          const ic = vertexIndex(offset + 2);
          a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
          b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
          c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
          ab.subVectors(b, a);
          ac.subVectors(c, a);
          const normalY = ab.cross(ac).normalize().y;
          // 上向きの白面=白線・白い路面・屋上は発光させない。
          // 垂直面=ビル窓、下向き面=トンネル照明だけを発光対象にする。
          if (normalY >= 0.55) continue;
          glowIndices.push(ia, ib, ic);
        }
      }
      if (!glowIndices.length) continue;

      const glowGeometry = geometry.clone();
      glowGeometry.clearGroups();
      glowGeometry.setIndex(glowIndices);
      const glow = new THREE.Mesh(
        glowGeometry,
        new THREE.MeshBasicMaterial({
          color: 0xfff6d8,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          side: THREE.DoubleSide,
        })
      );
      glow.name = `${mesh.name || 'map'}_night_white_glow`;
      glow.visible = nightMode;
      glow.renderOrder = 3;
      glow.userData.mapWhiteGlow = true;
      glow.raycast = () => {};
      mesh.add(glow);
      mapWhiteGlowMeshes.push(glow);
      glowFaces += glowIndices.length / 3;
    }
    document.body.dataset.mapWhiteGlowFaces = String(glowFaces);
    document.body.dataset.mapWhiteGlowMeshes = String(mapWhiteGlowMeshes.length);
  }

  // 縦ループで「1周ぶん」として扱う距離。ユーザー車がループ地点で飛ぶ量そのもの。
  // 地図のコピーもこの間隔で置く。バウンディングボックスの奥行きで置くと、
  // 自車が飛ぶ量と食い違って、ループのたびに道路に対して数十mずれてしまう。
  // setupMapLoopPortal が作る値と一致させること。
  function verticalLoopPeriodZ(bounds) {
    if (CAR2_MODE) return TOKYO_LOOP_EDGE_Z + TOKYO_LOOP_ENTRY_Z;
    const inset = Math.max(0.5, Math.min(2, (bounds.max.z - bounds.min.z) * 0.002));
    return bounds.max.z - inset - bounds.min.z;
  }

  function addVerticalMapLoopCopies(root, bounds) {
    document.body.dataset.mapVisualLoopCopies = '0';
    if (MAP_CONFIG.loopMode !== 'vertical') return;
    const spanZ = verticalLoopPeriodZ(bounds);
    if (!(spanZ > 0)) return;
    for (const direction of [-1, 1]) {
      const visualCopy = root.clone(true);
      visualCopy.position.z += spanZ * direction;
      visualCopy.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = false;
        if (object.userData.mapWhiteGlow) mapWhiteGlowMeshes.push(object);
      });
      scene.add(visualCopy);
      car2VisualWraps.push(visualCopy);
    }
    // CPU車を「一番近い地図コピー」へ描くのにも使う間隔。
    car2VisualLoopSpanZ = spanZ;
    document.body.dataset.mapVisualLoopCopies = String(car2VisualWraps.length);
    document.body.dataset.mapVisualLoopSpanZ = spanZ.toFixed(3);
  }

  function addSequenceLoopPreviews(layout) {
    if (!layout) return;
    sequenceLoopPreviewSurfaceMeshes.length = 0;
    const previewSurfaceNames = new Set([
      MAP_CONFIG.roadMaterial,
      ...(MAP_CONFIG.roadMaterialAliases ?? []),
      ...(MAP_CONFIG.drivableMaterialAliases ?? []),
      ...(MAP_CONFIG.nonWallMaterialAliases ?? []),
      ...(MAP_CONFIG.sandMaterialAliases ?? []),
    ].filter(Boolean).map((name) => name.trim().toUpperCase()));
    const addPreview = (template, localZ, name) => {
      const previewMap = template.clone(true);
      previewMap.position.z += localZ;
      const previewWrap = new THREE.Group();
      previewWrap.name = name;
      previewWrap.add(previewMap);
      previewWrap.scale.setScalar(MAP_CONFIG.scale);
      previewWrap.rotation.y = MAP_CONFIG.rotationY;
      previewWrap.position.set(
        MAP_CONFIG.positionOffsetX,
        MAP_CONFIG.positionOffsetY,
        MAP_CONFIG.positionOffsetZ
      );
      previewWrap.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = false;
        object.receiveShadow = true;
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        const isPreviewSurface = materials.some((material) =>
          previewSurfaceNames.has((material?.name ?? '').trim().toUpperCase())
        );
        if (isPreviewSurface) {
          // 通常衝突配列には加えず、ループ接続面の生成時だけ実高さ・UVを読む。
          sequenceLoopPreviewSurfaceMeshes.push(object);
        } else {
          object.raycast = () => {};
        }
      });
      scene.add(previewWrap);
      car2VisualWraps.push(previewWrap);
    };

    // 最終区間の先へ先頭区間、先頭区間の手前へ最終区間を表示して、
    // 一周境界でも道路が視覚的に途切れないようにする。
    addPreview(
      layout.firstTemplate,
      layout.sequenceEndZ - layout.firstBounds.max.z,
      'sea_sequence_next_preview'
    );
    addPreview(
      layout.lastTemplate,
      -layout.lastBounds.min.z,
      'sea_sequence_previous_preview'
    );
    document.body.dataset.mapVisualLoopCopies = String(car2VisualWraps.length);
  }

  // ルート66(driving_us_s)の元ゲームと同じ規則で、緑・青緑系の草や苔の装飾と
  // マゼンタ系の補助面を非表示にする(取り除くと以後の処理対象にもならない)。
  function hideVegetationMeshes(root) {
    const hidden = [];
    root.traverse((object) => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const hide = materials.some((material) => {
        const c = material?.color;
        if (!c) return false;
        const magenta = c.r > 0.6 && c.g < 0.35 && c.b > 0.5;
        const vegetation = c.r < 0.78 && Math.max(c.g, c.b) > c.r + 0.06;
        return magenta || vegetation;
      });
      if (hide) hidden.push(object);
    });
    for (const object of hidden) object.removeFromParent();
    document.body.dataset.mapHiddenVegetationMeshes = String(
      Number(document.body.dataset.mapHiddenVegetationMeshes || 0) + hidden.length
    );
  }

  async function loadGltfMap(url) {
    // 読込式マップの接続軸は元モデルY（ゲーム内Z）のみ。
    // X方向の左右には複製マップを一切生成しない。
    document.body.dataset.mapConnectionAxis = 'source-y/game-z-only';
    document.body.dataset.mapHorizontalCopyCount = '0';
    const sourceUrls = Array.isArray(MAP_CONFIG.segmentFiles) && MAP_CONFIG.segmentFiles.length
      ? MAP_CONFIG.segmentFiles
      : [url];
    let map;
    let originalBox;
    let sequenceLayout = null;
    try {
      if (TOUGE_COURSE) {
        if (OSAKA_COURSE) scene.fog = new THREE.Fog(0x000000, 650, 1250);   // 大阪: 夜の霞(1.25km 先は見えない。色は空に合わせて applyWeatherSky が決める)
        const lake = COURSE_KEY === 'harunako' ? await import('./harunako.js?v=grade9') : null;
        gunmaCourse = OSAKA_COURSE ? buildOsakaMap(await (await fetch(MAP_CONFIG.courseData)).json(), { real: !!realLook })
          : FUJI_COURSE ? buildFujiMap(await (await fetch(MAP_CONFIG.courseData)).json(),
          MAP_CONFIG.landcoverImage ? await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = MAP_CONFIG.landcoverImage; }) : null)
          : AKAGI_COURSE ? buildAkagiMap(await (await fetch(MAP_CONFIG.courseData)).json(), { akagi: COURSE_KEY === 'akagi', real: COURSE_KEY === 'akagi' || TOUGE_REAL, lake })
          : DESERT_COURSE ? buildRoute66Map() : COURSE_KEY === 'moor' ? buildMoorMap(GUNMA_SEED)
          : NEO_COURSE ? buildOriginalMap() : buildGunmaMap(GUNMA_SEED);
        if (lake) {
          const {walkingMode} = await import('./wakkanai-android.js?v=12');
          const walk = lake.lakeWalk(gunmaCourse);
          pedestrian = walkingMode(scene,walk,player,AUDIO,{maxZoom:WIDE_ZOOM_COURSE?4000:28});
          const {visitors} = await import("./harunako-visitors.js?v=3");
          updateVisitors = visitors(gunmaCourse,walk);
        } else if (COURSE_KEY === 'akagi' || COURSE_KEY === 'haruna') {   // 赤城山・榛名山: 車を降りて歩ける
          const [{ walkingMode }, { akagiWalk }] = await Promise.all([import('./wakkanai-android.js?v=12'), import('./akagi-walk.js?v=2')]);
          pedestrian = walkingMode(scene, akagiWalk(gunmaCourse), player, AUDIO, { maxZoom: WIDE_ZOOM_COURSE ? 4000 : 28 });
        } else if (DESERT_COURSE) {   // ルート66: 車を降りて歩ける
          const [{ walkingMode }, { route66Walk }] = await Promise.all([import('./wakkanai-android.js?v=12'), import('./route66-walk.js?v=1')]);
          pedestrian = walkingMode(scene, route66Walk(gunmaCourse), player, AUDIO, { maxZoom: WIDE_ZOOM_COURSE ? 4000 : 28 });
        }
        map = gunmaCourse.group;
        gunmaCourse.setFarShade?.(clamp((Math.max(weatherTopHsl.l, weatherHorizonHsl.l) - 0.45) / (0.894 - 0.45), 0, 1));   // 今の空の明るさに合わせる
        if (AKAGI_COURSE && MAP_CONFIG.starts) {
          const selected = MAP_CONFIG.starts.find((v) => v.key === pageQuery.get('start')) || MAP_CONFIG.starts[0];
          const isHimeyuri = selected.key === 'himeyuri';
          const isUphill = !!selected.reverse;   // のぼりのスタート(道を逆向きに走る)
          // 姫百合側は駐車場ポリゴンを基準にしない。指定された道路センターライン座標を基準にする。
          // 指定点(-1515.9, 1735.17)に最も近いコース中心線の点を求め、その地点の接線で進行方向を決める。
          const anchor = isHimeyuri ? { x: -1515.9, z: 1735.17 } : selected.anchor ?? null;   // anchor: この点にいちばん近い道の点から始める   // 指示で塗った所(赤、2026-11-27)
          let index = selected.routeEnd === 'goal' ? gunmaCourse.goal : gunmaCourse.start;
          if (anchor) {
            let bestDistance = Infinity;
            for (let i = 0; i < gunmaCourse.route.length; i++) {
              const r = gunmaCourse.route[i];
              const d = (r.x - anchor.x) ** 2 + (r.z - anchor.z) ** 2;
              if (d < bestDistance) { bestDistance = d; index = i; }
            }
          }
          const p = gunmaCourse.route[index];
          // route は観光案内所→姫百合。姫百合発進は逆向き(index - 1)で上り方向。
          const q = gunmaCourse.route[isUphill ? Math.max(0, index - 1) : Math.min(gunmaCourse.route.length - 1, index + 1)];
          const dx = q.x - p.x, dz = q.z - p.z;
          const heading = Math.atan2(dx, dz);
          // 指定座標は最近傍の道路センターラインを探すためだけに使う。
          // 実際の発進基準点は必ずセンターライン上の route[index] に置く。
          // 姫百合発進は上り方向の左車線中央へ。道路メッシュと同じ法線方向に1.8mずらす。
          // spawnOffsetRight(車両 heading 基準)には依存せず、道路中心線の法線で直接配置する。
          const laneNormal = gunmaCourse.tangents[index];
          // 大阪: いちばん右の車線のまん中(利用者の指示)。車線の幅 3.5m
          const osakaRight = OSAKA_COURSE ? (Math.floor((gunmaCourse.lanes?.[index] ?? 2) + 0.3) / 2 - 0.5) * 3.5 : null;
          const spawnOff = osakaRight ?? (isUphill ? -1.8 : 1.2);
          MAP_CONFIG.spawnReferenceX = selected.pos ? selected.pos.x : p.x + laneNormal.x * spawnOff;   // pos: 指定の点にそのまま置く(向きは道にそわせる)
          MAP_CONFIG.spawnReferenceZ = selected.pos ? selected.pos.z : p.z + laneNormal.z * spawnOff;
          MAP_CONFIG.spawnOffsetRight = 0;
          // route[index].y は路面高の検索基準値。実際の発進Yは、
          // 車線オフセット後のX/Zで道路メッシュをレイキャストして取得する。
          MAP_CONFIG.spawnSurfaceY = p.y;
          MAP_CONFIG.spawnHeading = Math.atan2(Math.sin(heading), Math.cos(heading));
          MAP_CONFIG.spawnExactReference = true;
          MAP_CONFIG.startKey = selected.key;
        }
        originalBox = new THREE.Box3().setFromObject(map);
        document.body.dataset.gunmaSeed = String(GUNMA_SEED);
        document.body.dataset.mapConnectionAxis = 'procedural-closed-loop';
      } else if (MAP_CONFIG.surfaceData) {
        // 湘南: 元地図の GLB は読み込まず、現在の形状から作った地表で街を構築する。
        map = new THREE.Group(); map.name = COURSE_KEY + "-native-root";
        originalBox = new THREE.Box3();
        document.body.dataset.mapSource = 'native-surfaces';
      } else if (sourceUrls.length === 1) {
        const revision = MAP_CONFIG.assetRevision;
        const separator = url.includes('?') ? '&' : '?';
        const loadUrl = revision ? `${url}${separator}v=${revision}` : url;
        const gltf = await new GLTFLoader().loadAsync(loadUrl);
        map = gltf.scene;
        map.updateMatrixWorld(true);
        originalBox = new THREE.Box3().setFromObject(map);
      } else {
        // 同じ素材マップが順番内で複数回使われるため、ファイルは一度だけ読み込み、
        // シーンを複製して配置する。
        const uniqueUrls = [...new Set(sourceUrls)];
        const sequenceAssetRevision =
          MAP_CONFIG.assetRevision ?? DEFAULT_SEQUENCE_MAP_ASSET_REVISION;
        const loaded = await Promise.all(uniqueUrls.map(async (sourceUrl) => {
          const separator = sourceUrl.includes('?') ? '&' : '?';
          const gltf = await new GLTFLoader().loadAsync(
            `${sourceUrl}${separator}v=${sequenceAssetRevision}`
          );
          let template = gltf.scene;
          template.updateMatrixWorld(true);
          const centerLineMaterials = MAP_CONFIG.cpuCenterLineMode === 'brightestGrayPerSegment'
            ? markBrightestSequenceMaterial(template)
            : [];
          if (MAP_CONFIG.hideVegetationMeshes) hideVegetationMeshes(template);
          let count = 0;
          template.traverse((object) => { if (object.isMesh) count++; });
          if (count > 200) template = mergeMapMeshes(template);
          if (MAP_CONFIG.roadLateralStretch) stretchRoadLaterally(template, MAP_CONFIG.roadLateralStretch);
          for (const [key, sc] of Object.entries(MAP_CONFIG.segmentObjectScales ?? {})) if (sourceUrl.includes(key)) scaleSegmentObjects(template, sc);
          template.userData.sequenceCenterLineMaterials = centerLineMaterials;
          const sourceScale = MAP_CONFIG.segmentScaleOverrides?.[sourceUrl] ?? 1;
          template.scale.multiplyScalar(sourceScale);
          const planarScale = MAP_CONFIG.segmentPlanarScaleOverrides?.[sourceUrl] ?? 1;
          template.scale.x *= planarScale;
          template.scale.z *= planarScale;
          template.userData.sequenceScaleX = sourceScale * planarScale;
          template.userData.sequenceScaleY = sourceScale;
          template.userData.sequenceScaleZ = sourceScale * planarScale;
          template.updateMatrixWorld(true);
          return [sourceUrl, template];
        }));
        for (const [sourceUrl, referenceUrl] of Object.entries(
          MAP_CONFIG.segmentSizeReferences ?? {}
        )) {
          const sourceTemplate = loaded.find(([url]) => url === sourceUrl)?.[1];
          const referenceTemplate = loaded.find(([url]) => url === referenceUrl)?.[1];
          if (!sourceTemplate || !referenceTemplate) continue;
          const sourceSize = new THREE.Box3()
            .setFromObject(sourceTemplate)
            .getSize(new THREE.Vector3());
          const referenceSize = new THREE.Box3()
            .setFromObject(referenceTemplate)
            .getSize(new THREE.Vector3());
          const factorX = referenceSize.x / sourceSize.x;
          const factorY = referenceSize.y / sourceSize.y;
          const factorZ = referenceSize.z / sourceSize.z;
          sourceTemplate.scale.x *= factorX;
          sourceTemplate.scale.y *= factorY;
          sourceTemplate.scale.z *= factorZ;
          sourceTemplate.userData.sequenceScaleX *= factorX;
          sourceTemplate.userData.sequenceScaleY *= factorY;
          sourceTemplate.userData.sequenceScaleZ *= factorZ;
          sourceTemplate.updateMatrixWorld(true);
        }
        if (MAP_CONFIG.sequenceAnchorX === 'min' && loaded.length) {
          const referenceBounds = new THREE.Box3().setFromObject(loaded[0][1]);
          const referenceSeaEdgeX = referenceBounds.min.x;
          for (const [, template] of loaded) {
            const bounds = new THREE.Box3().setFromObject(template);
            template.position.x += referenceSeaEdgeX - bounds.min.x;
            template.updateMatrixWorld(true);
          }
          document.body.dataset.mapSequenceAnchorSide = `${COURSE_KEY}-min-x`;
          document.body.dataset.mapSequenceAnchorX = referenceSeaEdgeX.toFixed(3);
          document.body.dataset.mapSegmentAnchorsX = loaded.map(([sourceUrl, template]) => {
            const bounds = new THREE.Box3().setFromObject(template);
            return `${sourceUrl}:${bounds.min.x.toFixed(3)}`;
          }).join('|');
        }
        document.body.dataset.mapSegmentSourceSizes = loaded.map(([sourceUrl, template]) => {
          const bounds = new THREE.Box3().setFromObject(template);
          const size = bounds.getSize(new THREE.Vector3());
          return `${sourceUrl}:${size.x.toFixed(3)},${size.y.toFixed(3)},${size.z.toFixed(3)}`;
        }).join('|');
        const sourceRoadNames = new Set([
          MAP_CONFIG.roadMaterial,
          ...MAP_CONFIG.roadMaterialAliases,
        ].map((name) => name.trim().toUpperCase()));
        const boundsForMaterials = (root, materialNames) => {
          const bounds = new THREE.Box3();
          root.updateMatrixWorld(true);
          root.traverse((object) => {
            if (!object.isMesh) return;
            const materials = Array.isArray(object.material)
              ? object.material
              : [object.material];
            if (materials.some((material) =>
              materialNames.has((material?.name ?? '').trim().toUpperCase())
            )) {
              bounds.expandByObject(object);
            }
          });
          return bounds;
        };
        document.body.dataset.mapSegmentSourceRoadSizes = loaded.map(([sourceUrl, template]) => {
          const bounds = boundsForMaterials(template, sourceRoadNames);
          const size = bounds.isEmpty() ? new THREE.Vector3() : bounds.getSize(new THREE.Vector3());
          return `${sourceUrl}:${size.x.toFixed(3)},${size.y.toFixed(3)},${size.z.toFixed(3)}`;
        }).join('|');
        const templates = new Map(loaded);
        const sequenceGroup = new THREE.Group();
        sequenceGroup.name = `${COURSE_KEY}_sequence`;
        const placements = [];
        let cursorZ = 0;
        const connectByRoad = MAP_CONFIG.sequenceConnectByRoad === true;
        const sequenceOverlapLocal =
          connectByRoad
            ? 0
            : (MAP_CONFIG.sequenceOverlapMeters ?? 0) / MAP_CONFIG.scale;

        sourceUrls.forEach((sourceUrl, index) => {
          const segment = templates.get(sourceUrl).clone(true);
          segment.name = `${COURSE_KEY}_segment_${String(index).padStart(2, '0')}_${sourceUrl}`;
          segment.updateMatrixWorld(true);
          const sourceBounds = new THREE.Box3().setFromObject(segment);
          const sourceConnectionBounds = connectByRoad
            ? boundsForMaterials(segment, sourceRoadNames)
            : sourceBounds;
          // SketchUpの元Y最小端はゲームZ最大端、元Y最大端はゲームZ最小端。
          // 森林地帯は木の枝を含む外形ではなく、道路材質の端同士を直接合わせる。
          const targetStartZ = index === 0 ? cursorZ : cursorZ + sequenceOverlapLocal;
          segment.position.z += targetStartZ - sourceConnectionBounds.max.z;
          sequenceGroup.add(segment);
          sequenceGroup.updateMatrixWorld(true);
          const placedBounds = new THREE.Box3().setFromObject(segment);
          const placedConnectionBounds = connectByRoad
            ? boundsForMaterials(segment, sourceRoadNames)
            : placedBounds;
          placements.push({
            index,
            file: sourceUrl,
            startZ: placedConnectionBounds.max.z,
            endZ: placedConnectionBounds.min.z,
            spanZ: placedConnectionBounds.max.z - placedConnectionBounds.min.z,
            scaleX: segment.userData.sequenceScaleX ?? 1,
            scaleY: segment.userData.sequenceScaleY ?? 1,
            scaleZ: segment.userData.sequenceScaleZ ?? 1,
          });
          cursorZ = placedConnectionBounds.min.z;
        });

        map = sequenceGroup;
        map.updateMatrixWorld(true);
        originalBox = new THREE.Box3().setFromObject(map);
        const firstTemplate = templates.get(sourceUrls[0]).clone(true);
        const lastTemplate = templates.get(sourceUrls[sourceUrls.length - 1]).clone(true);
        firstTemplate.updateMatrixWorld(true);
        lastTemplate.updateMatrixWorld(true);
        const firstBounds = connectByRoad
          ? boundsForMaterials(firstTemplate, sourceRoadNames)
          : new THREE.Box3().setFromObject(firstTemplate);
        const lastBounds = connectByRoad
          ? boundsForMaterials(lastTemplate, sourceRoadNames)
          : new THREE.Box3().setFromObject(lastTemplate);
        sequenceLayout = {
          placements,
          sequenceEndZ: cursorZ,
          centerLineMaterials: uniqueUrls.map((sourceUrl) => ({
            file: sourceUrl,
            materials: templates.get(sourceUrl).userData.sequenceCenterLineMaterials ?? [],
          })),
          firstTemplate,
          lastTemplate,
          firstBounds,
          lastBounds,
          overlapLocal: sequenceOverlapLocal,
          connectByRoad,
        };
        document.body.dataset.mapSequenceConnection =
          connectByRoad
            ? 'road-max-z-to-next-road-min-z'
            : 'source-y-max-to-next-source-y-min';
      }
    } catch (error) {
      console.error(`[Map Warning] Map file could not be loaded: ${sourceUrls.join(', ')}`, error);
      throw error;
    }
    map.updateMatrixWorld(true);

    const normalizeMaterialName = (material) => (material && material.name || '').trim().toUpperCase();
    const roadNames = new Set([
      MAP_CONFIG.roadMaterial,
      ...MAP_CONFIG.roadMaterialAliases,
    ].map((name) => name.trim().toUpperCase()));
    const drivableNames = new Set([
      ...roadNames,
      ...MAP_CONFIG.drivableMaterialAliases,
    ].map((name) => name.trim().toUpperCase()));
    const wallNames = new Set(
      (MAP_CONFIG.wallMaterialAliases ?? []).map((name) => name.trim().toUpperCase())
    );
    const nonWallNames = new Set(
      (MAP_CONFIG.nonWallMaterialAliases ?? []).map((name) => name.trim().toUpperCase())
    );
    const sandNames = new Set(
      (MAP_CONFIG.sandMaterialAliases ?? []).map((name) => name.trim().toUpperCase())
    );
    const blockedSurfaceNames = new Set(
      (MAP_CONFIG.blockedSurfaceMaterialAliases ?? [])
        .map((name) => name.trim().toUpperCase())
    );
    const treeNames = new Set([
      MAP_CONFIG.treeSurfaceMaterial,
      ...MAP_CONFIG.treeSurfaceMaterialAliases,
    ].map((name) => name.trim().toUpperCase()));
    let meshCount = 0;
    map.traverse((object) => {
      if (!object.isMesh) return;
      meshCount++;
      if (!DEBUG_MAP || sourceUrls.length > 1) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const bounds = new THREE.Box3().setFromObject(object);
      for (const material of materials) {
        const name = normalizeMaterialName(material);
        const usage = name === MAP_CONFIG.roadMaterial ? 'ROAD'
          : name === MAP_CONFIG.treeSurfaceMaterial ? 'TREE_SURFACE'
            : roadNames.has(name) ? 'ROAD_ALIAS'
              : wallNames.has(name) ? 'WALL'
                : nonWallNames.has(name) ? 'NON_WALL_SURFACE'
                  : sandNames.has(name) ? 'SAND_SURFACE'
                    : blockedSurfaceNames.has(name) ? 'BLOCKED_SURFACE'
                  : treeNames.has(name) ? 'TREE_SURFACE_ALIAS' : 'OTHER';
        console.info('[Map Material]', {
          map: url,
          mesh: object.name || '(unnamed)',
          material: material && material.name || '(none)',
          materialCount: materials.length,
          baseColor: material && material.color ? `#${material.color.getHexString()}` : null,
          vertexColors: Boolean(material && material.vertexColors),
          boundingBox: { min: bounds.min.toArray(), max: bounds.max.toArray() },
          isM08: roadNames.has(name),
          isF08: treeNames.has(name),
          usage,
        });
      }
    });
    if (meshCount > 200 || sourceUrls.length > 1) map = mergeMapMeshes(map);
    if (COURSE_KEY === 'forest' && sequenceLayout) {
      const internalCapPlanes = [];
      for (let index = 0; index + 1 < sequenceLayout.placements.length; index++) {
        const previousEndZ = sequenceLayout.placements[index].endZ;
        const nextStartZ = sequenceLayout.placements[index + 1].startZ;
        internalCapPlanes.push(
          previousEndZ,
          nextStartZ,
          (previousEndZ + nextStartZ) * 0.5
        );
      }
      internalCapPlanes.push(
        sequenceLayout.placements[0].startZ,
        sequenceLayout.placements[sequenceLayout.placements.length - 1].endZ
      );
      removeSequenceEndCaps(map, internalCapPlanes, 5.0);
    }

    const wrap = new THREE.Group();
    wrap.add(map);
    wrap.scale.setScalar(MAP_CONFIG.scale);
    wrap.rotation.y = MAP_CONFIG.rotationY;
    wrap.position.set(
      MAP_CONFIG.positionOffsetX,
      MAP_CONFIG.positionOffsetY,
      MAP_CONFIG.positionOffsetZ
    );
    scene.add(wrap);
    wrap.updateMatrixWorld(true);
    if (MAP_CONFIG.centerMapXZ) {
      const centeredBox = new THREE.Box3().setFromObject(wrap);
      const centeredAt = centeredBox.getCenter(new THREE.Vector3());
      wrap.position.x -= centeredAt.x;
      wrap.position.z -= centeredAt.z;
      wrap.updateMatrixWorld(true);
    }
    mapRoot = wrap;
    roadMeshes = [];
    wallMeshes = [];
    nonWallMeshes = [];
    sandMeshes = [];
    blockedSurfaceMeshes = [];
    mapWallCollisionCount = 0;
    document.body.dataset.mapWallCollisionCount = '0';
    mapSurfaceMeshes = [];
    car2DrivableMeshes = [];
    treeSurfaceMeshes = [];

    const out = { spawn: null, loops: {} };
    wrap.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = MAP_CONFIG.renderShadows !== false;
        object.receiveShadow = MAP_CONFIG.renderShadows !== false;
        mapSurfaceMeshes.push(object);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const names = materials.map(normalizeMaterialName);
        if (names.some((name) => roadNames.has(name))) roadMeshes.push(object);
        if (names.some((name) => wallNames.has(name))) wallMeshes.push(object);
        if (names.some((name) => nonWallNames.has(name))) nonWallMeshes.push(object);
        if (names.some((name) => sandNames.has(name))) sandMeshes.push(object);
        if (names.some((name) => blockedSurfaceNames.has(name))) {
          blockedSurfaceMeshes.push(object);
        }
        if (names.some((name) => drivableNames.has(name))) car2DrivableMeshes.push(object);
        if (names.some((name) => treeNames.has(name))) treeSurfaceMeshes.push(object);
      }
      const name = object.name || '';
      if (object.isMesh && name.startsWith('col_')) {
        const b = new THREE.Box3().setFromObject(object);
        const cc = b.getCenter(new THREE.Vector3());
        const sz = b.getSize(new THREE.Vector3());
        obstacles.push({ x: cc.x, z: cc.z, r: Math.max(0.5, (sz.x + sz.z) / 4) });
      }
      if (name === 'spawn') out.spawn = object;
      const m = name.match(/^wp_(.+)_(\d+)$/);
      if (m) {
        (out.loops[m[1]] = out.loops[m[1]] || []).push({ i: +m[2], p: object.getWorldPosition(new THREE.Vector3()) });
      }
    });
    const wallA = new THREE.Vector3();
    const wallB = new THREE.Vector3();
    const wallC = new THREE.Vector3();
    const wallAB = new THREE.Vector3();
    const wallAC = new THREE.Vector3();
    const countVerticalFaces = (meshes) => {
      let count = 0;
      for (const mesh of meshes) {
        mesh.updateWorldMatrix(true, false);
        const position = mesh.geometry?.attributes?.position;
        if (!position) continue;
        const index = mesh.geometry.index;
        const elementCount = index ? index.count : position.count;
        const vertexIndex = (offset) => index ? index.getX(offset) : offset;
        for (let offset = 0; offset + 2 < elementCount; offset += 3) {
          wallA.fromBufferAttribute(position, vertexIndex(offset)).applyMatrix4(mesh.matrixWorld);
          wallB.fromBufferAttribute(position, vertexIndex(offset + 1)).applyMatrix4(mesh.matrixWorld);
          wallC.fromBufferAttribute(position, vertexIndex(offset + 2)).applyMatrix4(mesh.matrixWorld);
          wallAB.subVectors(wallB, wallA);
          wallAC.subVectors(wallC, wallA);
          if (Math.abs(wallAB.cross(wallAC).normalize().y) <= 0.08) count++;
        }
      }
      return count;
    };
    const wallVerticalFaceCount = countVerticalFaces(wallMeshes);
    const collisionMeshes = mapSurfaceMeshes.filter((mesh) =>
      !roadMeshes.includes(mesh) && !nonWallMeshes.includes(mesh));
    const collisionVerticalFaceCount = countVerticalFaces(collisionMeshes);
    // 東京駅: 建物に色と窓、路面・地面に色を付ける(形と当たり判定はそのまま)。
    if (TOKYOEKI_COURSE) {
      tokyoEkiCity = WAKKANAI_COURSE
        ? await (await import('./wakkanai.js?v=20270101-hill1')).buildWakkanai(wrap, MAP_CONFIG, {
            hemi, sun, top: weatherTopColor, horizon: weatherHorizonColor, dusk: weatherDuskLevel, tapeTown, audio: AUDIO,
          })
        : OSM_COURSE ? decorateOsmCity(wrap, MAP_CONFIG.cityData, MAP_CONFIG.landmarkData, MAP_CONFIG.bridgeData, MAP_CONFIG.terrainData, MAP_CONFIG.surfaceData, MAP_CONFIG.spawnReferenceX !== undefined ? [MAP_CONFIG.spawnReferenceX, MAP_CONFIG.spawnReferenceZ] : null) : decorateTokyoEki(wrap);
      window.__osmCity = tokyoEkiCity;
      if (COURSE_KEY === 'nihonbashi') tokyoEkiCity.ready?.then(async () => {
        const city = tokyoEkiCity, still = city.shadowCasters; tokyoLife = await (await import('./tokyo-life.js?v=25')).tokyoLife(scene, city, { mobile: IS_MOBILE });
        city.traffic = tokyoLife; city.shadowCasters = (focus, radius) => [...still(focus, radius), ...tokyoLife.casters.filter((o) => o.count > 0)];
        const { quickDown } = await import('./down-ray.js?v=3'); window.__quickDown = car2DrivableMeshes.filter((o) => quickDown(o));   // 路面の高さ調べを速く
        const [{ walkingMode }, { tokyoWalk }] = await Promise.all([import('./wakkanai-android.js?v=12'), import('./tokyo-walk.js?v=1')]); pedestrian = walkingMode(scene, tokyoWalk(city, tokyoLife, window.__quickDown), player, AUDIO, { maxZoom: 4000 }); syncHelp();   // H: 車を降りて歩く
      }).catch((e) => console.warn('[tokyo-life]', e));
      if(WAKKANAI_COURSE){
        const {redLoop}=await import('./wakkanai-loop.js?v=3');
        wakLoop=redLoop(tokyoEkiCity.roadAxes);
        const {walkingMode}=await import('./wakkanai-android.js?v=12');
        pedestrian=walkingMode(scene,tokyoEkiCity,player,AUDIO,{maxZoom:4000,wide:true});
      }
      // 従来の街は見えない支持面を使う。湘南は表示用の実メッシュを直接使う。
      for (const list of [mapSurfaceMeshes, nonWallMeshes, car2DrivableMeshes, roadMeshes, wallMeshes, sandMeshes, blockedSurfaceMeshes, treeSurfaceMeshes]) list.length = 0;
      if (!MAP_CONFIG.surfaceData) {
        const flatSize = OSM_COURSE ? 6400 : 2400;
        const flat = new THREE.Mesh(new THREE.PlaneGeometry(flatSize, flatSize).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ name: 'M06_Steel_Smoke', visible: false, side: THREE.DoubleSide }));
        if (OSM_COURSE) flat.position.set(0, 0, 0); else flat.position.set(50, 0, 20);
        wrap.add(flat); flat.updateMatrixWorld(true);
        mapSurfaceMeshes.push(flat); car2DrivableMeshes.push(flat); roadMeshes.push(flat);
      }
      // 湘南の地表は表示しているメッシュ自体を支持面にする。
      tokyoEkiCity.onTerrain?.((ms) => {
        for (const m of ms) { m.updateMatrixWorld(true); mapSurfaceMeshes.push(m); car2DrivableMeshes.push(m); roadMeshes.push(m); }
        mapRayTop = Math.max(mapRayTop, 90);   // 島の上(最高 約60m)まで下向きの光線が届くように
      });
      if (MAP_CONFIG.surfaceData) {
        await tokyoEkiCity.ready;
        wrap.updateMatrixWorld(true);
        originalBox.setFromObject(wrap);
      }
    }

    car2RoadMeshes = roadMeshes;
    const edgeSegmentCount = addMapEdgeOutlines(wrap, roadNames);
    if (MAP_CONFIG.mapWhiteGlow !== false) {
      addNonGroundWhiteGlow(wrap);
    } else {
      document.body.dataset.mapWhiteGlowFaces = '0';
      document.body.dataset.mapWhiteGlowMeshes = '0';
    }
    document.body.dataset.mapEdgeSegments = String(edgeSegmentCount);
    document.body.dataset.mapDrivableMeshCount = String(car2DrivableMeshes.length);
    document.body.dataset.mapWallMeshCount = String(wallMeshes.length);
    document.body.dataset.mapNonWallMeshCount = String(nonWallMeshes.length);
    document.body.dataset.mapWallVerticalFaceCount = String(wallVerticalFaceCount);
    document.body.dataset.mapCollisionMeshCount = String(collisionMeshes.length);
    document.body.dataset.mapCollisionVerticalFaceCount =
      String(collisionVerticalFaceCount);
    const materialSummary = (meshes) => [...new Set(meshes.flatMap((mesh) => {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      return materials.map((material) =>
        `${material?.name || '(none)'}:${material?.color ? `#${material.color.getHexString()}` : 'none'}`
      );
    }))].join(',');
    document.body.dataset.mapRoadMaterials = materialSummary(roadMeshes);
    document.body.dataset.mapWallMaterials = materialSummary(wallMeshes);
    document.body.dataset.mapNonWallMaterials = materialSummary(nonWallMeshes);
    document.body.dataset.mapSandMaterials = materialSummary(sandMeshes);
    document.body.dataset.mapBlockedSurfaceMaterials = materialSummary(blockedSurfaceMeshes);
    document.body.dataset.mapSandMeshCount = String(sandMeshes.length);
    document.body.dataset.mapBlockedSurfaceMeshCount = String(blockedSurfaceMeshes.length);
    document.body.dataset.mapAllMaterials = materialSummary(mapSurfaceMeshes);
    const materialBounds = new Map();
    for (const mesh of mapSurfaceMeshes) {
      const bounds = new THREE.Box3().setFromObject(mesh);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const name = material?.name || '(none)';
        if (!materialBounds.has(name)) materialBounds.set(name, new THREE.Box3());
        materialBounds.get(name).union(bounds);
      }
    }
    document.body.dataset.mapMaterialBounds = [...materialBounds.entries()]
      .map(([name, bounds]) => [
        name,
        bounds.min.x.toFixed(3),
        bounds.max.x.toFixed(3),
        bounds.min.y.toFixed(3),
        bounds.max.y.toFixed(3),
        bounds.min.z.toFixed(3),
        bounds.max.z.toFixed(3),
      ].join(':'))
      .join('|');
    if (!roadMeshes.length) console.warn(`[Map Warning] ${MAP_CONFIG.roadMaterial} road material was not found in ${url}.`);
    if (MAP_CONFIG.treePlacement.enabled && !treeSurfaceMeshes.length) {
      console.warn(`[Map Warning] ${MAP_CONFIG.treeSurfaceMaterial} tree surface was not found in ${url}.`);
    }
    if (DEBUG_MAP) {
      for (const mesh of roadMeshes) {
        const overlay = new THREE.Mesh(
          mesh.geometry,
          new THREE.MeshBasicMaterial({
            color: 0xff2030,
            wireframe: true,
            transparent: true,
            opacity: 0.8,
            depthTest: false,
          })
        );
        overlay.renderOrder = 100;
        mesh.add(overlay);
      }
    }

    const fin = new THREE.Box3();
    if (MAP_CONFIG.surfaceData) {
      for (const mesh of mapSurfaceMeshes) fin.expandByObject(mesh);
      originalBox.copy(fin);
    } else fin.setFromObject(wrap);
    mapBounds = fin.clone();
    const roadBounds = new THREE.Box3();
    for (const mesh of roadMeshes) roadBounds.expandByObject(mesh);
    mapRoadBounds = roadBounds.clone();
    mapRayTop = fin.max.y + 10;
    if (MAP_CONFIG.terrainData) mapRayTop = Math.max(mapRayTop, 90);   // 江の島の地形
    mapRayBottom = fin.min.y - 10;
    BOUND_X_MIN = fin.min.x - 5;
    BOUND_X_MAX = fin.max.x + 5;
    BOUND_Z = Math.max(Math.abs(fin.min.z), Math.abs(fin.max.z)) + 5;
    // 嵐が丘の草原は地図(道路)の外まで続く。走れる範囲を地面全体に広げる。
    if (GRID_GROUND_COURSE && gunmaCourse?.gridBounds) {
      const ground = gunmaCourse.gridBounds;
      BOUND_X_MIN = ground.minX;
      BOUND_X_MAX = ground.maxX;
      BOUND_Z = Math.max(Math.abs(ground.minZ), Math.abs(ground.maxZ));
    }
    document.body.dataset.mapBoundsX = `${fin.min.x.toFixed(3)},${fin.max.x.toFixed(3)}`;
    document.body.dataset.mapBoundsZ = `${fin.min.z.toFixed(3)},${fin.max.z.toFixed(3)}`;
    document.body.dataset.mapRoadBoundsX = roadBounds.isEmpty()
      ? 'empty'
      : `${roadBounds.min.x.toFixed(3)},${roadBounds.max.x.toFixed(3)}`;
    document.body.dataset.mapRoadBoundsZ = roadBounds.isEmpty()
      ? 'empty'
      : `${roadBounds.min.z.toFixed(3)},${roadBounds.max.z.toFixed(3)}`;
    addVerticalMapLoopCopies(wrap, fin);
    addSequenceLoopPreviews(sequenceLayout);
    if (sequenceLayout) {
      mapSequenceSeamZs = sequenceLayout.placements.slice(0, -1)
        .map((segment) => (
          segment.endZ + sequenceLayout.overlapLocal * 0.5
        ) * MAP_CONFIG.scale + MAP_CONFIG.positionOffsetZ);
      mapSequenceLoopSeamZs = [
        sequenceLayout.sequenceEndZ * MAP_CONFIG.scale + MAP_CONFIG.positionOffsetZ,
        sequenceLayout.placements[0].startZ * MAP_CONFIG.scale
          + MAP_CONFIG.positionOffsetZ,
      ];
      document.body.dataset.mapSegmentCount = String(sequenceLayout.placements.length);
      document.body.dataset.mapSegmentFiles = sourceUrls.join(',');
      document.body.dataset.mapSegmentSpansZ = sequenceLayout.placements
        .map((segment) => segment.spanZ.toFixed(3))
        .join(',');
      document.body.dataset.mapSegmentAppliedScales = sequenceLayout.placements
        .map((segment) => (MAP_CONFIG.scale * segment.scaleZ).toFixed(12))
        .join(',');
      document.body.dataset.mapSegmentAppliedHeightScales = sequenceLayout.placements
        .map((segment) => (MAP_CONFIG.scale * segment.scaleY).toFixed(12))
        .join(',');
      document.body.dataset.mapSegmentAppliedXScales = sequenceLayout.placements
        .map((segment) => (MAP_CONFIG.scale * segment.scaleX).toFixed(12))
        .join(',');
      document.body.dataset.mapSegmentAppliedZScales = sequenceLayout.placements
        .map((segment) => (MAP_CONFIG.scale * segment.scaleZ).toFixed(12))
        .join(',');
      document.body.dataset.mapSequenceEndZ = (sequenceLayout.sequenceEndZ * MAP_CONFIG.scale
        + MAP_CONFIG.positionOffsetZ).toFixed(3);
      document.body.dataset.mapSequenceOverlapMeters =
        String(MAP_CONFIG.sequenceOverlapMeters ?? 0);
      document.body.dataset.mapSequenceSeamZs =
        mapSequenceSeamZs.map((value) => value.toFixed(3)).join(',');
      document.body.dataset.mapSequenceLoopSeamZs =
        mapSequenceLoopSeamZs.map((value) => value.toFixed(3)).join(',');
      document.body.dataset.mapSequenceCenterLineMaterials =
        sequenceLayout.centerLineMaterials
          .map((entry) => `${entry.file}:${entry.materials.join('+')}`)
          .join(',');
      if (MAP_CONFIG.sequenceSeamBridges === false) {
        document.body.dataset.mapForestSeamBridgeRenderMode =
          'disabled-exact-road-edge-connection';
        document.body.dataset.mapForestSeamBridgeMeshCount = '0';
      } else {
        buildForestSeamBridges();
      }
    }
    console.info('[Map Load]', {
      course: MAP_CONFIG.label,
      file: sourceUrls.length > 1 ? sourceUrls : url,
      scale: MAP_CONFIG.scale,
      origin: [0, 0, 0],
      originalBoundingBox: { min: originalBox.min.toArray(), max: originalBox.max.toArray() },
      scaledBoundingBox: { min: fin.min.toArray(), max: fin.max.toArray() },
      roadMeshCount: roadMeshes.length,
      treeSurfaceMeshCount: treeSurfaceMeshes.length,
      estimatedRoadWidth: '設定値は通常二車線幅 7〜8m を目標にした初期値',
    });
    return out;
  }

  function findMapSpawn() {
    const spawnHeading = MAP_CONFIG.spawnHeading + MAP_CONFIG.spawnHeadingOffset;
    const applySpawnXZOffsets = (baseX, baseZ, heading) => ({
      x: baseX + MAP_CONFIG.spawnOffsetX + Math.cos(heading) * MAP_CONFIG.spawnOffsetRight,
      z: baseZ + MAP_CONFIG.spawnOffsetZ - Math.sin(heading) * MAP_CONFIG.spawnOffsetRight,
    });
    if (!roadMeshes.length) {
      console.warn('[Map Spawn] No road surface found near map origin.');
      const fallbackPosition = applySpawnXZOffsets(0, 0, spawnHeading);
      return {
        x: fallbackPosition.x,
        // 道路メッシュ検出に失敗しても、赤城山の指定スタート標高を使って空中スポーンを避ける。
        y: (Number.isFinite(MAP_CONFIG.spawnSurfaceY)
          ? MAP_CONFIG.spawnSurfaceY
          : MAP_CONFIG.positionOffsetY)
          + MAP_CONFIG.spawnOffsetY + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset,
        z: fallbackPosition.z,
        heading: spawnHeading,
        distance: null,
        fallback: true,
      };
    }
    const referenceX = MAP_CONFIG.spawnReference === 'minCorner' && mapBounds
      ? mapBounds.min.x
      : MAP_CONFIG.spawnReference === 'fixed' ? MAP_CONFIG.spawnReferenceX : 0;
    const referenceZ = MAP_CONFIG.spawnReference === 'minCorner' && mapBounds
      ? mapBounds.min.z
      : MAP_CONFIG.spawnReference === 'fixed' ? MAP_CONFIG.spawnReferenceZ : 0;
    if (MAP_CONFIG.spawnExactReference) {
      const exactPosition = applySpawnXZOffsets(referenceX, referenceZ, spawnHeading);
      const referenceSurfaceY = Number.isFinite(MAP_CONFIG.spawnSurfaceY)
        ? MAP_CONFIG.spawnSurfaceY
        : MAP_CONFIG.positionOffsetY;
      const roadY = MAP_CONFIG.spawnSurfaceMode === 'topDrivable'
        ? getTopDrivableHeightAt(exactPosition.x, exactPosition.z)
        : MAP_CONFIG.spawnSurfaceMode === 'mapSurface'
          ? (getMapSurfacesAt(exactPosition.x, exactPosition.z)[0]?.point.y ?? null)
          : MAP_CONFIG.spawnSurfaceMode === 'roadSurface'
            ? getRoadHeightNear(exactPosition.x, exactPosition.z, referenceSurfaceY)
            : getRoadHeightAt(exactPosition.x, exactPosition.z);
      // 路面レイキャストを優先。routeのYはレイキャスト不能時だけ使い、
      // 地形メッシュの別レイヤーを拾って車体が埋まる/浮くのを防ぐ。
      const surfaceY = roadY ?? referenceSurfaceY;
      return {
        x: exactPosition.x,
        y: surfaceY + MAP_CONFIG.spawnOffsetY + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset,
        z: exactPosition.z,
        heading: spawnHeading,
        distance: 0,
        fallback: false,
      };
    }
    let nearest = null;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const closestSegment = (start, end) => {
      const dx = end.x - start.x, dz = end.z - start.z;
      const t = clamp(((referenceX - start.x) * dx + (referenceZ - start.z) * dz)
        / (dx * dx + dz * dz || 1), 0, 1);
      return new THREE.Vector3(
        start.x + dx * t,
        start.y + (end.y - start.y) * t,
        start.z + dz * t
      );
    };
    const closestTriangle = (va, vb, vc) => {
      const v0x = vb.x - va.x, v0z = vb.z - va.z;
      const v1x = vc.x - va.x, v1z = vc.z - va.z;
      const v2x = referenceX - va.x, v2z = referenceZ - va.z;
      const d00 = v0x * v0x + v0z * v0z;
      const d01 = v0x * v1x + v0z * v1z;
      const d11 = v1x * v1x + v1z * v1z;
      const d20 = v2x * v0x + v2z * v0z;
      const d21 = v2x * v1x + v2z * v1z;
      const denominator = d00 * d11 - d01 * d01;
      if (Math.abs(denominator) > 1e-12) {
        const v = (d11 * d20 - d01 * d21) / denominator;
        const w = (d00 * d21 - d01 * d20) / denominator;
        const u = 1 - v - w;
        if (u >= 0 && v >= 0 && w >= 0) {
          return new THREE.Vector3(referenceX, va.y * u + vb.y * v + vc.y * w, referenceZ);
        }
      }
      return [
        closestSegment(va, vb),
        closestSegment(vb, vc),
        closestSegment(vc, va),
      ].sort((left, right) =>
        (left.x - referenceX) ** 2 + (left.z - referenceZ) ** 2
        - (right.x - referenceX) ** 2 - (right.z - referenceZ) ** 2)[0];
    };
    for (const mesh of roadMeshes) {
      mesh.updateWorldMatrix(true, false);
      const geometry = mesh.geometry;
      const position = geometry.attributes.position;
      const index = geometry.index;
      const count = index ? index.count / 3 : position.count / 3;
      const vertex = (triangle, corner) => index ? index.getX(triangle * 3 + corner) : triangle * 3 + corner;
      for (let i = 0; i < count; i++) {
        a.fromBufferAttribute(position, vertex(i, 0)).applyMatrix4(mesh.matrixWorld);
        b.fromBufferAttribute(position, vertex(i, 1)).applyMatrix4(mesh.matrixWorld);
        c.fromBufferAttribute(position, vertex(i, 2)).applyMatrix4(mesh.matrixWorld);
        const surfaceNormal = new THREE.Vector3()
          .crossVectors(
            new THREE.Vector3().subVectors(b, a),
            new THREE.Vector3().subVectors(c, a)
          )
          .normalize();
        if (Math.abs(surfaceNormal.y) < 0.55) continue;
        const point = closestTriangle(a, b, c);
        const distance = Math.hypot(point.x - referenceX, point.z - referenceZ);
        if (!nearest || distance < nearest.distance) {
          nearest = { x: point.x, y: point.y, z: point.z, distance };
        }
      }
    }
    if (!nearest || nearest.distance > MAP_CONFIG.spawnSearchRadius) {
      console.warn('[Map Spawn] No road surface found near map origin.');
      const fallbackPosition = applySpawnXZOffsets(0, 0, spawnHeading);
      return {
        x: fallbackPosition.x,
        y: MAP_CONFIG.positionOffsetY + MAP_CONFIG.spawnOffsetY,
        z: fallbackPosition.z,
        heading: spawnHeading,
        distance: null,
        fallback: true,
      };
    }

    const nearby = [];
    const directionRadius = Math.min(8, Math.max(4, MAP_CONFIG.spawnSearchRadius * 0.4));
    for (let dz = -directionRadius; dz <= directionRadius; dz += 1.5) {
      for (let dx = -directionRadius; dx <= directionRadius; dx += 1.5) {
        if (dx * dx + dz * dz > directionRadius * directionRadius) continue;
        const y = getRoadHeightAt(nearest.x + dx, nearest.z + dz);
        if (y !== null && Math.abs(y - nearest.y) < 2.5) nearby.push({ x: dx, z: dz });
      }
    }
    let heading = MAP_CONFIG.spawnHeading;
    if (MAP_CONFIG.spawnDirectionMode === 'auto' && nearby.length >= 6) {
      const meanX = nearby.reduce((sum, point) => sum + point.x, 0) / nearby.length;
      const meanZ = nearby.reduce((sum, point) => sum + point.z, 0) / nearby.length;
      let xx = 0, zz = 0, xz = 0;
      for (const point of nearby) {
        const x = point.x - meanX, z = point.z - meanZ;
        xx += x * x; zz += z * z; xz += x * z;
      }
      const axisAngleFromX = 0.5 * Math.atan2(2 * xz, xx - zz);
      const directionX = Math.cos(axisAngleFromX);
      const directionZ = Math.sin(axisAngleFromX);
      heading = Math.atan2(directionX, directionZ);
    }
    // 原点からの最近点は道路の縁になりやすいため、推定接線に直交する方向を
    // 横断サンプリングし、同じ路面高が連続する区間の中央へ寄せる。
    const normalX = -Math.cos(heading);
    const normalZ = Math.sin(heading);
    const crossSection = [];
    for (let offset = -12; offset <= 12; offset += 0.5) {
      const y = getRoadHeightAt(nearest.x + normalX * offset, nearest.z + normalZ * offset);
      crossSection.push({ offset, road: y !== null && Math.abs(y - nearest.y) < 2.5 });
    }
    const zeroIndex = crossSection.findIndex((sample) => Math.abs(sample.offset) < 0.01);
    let left = zeroIndex, right = zeroIndex;
    while (left > 0 && crossSection[left - 1].road) left--;
    while (right + 1 < crossSection.length && crossSection[right + 1].road) right++;
    if (zeroIndex >= 0 && crossSection[zeroIndex].road && right > left) {
      const centerOffset = (crossSection[left].offset + crossSection[right].offset) / 2;
      nearest.x += normalX * centerOffset;
      nearest.z += normalZ * centerOffset;
    }
    const finalHeading = heading + MAP_CONFIG.spawnHeadingOffset;
    const finalPosition = applySpawnXZOffsets(nearest.x, nearest.z, finalHeading);
    const finalX = finalPosition.x;
    const finalZ = finalPosition.z;
    const finalRoadY = MAP_CONFIG.spawnSurfaceMode === 'topDrivable'
      ? getTopDrivableHeightAt(finalX, finalZ)
      : MAP_CONFIG.spawnSurfaceMode === 'mapSurface'
        ? (getMapSurfacesAt(finalX, finalZ)[0]?.point.y ?? null)
        : MAP_CONFIG.spawnSurfaceMode === 'roadSurface'
          ? getRoadHeightNear(finalX, finalZ, nearest.y)
          : getRoadHeightAt(finalX, finalZ);
    if (finalRoadY === null) console.warn('[Map Spawn] Road height could not be found at adjusted spawn position.');
    const vehicleOffset = CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset;
    return {
      x: finalX,
      y: (finalRoadY ?? nearest.y) + MAP_CONFIG.spawnOffsetY + vehicleOffset,
      z: finalZ,
      heading: finalHeading,
      distance: nearest.distance,
      fallback: false,
    };
  }

  function addMapDebugVisuals(spawn) {
    if (!DEBUG_MAP) return;
    const origin = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x00ffff, depthTest: false })
    );
    origin.position.set(0, MAP_CONFIG.positionOffsetY + 0.7, 0);
    scene.add(origin);
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3030, depthTest: false })
    );
    marker.position.set(spawn.x, spawn.y + 0.85, spawn.z);
    scene.add(marker);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([origin.position, marker.position]),
      new THREE.LineBasicMaterial({ color: 0xffff00, depthTest: false })
    );
    scene.add(line);
    const direction = new THREE.Vector3(Math.sin(spawn.heading), 0, Math.cos(spawn.heading));
    scene.add(new THREE.ArrowHelper(direction, marker.position, 8, 0xff00ff, 2, 1));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(
        MAP_CONFIG.treePlacement.spawnExclusionRadius - 0.08,
        MAP_CONFIG.treePlacement.spawnExclusionRadius + 0.08,
        64
      ),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, side: THREE.DoubleSide, depthTest: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spawn.x, spawn.y + 0.05, spawn.z);
    scene.add(ring);
  }

  async function init() {
    const [playerCarMesh, tree1, tree2] = await Promise.all([
      VOX.load(PLAYER_CAR_VOX, { scale: VOXEL_SCALE }),
      TOUGE_COURSE ? null : VOX.load('vox/object/tree01.vox', { scale: TREE_SCALE }),
      TOUGE_COURSE ? null : VOX.load('vox/object/tree02.vox', { scale: TREE_SCALE }),
    ]);
    // 森林地帯はCPU車なし。群馬は少数の車種だけを読み込んで複製する。
    // バイク(kabu*.vox)を出すのは 街並み・湘南・榛名山・赤城山 だけ。ほかのマップでは外す(出る割合は pickCpuVehicle)
    const BIKE_COURSES = new Set(['shonan', 'akagi', 'haruna', 'harunaRetro', 'harunako', 'neoOriginal']);
    const discoveredCpuVox = COURSE_KEY === 'forest'
      ? []
      : (await discoverCpuCarVox()).filter((url) => BIKE_COURSES.has(COURSE_KEY) || !isKabuVoxUrl(url));
    // 首都高速と海岸線は速度が車種ランク基準なので、cpu_car_list.txt の車種を
    // ひととおり読み込む（4車種だけだとランクが偏る）。
    const cpuVoxLimit = (CAR2_MODE || STRAIGHT_SEQUENCE_COURSE || COURSE_KEY === 'indy')
      ? CPU_VOX_LIMIT
      : 4;
    // 全マップ共通: なるべく幅広い車種を出す(車種ごとに 1 台ずつ、色違いはランダム)。バイクは 2 台まで
    const diverseCpuVox = () => {
      const cars = pickDiverseCpuVox(discoveredCpuVox.filter((url) => !isKabuVoxUrl(url)), 1, 10, 0);
      const bikes = shuffleArray(discoveredCpuVox.filter(isKabuVoxUrl)).slice(0, 2);   // バイクは車種として 2 台ぶん読み込む(実際に出る割合は pickCpuVehicle: 25 台に 1 台、夜は 50 台に 1 台)
      bikes.forEach((url, k) => cars.splice(1 + k * 3, 0, url));
      return cars.slice(0, 12);
    };
    const gunmaCarVox = TOUGE_COURSE ? diverseCpuVox() : [];
    const cpuCars = COURSE_KEY === 'forest'
      ? []
      : await loadCpuCars(TOUGE_COURSE
        ? gunmaCarVox : cpuVoxLimit === CPU_VOX_LIMIT ? discoveredCpuVox.slice(0, cpuVoxLimit) : diverseCpuVox());
    const cpuMeshes = cpuCars.map((car) => car.mesh);

    if (PLAYER_CAR_KEY === 'nissan180sx') silverPaint(playerCarMesh);   // 銀色の塗装(つや控えめ)
    playerCarMesh.updateMatrixWorld(true);
    const playerCarSize = new THREE.Box3()
      .setFromObject(playerCarMesh)
      .getSize(new THREE.Vector3());
    if (Number.isFinite(playerCarSize.y) && playerCarSize.y > 0.1) {
      playerVehicleHeight = playerCarSize.y;
      playerClimbHeight = playerVehicleHeight * 0.25;
    }
    document.body.dataset.playerVehicleHeight = playerVehicleHeight.toFixed(3);
    document.body.dataset.playerClimbHeight = playerClimbHeight.toFixed(3);

    const p = makeCarGroup(playerCarMesh);
    player.group = p.group;
    player.tilt = p.tilt;
    addTailLamps(p.tilt, playerCarMesh);
    addTurnSignals(p.tilt, playerCarMesh);   // 方向指示器は全マップ(利用者の指示)

    // 夜間用の自車(toyota86n.vox): フロントライトが開いた夜仕様。
    // 黄色部分(ライト)は発光させる。読み込めない場合は昼の車のまま走る。
    // NISSAN 180SX も同じ(nissan180sxz02.vox)。
    const nightModel = PLAYER_CAR_KEY === 'toyota86' ? 'vox/toyota86n.vox?v=20260718-1' : CAR_CONFIGS[PLAYER_CAR_KEY].nightModel;
    if (nightModel) {
      try {
        const nightCar = await VOX.load(nightModel, { scale: VOXEL_SCALE });
        if (PLAYER_CAR_KEY === 'nissan180sx') silverPaint(nightCar);
        playerNightMesh = PLAYER_CAR_KEY === 'toyota86' ? buildPlayerNightMesh(nightCar, isToyotaLampFace, 0xffee66)
          : buildPlayerNightMesh(nightCar, isNissanLampFace, 0xfff6d8);
        playerNightMesh.rotation.y = MODEL_YAW;
        playerNightMesh.position.y = -CAR_SINK;
        playerNightMesh.visible = vehicleLightsShouldBeVisible();
        player.tilt.add(playerNightMesh);
        playerDayMesh = playerCarMesh;
        playerDayMesh.visible = !vehicleLightsShouldBeVisible();
        // 180SX は開いたライトの面そのものが光るので、前の光の玉は使わない
        if (PLAYER_CAR_KEY !== 'toyota86') for (const sprite of player.group.userData.nightLights?.userData.headSprites ?? []) sprite.visible = false;
      } catch (error) {
        console.warn(nightModel + ' を読み込めなかったため、夜間も昼の車を使います。', error);
      }
    } else if (PLAYER_CAR_KEY === 'volvo240' || PLAYER_CAR_KEY === 'subarugc8') {
      // Volvo・Subaru GC8 は同じモデルのまま、フロントの白いライトを夜に発光させる。
      // 小さな光球スプライト(ヘッド側)は使わない。
      playerNightMesh = buildPlayerNightMesh(playerCarMesh, PLAYER_CAR_KEY === 'volvo240' ? isVolvoLampFace : isSubaruLampFace, 0xfff6d8);
      playerNightMesh.rotation.y = MODEL_YAW;
      playerNightMesh.position.y = -CAR_SINK;
      playerNightMesh.visible = vehicleLightsShouldBeVisible();
      player.tilt.add(playerNightMesh);
      playerDayMesh = playerCarMesh;
      playerDayMesh.visible = !vehicleLightsShouldBeVisible();
      const nightLights = player.group.userData.nightLights;
      if (nightLights && nightLights.userData.headSprites) {
        for (const sprite of nightLights.userData.headSprites) sprite.visible = false;
      }
    }

    // 左右2灯を車体前端より前に置き、路面とガードレールを照らす。
    // ぐんまーは元の光量10倍・到達距離8倍・同距離での照射幅3倍。
    // 遠方へ照準を移し、距離減衰も緩めて山道の先まで明るさを保つ。
    // ルート66もぐんまーと同じ強さで、暗い砂漠の道の先まで照らす。
    const lakeBeam = COURSE_KEY === 'harunako' || WAKKANAI_COURSE;   // 稚内も榛名湖と同じライト(利用者の指示 2026-12-25)
    const gunmaHeadlights = TOUGE_COURSE || ROUTE66_COURSE || WAKKANAI_COURSE;
    // 街並みはぐんまーの半分の光量。照らす幅は20m先で10m(左右2灯の円の外側どうし)。
    // 光の円錐(半角 NEO_BEAM)を同じ角度だけ下へ傾け、円錐の上の縁を水平にする。
    // ライトの高さ(0.75m)より上は照らさない。路面は約1.6m先から。
    // 街並みのライトはシンプルな柔らかい光。
    //  - 車体の両端近く(中心から左右0.8m)から真っすぐ前へ。
    //  - 出た瞬間から広がる(広い円錐・縁は一番柔らかく)。サーチライトにしない。
    //  - 1灯ずつは控えめにし、2灯が重なる前方の中央が主に明るくなるようにする(配分は後で調整)。
    //  - 円錐の上の縁が水平になるよう半角と同じだけ下へ向け、ライトの高さより上は照らさない。
    const NEO_LAMP_X = 0.8, NEO_CONE = 1.1, NEO_LAMP_INTENSITY = 2.08;
    const HEADLIGHT_UPPER_RANGE_SCALE = OSAKA_COURSE ? 0.25 : lakeBeam ? 0.35 : 0.70;   // 秋名湖: 上への照射角をさらに半分(利用者の指示 2026-12-16)  // 車体より上への照射角を30%縮小(大阪は 75% 縮小。上空を照らさない)
    const HEADLIGHT_BRIGHTNESS_SCALE = OSAKA_COURSE ? 0.20 : 0.80;   // 自車前照灯の明るさを20%低減(大阪はさらに 1/4)
    const HEADLIGHT_Y = 0.75, HEADLIGHT_Z = 2.55;
    // 秋名湖: 照らす左右の幅を半分に(上下はそのまま)。円い光の円錐に、横が半分の楕円の絵(SpotLight.map)をかけて切り取る
    let narrowMapTex = null; const headlightNarrowMap = (xr) => narrowMapTex ||= (() => {   // xr: 楕円の横の半径(絵の幅に対する割合)
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
      c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
      c.translate(128, 128); c.scale(xr * 2, 1); const gr = c.createRadialGradient(0, 0, 0, 0, 0, 128);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, '#fff'); gr.addColorStop(1, '#000');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 128, 0, Math.PI * 2); c.fill();
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; return t;
    })();
    for (const side of [-1, 1]) {
      const baseIntensity = NEO_COURSE ? NEO_LAMP_INTENSITY : gunmaHeadlights ? 4.2 : 0.42;
      const intensity = baseIntensity * HEADLIGHT_BRIGHTNESS_SCALE;
      const distance = gunmaHeadlights ? 56 : 7;
      const baseAngle = NEO_COURSE ? NEO_CONE
        : OSAKA_COURSE ? Math.atan(Math.tan(0.65) * 1.2)   // 大阪: 左右の広がりを狭く(峠の約 4 割の幅)
        : gunmaHeadlights ? Math.atan(Math.tan(0.65) * 3) : 0.65;
      const targetZ = NEO_COURSE ? HEADLIGHT_Z + 10 : gunmaHeadlights ? 24 : 8;
      const baseTargetY = NEO_COURSE
        ? HEADLIGHT_Y - Math.tan(NEO_CONE) * 10
        : 0;
      // SpotLightは円錐形なので、下側の照射限界を維持したまま上側の開きを30%縮める。
      // 上端だけを内側へ移し、照射軸を少し下げる。路面側の下端は元の角度を維持。
      const dz = targetZ - HEADLIGHT_Z;
      const baseDownAngle = Math.atan2(HEADLIGHT_Y - baseTargetY, dz);
      const upperOpenAngle = Math.max(0, baseAngle - baseDownAngle);
      const reducedUpperOpenAngle = upperOpenAngle * HEADLIGHT_UPPER_RANGE_SCALE;
      const lowerDownAngle = baseDownAngle + baseAngle;
      const cone = (lowerDownAngle + reducedUpperOpenAngle) * 0.5;
      const angle = cone;
      const aimDownAngle = (lowerDownAngle - reducedUpperOpenAngle) * 0.5;
      const targetY = HEADLIGHT_Y - Math.tan(aimDownAngle) * dz;
      const decay = gunmaHeadlights ? 0.5 : 1.5;
      const light = new THREE.SpotLight(0xffeecb, intensity, distance, angle, NEO_COURSE ? 1 : 0.6, decay);
      if (lakeBeam) {   // 横の幅は、上を縮める前(0.70)の円錐の半分のまま
        const angleRef = (lowerDownAngle + upperOpenAngle * 0.70) * 0.5;
        light.map = headlightNarrowMap(Math.min(0.5, 0.25 * Math.tan(angleRef) / Math.tan(angle)));
      }
      light.position.set(side * (NEO_COURSE ? NEO_LAMP_X : HEADLIGHT_OFFSET_X), HEADLIGHT_Y, HEADLIGHT_Z);
      light.visible = vehicleLightsShouldBeVisible();
      if (NEO_COURSE) {
        light.target.position.set(side * NEO_LAMP_X, targetY, targetZ);
      } else {
        light.target.position.set(side * HEADLIGHT_AIM_X, targetY, targetZ);
      }
      player.tilt.add(light);
      player.tilt.add(light.target);
      playerHeadlights.push(light);
    }
    document.body.dataset.playerHeadlightUpperRangeScale = String(HEADLIGHT_UPPER_RANGE_SCALE);
    document.body.dataset.playerHeadlightBrightnessScale = String(HEADLIGHT_BRIGHTNESS_SCALE);

    if (MAP_GLTF) {
      const info = await loadGltfMap(MAP_GLTF);
      // 130〜480mの常時フォグが地図全体を空色へ混ぜ、元色より白く見せていた。
      // 読み込み式の4マップでは無効化し、遠景までマテリアル本来の色を保つ。
      // ルート66は元ゲームと同じ砂漠色の霧を残し、地平線をくっきり見せる。
      if (NEO_COURSE) {
        // 街並み: 日本の街を前後だけ組み立てる。遠くは空色の霞に溶かす。
        applyWeatherSky();
        neoCity = createOriginalCity(scene, gunmaCourse, MAP_CONFIG.spawnReferenceX ?? 0);
        document.body.dataset.mapFog = 'town-haze';
      } else if (!ROUTE66_COURSE) {
        scene.fog = null;
        document.body.dataset.mapFog = 'none';
      } else {
        route66Scenery = createRoute66Scenery(scene, MAP_CONFIG.segmentFiles,
          MAP_CONFIG.scale, route66LocalX);
        document.body.dataset.mapFog = 'route66-desert';
      }
      if (DESERT_COURSE) {
        // ルート66(リアル版): 地面・山・標識などは地図の外に置く(地面の高さは格子から直接読む)
        applyWeatherSky();
        scene.add(gunmaCourse.ground, gunmaCourse.scenery);
        sandMeshes.push(gunmaCourse.ground);
        route66Desert = createRoute66Desert(scene, gunmaCourse);   // 近くの石ころ
        document.body.dataset.mapFog = 'route66-clear';
      }
      if (COURSE_KEY === 'moor') {
        // 嵐が丘: 開けた草原。雲海も木陰もなく、遠くは曇り空の霞に溶ける。
        applyWeatherSky();
        const low = Math.min(...gunmaCourse.route.map((p) => p.y));
        // 遠景の山は二重まで、低く。
        gunmaAtmosphere = createMountainAtmosphere(scene, low - 60, gunmaCourse.route,
          gunmaCourse.terrainHeightAt, null, { layers: 2, heightScale: 0.4 });
        // 地面は地図の外に置く(レイキャストしない)。高さは格子から直接読む。
        scene.add(gunmaCourse.ground);
        // 草原を走ると森林地帯と同じ砂煙を出す。
        sandMeshes.push(gunmaCourse.ground);
        for (const name of ['gunma-cloud-floor', 'gunma-mist-sheets']) {
          const layer = scene.getObjectByName(name);
          if (layer) layer.visible = false;
        }
        moorScenery = createMoorScenery(scene, gunmaCourse, GUNMA_SEED);
        if (realLook) groundLast(scene, [['MoorGround', .5]]);   // 道と草に隠れる地面の計算を省く
        moorGrass = createMoorGrass(scene, gunmaCourse);   // 風になびく草の株(カメラの近くだけ)
        // 低地の窪みに溜まる、地表近くの霧。
        moorFog = createMoorFog(scene, gunmaCourse);
        document.body.dataset.mapFog = 'moor-haze';
      }
      if (FUJI_COURSE) {
        // 富士スピードウェイ: 晴れた空。地面と建物は地図の外に置く(地面の高さは格子から直接読む)。
        applyWeatherSky();
        scene.add(gunmaCourse.ground);
        scene.add(gunmaCourse.scenery);
        if (realLook) groundLast(scene, [['FujiGround', .5], ['FujiFarGround', .6]]);
        for (const name of ['gunma-cloud-floor', 'gunma-mist-sheets']) {
          const layer = scene.getObjectByName(name);
          if (layer) layer.visible = false;
        }
        if (gunmaCourse.trees) { const { fujiTrees } = await import('./fuji-trees.js?v=3'); lakeForest = await fujiTrees(gunmaCourse, SUN_DIR); }   // 富士: 森と草
        document.body.dataset.mapFog = 'fuji-clear';
      }
      if (AKAGI_COURSE) {
        // 赤城山: 地面・森・ガードレールは地図の外に置く(地面の高さは格子から直接読む)。
        applyWeatherSky();
        scene.add(gunmaCourse.ground);
        scene.add(gunmaCourse.scenery);
        // 赤城山: 嵐が丘・富士と同じ柔らかい霧を、標高に関係なくルート沿い各所へ配置。
        moorFog = createMoorFog(scene, gunmaCourse, { ...(realLook === 'touge' ? { puffs: 3, strength: .55 } : {}), roadside: true, lakes: COURSE_KEY === 'harunako' ? gunmaCourse.lakes : null });   // 秋名湖: 湖の上(岸から 20m 沖)にもモヤ
        for (const name of ['gunma-cloud-floor', 'gunma-mist-sheets']) {
          const layer = scene.getObjectByName(name);
          if (layer) layer.visible = false;
        }
        // 木もれ日: 道に木の影の模様。木陰のある所とない所がある(js/akagi-map.js の akagiGrove と同じ式)
        const touge = TOUGE_REAL;   // 赤城山の実写風: 模様の木もれ日は使わず、本当の木の影を映す(real-film.js)
        if (!touge) gunmaCanopy = createCanopyShade(gunmaCourse.seam, { flecks: true, depth: 0.62, scale: 0.07, masked: true, noGrove: COURSE_KEY === 'harunako' });   // masked: 草原・草むら・駐車場には木陰なし(頂点の canopyMask)
        const shadedBands = new Set(['GunmaRoad', 'GunmaShoulder', 'GunmaCenterLine', 'GunmaEdgeLine', 'GunmaGrass']);
        gunmaCourse.group.traverse((mesh) => {
          if (!touge && !lakePhoto && mesh.isMesh && shadedBands.has(mesh.material?.name)) mesh.material = gunmaCanopy.material(mesh.material);
        });
        if (touge) { const { dressAkagi, treeArt } = await import('./akagi-test-real.js?v=1'); await treeArt; tougeReal = dressAkagi(gunmaCourse, scene, SUN_DIR);
          if (gunmaCourse.roadside) { const { lightLamps } = await import('./haruna-roadside.js?v=4'); lightLamps(gunmaCourse, [gunmaCourse.group, scene.getObjectByName('AkagiGround') ?? gunmaCourse.ground, gunmaCourse.scenery]); }
        }
        else if (COURSE_KEY === 'akagi') gunmaCourse.ground.material = gunmaCanopy.material(gunmaCourse.ground.material);   // 地面にも同じ木陰(榛名山などは山肌が縞模様に見えるのでかけない)
        if (!touge) gunmaCourse.scenery.traverse((mesh) => { if (mesh.name === 'akagi-roadside') mesh.material = gunmaCanopy.material(mesh.material); });   // 道わきの崖・斜面にも
        if (lakePhoto) {
          if (realLook) { const { lakeTrees } = await import('./harunako-trees.js?v=6'); lakeForest = await lakeTrees(gunmaCourse, SUN_DIR, gunmaCourse.source); }
          const { lightLake } = await import('./harunako-light.js?v=11');
          lakeLight = lightLake(gunmaCourse, SUN_DIR, moorFog, !!realLook);
        }
        { const { quickDown } = await import('./down-ray.js?v=3'), big = (o) => { if (o.isMesh && o.geometry.attributes.position && (o.geometry.index?.count ?? o.geometry.attributes.position.count) > 180) quickDown(o); }; mapRoot.traverse(big); for (const o of gunmaCourse.colliders) o.traverse(big); }   // 路面の高さと壁の当たりを、近くの升だけ調べて速く
        document.body.dataset.mapFog = 'akagi-roadside-mist';
      }
      if (COURSE_KEY === 'gunma') {
        // 地表のモヤと谷の雲海で奥行きを出す。道路には全体フォグを掛けない。
        applyWeatherSky();
        gunmaCanopy = createCanopyShade(gunmaCourse.seam);
        const shadedBands = new Set(['GunmaRoad', 'GunmaCenterLine', 'GunmaEdgeLine']);
        gunmaCourse.group.traverse((mesh) => {
          if (mesh.isMesh && shadedBands.has(mesh.material?.name)) {
            mesh.material = gunmaCanopy.material(mesh.material);
          }
        });
        const valleyFloor = Math.min(...gunmaCourse.route.map((p) => p.y));
        // From mid-mountain to the peak, a second cloud sea over the foothills
        // thickens with height. Low on the road the view is unchanged.
        const climb = gunmaCourse.climb;
        gunmaAtmosphere = createMountainAtmosphere(scene, valleyFloor, gunmaCourse.route,
          gunmaCourse.terrainHeightAt, {
            y: valleyFloor + climb * 0.3,
            fromY: valleyFloor + climb * 0.4,
            toY: valleyFloor + climb * 0.8,
          });
        gunmaRoadsideForest = createGunmaRoadsideForest(scene, gunmaCourse.route,
          gunmaCourse.tangents, gunmaCourse.groundHeightAt, GUNMA_SEED, gunmaCourse.seam);
        document.body.dataset.mapFog = 'gunma-layered-mist';
        document.body.dataset.gunmaCloudPuffs = 'floor-and-sheets';
        document.body.dataset.gunmaCanopyShadows = 'texture';
      }
      mapSpawn = findMapSpawn();
      if (DEBUG_MAP) {
        topView = true;
        scene.fog = null;
      }
      player.pos.set(mapSpawn.x, mapSpawn.y, mapSpawn.z);
      player.heading = mapSpawn.heading;
      const debugSpeedKmh = DEBUG_MAP ? Number(pageQuery.get('debugSpeedKmh')) : 0;
      if (Number.isFinite(debugSpeedKmh) && debugSpeedKmh > 0) {
        const debugSpeed = Math.min(debugSpeedKmh / 3.6, PLAYER_TOP_SPEED);
        player.gear = GEARS.length - 1;
        player.vel.set(
          Math.sin(player.heading) * debugSpeed,
          0,
          Math.cos(player.heading) * debugSpeed
        );
        document.body.dataset.debugInitialSpeedKmh = (debugSpeed * 3.6).toFixed(1);
      }
      if (DEBUG_MAP && COURSE_KEY === 'sea' && pageQuery.get('debugSeaSideCross') === '1') {
        const crossSpeed = 12;
        player.heading = -Math.PI / 2;
        player.vel.set(-crossSpeed, 0, 0);
        player.gear = GEARS.length - 1;
        seaSideCrossDebug = {
          startX: player.pos.x,
          targetX: player.pos.x - 8,
        };
        document.body.dataset.debugSeaSideCross = 'running';
      }
      if (DEBUG_MAP && COURSE_KEY === 'sea' && pageQuery.get('debugSeaGrassClimb') === '1') {
        const startX = 54;
        const targetX = 65;
        // 区間端や三角形の稜線上を避け、低い砂浜面を実測して再現地点を決める。
        let climbStart = null;
        for (const insetZ of [20, 50, 100, 200]) {
          const startZ = mapBounds.max.z - insetZ;
          const lowSurface = getMapSurfacesAt(startX, startZ)
            .find((surface) => surface.point.y < -1);
          if (lowSurface) {
            climbStart = { startZ, surface: lowSurface };
            break;
          }
        }
        if (climbStart) {
          player.pos.set(
            startX,
            climbStart.surface.point.y + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.012,
            climbStart.startZ
          );
          player.heading = Math.PI / 2;
          player.vel.set(12, 0, 0);
          player.gear = GEARS.length - 1;
          seaGrassClimbDebug = {
            startX,
            startY: player.pos.y,
            targetX,
          };
          document.body.dataset.debugSeaGrassClimb = 'running';
          document.body.dataset.debugSeaGrassClimbStartY = player.pos.y.toFixed(3);
          document.body.dataset.debugSeaGrassClimbStartZ = player.pos.z.toFixed(3);
        } else {
          document.body.dataset.debugSeaGrassClimb = 'low-surface-not-found';
        }
      }
      if (DEBUG_MAP && COURSE_KEY === 'sea' && pageQuery.get('debugSeaRoadGrass') === '1') {
        const startX = 68;
        const targetX = 54;
        const startZ = mapBounds.max.z - 50;
        const startSurface = getMapSurfaceAt(startX, startZ, mapSpawn.y, true);
        if (startSurface) {
          player.pos.set(
            startX,
            startSurface.point.y + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.012,
            startZ
          );
          player.heading = -Math.PI / 2;
          player.vel.set(-8, 0, 0);
          player.gear = GEARS.length - 1;
          seaRoadGrassDebug = {
            phase: 'outbound',
            startX,
            targetX,
            startY: player.pos.y,
            lastY: player.pos.y,
            minY: player.pos.y,
            maxY: player.pos.y,
            maxYStep: 0,
            maxTiltDeg: 0,
          };
          document.body.dataset.debugSeaRoadGrass = 'outbound';
        } else {
          document.body.dataset.debugSeaRoadGrass = 'start-surface-not-found';
        }
      }
      if (DEBUG_MAP && COURSE_KEY === 'indy' && pageQuery.get('debugIndyBankCross') === '1') {
        const crossSection = findIndyBankCrossSection();
        if (crossSection) {
          const directionX = Math.sign(crossSection.target.x - crossSection.start.x);
          player.pos.set(
            crossSection.start.x,
            crossSection.start.y + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.012,
            crossSection.start.z
          );
          const travelHeading = directionX > 0 ? Math.PI / 2 : -Math.PI / 2;
          player.heading = travelHeading + directionX * 0.45;
          player.vel.set(directionX * 10, 0, 0);
          player.drifting = true;
          player.gear = GEARS.length - 1;
          indyBankCrossDebug = {
            phase: 'climb',
            start: crossSection.start,
            target: crossSection.target,
            directionX,
            startWallHits: mapWallCollisionCount,
            minY: player.pos.y,
            maxY: player.pos.y,
            minSpeed: player.vel.length(),
            maxTiltDeg: 0,
            frames: 0,
            driftFrames: 0,
          };
          document.body.dataset.debugIndyBankCross = 'climb';
          document.body.dataset.debugIndyBankCrossRise =
            crossSection.rise.toFixed(3);
        } else {
          document.body.dataset.debugIndyBankCross = 'section-not-found';
        }
      }
      gameSpawn = { ...mapSpawn };
      car2LastRoadPos.copy(player.pos);
      setupMapLoopPortal();
      // 森林区間の接合を通常カメラで目視するための開発用開始位置。
      const debugForestSeamIndex = Number(pageQuery.get('debugForestSeam'));
      if (
        COURSE_KEY === 'forest'
        && pageQuery.has('debugForestSeam')
        && Number.isInteger(debugForestSeamIndex)
        && mapSequenceSeamZs.length
      ) {
        const seamIndex = clamp(debugForestSeamIndex, 0, mapSequenceSeamZs.length - 1);
        const seamZ = mapSequenceSeamZs[seamIndex];
        const seamStartZ = seamZ + 3;
        const seamRoadY = getRoadHeightAt(mapSpawn.x, seamStartZ);
        player.pos.set(
          mapSpawn.x,
          (seamRoadY ?? mapSpawn.y) + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset,
          seamStartZ
        );
        player.heading = Math.PI;
        const seamSpeedKmh = Number(pageQuery.get('debugForestSeamSpeedKmh'));
        const seamSpeed = Number.isFinite(seamSpeedKmh) && seamSpeedKmh > 0
          ? Math.min(seamSpeedKmh / 3.6, PLAYER_TOP_SPEED)
          : 0;
        player.vel.set(0, 0, -seamSpeed);
        if (seamSpeed > 0) player.gear = GEARS.length - 1;
        car2LastRoadPos.copy(player.pos);
        document.body.dataset.debugForestSeam = String(seamIndex);
        document.body.dataset.debugForestSeamZ = seamZ.toFixed(3);
        document.body.dataset.debugForestSeamSpeedKmh = (seamSpeed * 3.6).toFixed(1);
      }
      // 03終端→01先頭のループ接続を、通常の追従カメラで目視・実走確認する。
      if (
        COURSE_KEY === 'forest'
        && pageQuery.get('debugForestLoopSeam') === '1'
        && mapLoopPortal
      ) {
        const loopStartZ = mapLoopPortal.minZ + 3;
        const loopRoadY = getRoadHeightAt(mapSpawn.x, loopStartZ);
        player.pos.set(
          mapSpawn.x,
          (loopRoadY ?? mapSpawn.y) + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset,
          loopStartZ
        );
        player.heading = Math.PI;
        const loopSpeedKmh = Number(pageQuery.get('debugForestSeamSpeedKmh'));
        const loopSpeed = Number.isFinite(loopSpeedKmh) && loopSpeedKmh > 0
          ? Math.min(loopSpeedKmh / 3.6, PLAYER_TOP_SPEED)
          : 0;
        player.vel.set(0, 0, -loopSpeed);
        if (loopSpeed > 0) player.gear = GEARS.length - 1;
        car2LastRoadPos.copy(player.pos);
        document.body.dataset.debugForestLoopSeam = 'true';
        document.body.dataset.debugForestLoopSeamZ =
          mapLoopPortal.minZ.toFixed(3);
      }
      // 連結コースの終端ループを短時間で再現する開発用開始位置。
      // 通常プレイではURL指定がないため一切作動しない。
      if (DEBUG_MAP && pageQuery.get('debugNearSequenceEnd') === '1' && mapLoopPortal) {
        player.pos.z = mapLoopPortal.minZ + 0.1;
        const endRoadY = getRoadHeightAt(player.pos.x, player.pos.z);
        if (endRoadY !== null) {
          player.pos.y = endRoadY + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset;
        }
        car2LastRoadPos.copy(player.pos);
        document.body.dataset.debugNearSequenceEnd = 'true';
      }
      let indyBankedRoute = [];
      if (CAR2_MODE) {
        // 以前の首都高版と同じ固定ルートを、自動運転・実走検証にも使う。
        car2AutoRoute = CAR2_CPU_ROUTE.map(([x, z]) => ({ x, z }));
        document.body.dataset.car2AutoRoutePoints = String(car2AutoRoute.length);
        const loopSpan = mapBounds.max.z - mapBounds.min.z;
        buildCar2StreetLights(loopSpan);
      }
      if (COURSE_KEY === 'indy') {
        buildIndyOuterWallStreetLights();
        indyBankedRoute = buildIndyBankedRoute();
        car2AutoRoute = indyBankedRoute;
        document.body.dataset.autoDriveRoutePoints = String(car2AutoRoute.length);
      }
      addMapDebugVisuals(mapSpawn);
      if (!TOUGE_COURSE) {
        placeTreesOnSurface(tree1, MAP_CONFIG.treePlacement, mulberry32(MAP_CONFIG.treePlacement.seed));
      }
      if (TOUGE_COURSE) {
        document.body.dataset.gunmaRoadWidth = '8.64';
        document.body.dataset.gunmaRoutePoints = String(gunmaCourse.route.length);
      }
      document.body.dataset.course = COURSE_KEY;
      document.body.dataset.mapFile = MAP_CONFIG.segmentFiles?.length
        ? MAP_CONFIG.segmentFiles.join(',')
        : MAP_GLTF;
      document.body.dataset.mapScale = String(MAP_CONFIG.scale);
      document.body.dataset.mapRoadMeshCount = String(roadMeshes.length);
      document.body.dataset.mapTreeSurfaceMeshCount = String(treeSurfaceMeshes.length);
      document.body.dataset.mapSpawnX = player.pos.x.toFixed(4);
      document.body.dataset.mapSpawnY = player.pos.y.toFixed(4);
      document.body.dataset.mapSpawnZ = player.pos.z.toFixed(4);
      document.body.dataset.mapSpawnHeading = player.heading.toFixed(6);
      document.body.dataset.mapSpawnRoadDistance = mapSpawn.distance === null ? 'fallback' : mapSpawn.distance.toFixed(4);
      if (DEBUG_MAP) {
        document.body.dataset.mapSpawnSurfaceYs = getMapSurfacesAt(player.pos.x, player.pos.z)
          .map((hit) => hit.point.y.toFixed(4))
          .join(',');
      }
      document.body.dataset.mapTreesPlaced = String(mapDebugStats.treesPlaced);
      if (COURSE_KEY === 'sea') {
        document.body.dataset.mapSeaGapPassPolicy =
          'pass-except-h07-and-x-edge';
      }
      const meshPool = cpuMeshes.length
        ? Array.from({ length: 4 }, (_, i) => cpuMeshes[i % cpuMeshes.length].clone())
        : [];
      Object.keys(info.loops).slice(0, 4).forEach((name, i) => {
        if (CAR2_MODE || COURSE_KEY === 'indy' || STRAIGHT_SEQUENCE_COURSE
          || COURSE_KEY === 'forest' || TOUGE_COURSE) return;
        const wps = info.loops[name].sort((a, b) => a.i - b.i).map((waypoint) => ({
          x: waypoint.p.x,
          z: waypoint.p.z,
        }));
        if (wps.length < 2 || !meshPool[i]) return;
        const group = makeCarGroup(meshPool[i]);
        aiCars.push({
          group: group.group,
          tilt: group.tilt,
          pos: new THREE.Vector3(wps[0].x, groundHeightAt(wps[0].x, 500, wps[0].z), wps[0].z),
          heading: Math.atan2(wps[1].x - wps[0].x, wps[1].z - wps[0].z),
          v: 0,
          base: 9 + i * 1.5,
          wps,
          idx: 1,
          radius: carRadiusFor(false, group.group),
        });
      });
      if (CAR2_MODE) {
        // 首都高速CPUの基準は中心線。直線ではランクごとのレーンへ寄り、
        // ユーザー車の走る中央は空けておく（カーブでは全員が中心線へ戻る）。
        const tokyoCpuRoute = buildCar2CpuRoute();
        spawnCar2LoopCpuCars(tokyoCpuRoute, cpuCars.slice(0, CAR2_CPU_TRAFFIC_MAX));
        document.body.dataset.tokyoCpuCars = String(aiCars.length);
        document.body.dataset.tokyoCpuLaneSpacingMeters = String(CAR2_LANE_SPACING);
        document.body.dataset.tokyoCpuStraightPoints = String(
          tokyoCpuRoute.filter((point) => point.straightness > 0.5).length
        );
        document.body.dataset.tokyoCpuSharpTurnPoints = String(
          tokyoCpuRoute.filter((point) => Math.abs(point.turn) > CAR2_CPU_DRIFT_TURN).length
        );
      } else if (STRAIGHT_SEQUENCE_COURSE) {
        const seaRoadCenterline = buildSequenceRoadCenterline();
        spawnSequenceTrafficCpuCars(seaRoadCenterline, cpuCars);
        // 自動運転の走行ラインはCPU車の車線と別に指定できる(ルート66)。
        car2AutoRoute = offsetSequenceLane(seaRoadCenterline, MAP_CONFIG.autoDriveLaneOffset ?? null);
        document.body.dataset.autoDriveRoutePoints = String(car2AutoRoute.length);
      } else if (COURSE_KEY === 'forest') {
        // Wood_Chips_01_1K路面全体を2m間隔で輪切りにし、
        // 曲線と03・04のアップダウンを保った道路中央ルートを作る。
        car2AutoRoute = buildSequenceRoadCenterline(2);
        document.body.dataset.autoDriveRoutePoints = String(car2AutoRoute.length);
        document.body.dataset.forestAutoDriveRoadMaterial = MAP_CONFIG.roadMaterial;
      } else if (TOUGE_COURSE) {
        // 従来位置から車幅の半分(0.78m)左へ。右車輪は従来の車体中心を通る。
        // The copy of the first 200 m after the end lets the autopilot look
        // across the seam instead of steering back toward the start.
        const gunmaPaths = buildGunmaTrafficPaths(gunmaCourse.route, gunmaCourse.tangents,
          MAP_CONFIG.laneOffset ?? MAP_CONFIG.spawnOffsetRight, gunmaCourse.seam.offset);
        // 赤城山の姫百合スタートは上り。ルートを逆向きにたどる対向車線側を
        // 自動運転ラインに使い、下り用ラインを追ってガードレールへ向かわないようにする。
        const uphillStart = AKAGI_COURSE && !!MAP_CONFIG.starts?.find((v) => v.key === MAP_CONFIG.startKey)?.reverse;
        const gunmaLane = (uphillStart ? gunmaPaths.oncoming : gunmaPaths.same).points;
        const gunmaSeam = uphillStart
          ? { x: -gunmaCourse.seam.offset.x, z: -gunmaCourse.seam.offset.z }
          : gunmaCourse.seam.offset;
        car2AutoRoute = gunmaLane.concat(gunmaLane.slice(0, 67).map((point) => ({
          ...point, x: point.x + gunmaSeam.x, z: point.z + gunmaSeam.z,
        }))).map((point) => ({ ...point, width: 8.64 }));
        if (OSAKA_COURSE) {   // 大阪: 自動運転は道の真ん中(2 車線なら車線の境)ではなく、いちばん左の車線の真ん中を走る(利用者の指示)
          const R = gunmaCourse.route, Nn = gunmaCourse.tangents, LN = gunmaCourse.lanes;   // Nn は右向き
          const lane = R.map((p, i) => { const off = -(LN[i] ?? 2) * 3.5 / 2 + 3.5 / 2; return { x: p.x + Nn[i].x * off, y: p.y, z: p.z + Nn[i].z * off, width: 8.64 }; });
          car2AutoRoute = lane.concat(lane.slice(0, 67));
        }
        document.body.dataset.akagiAutoDriveDirection = uphillStart ? 'uphill' : 'downhill';
        spawnGunmaTrafficCpuCars(cpuCars);
        if (AKAGI_COURSE) placeAkagiParkedCars();
        document.body.dataset.autoDriveRoutePoints = String(car2AutoRoute.length);
      } else if (COURSE_KEY === 'indy') {
        // デモ／自動運転では先に自車を実際のバンクルートへ合わせる。
        // その位置を基準にCPUを前方配置し、画面切替直後の重なりを防ぐ。
        if (
          DEMO_SEQUENCE_ACTIVE
          || (DEBUG_MAP && pageQuery.get('debugAutoDrive') === '1')
        ) {
          snapPlayerToIndyAutoRoute();
        }
        // ユーザー車の基準線はバンク外側34%。CPUはそこから内側へ寄せて
        // バンク中央を基本ラインにし、抜くときだけ外/内のラインへ出る。
        const indyCpuRoute = buildIndyCpuLane(indyBankedRoute, INDY_CPU_CENTER_OFFSET);
        spawnIndyCpuCars(indyCpuRoute, cpuCars);
        document.body.dataset.indyCpuLaneOffsetMeters = String(INDY_CPU_CENTER_OFFSET);
        document.body.dataset.indyCpuLane = 'bank-center';
        document.body.dataset.indyCpuLaneSpacingMeters = String(INDY_LANE_SPACING);
      }
      if (COURSE_KEY === 'forest') {
        document.body.dataset.forestCpuCars = '0';
      }
      if (COURSE_KEY === 'shonan') shonanTrafficVehicles = cpuCars;
      document.body.dataset.cpuVehicleFiles = cpuCars.map((c) => decodeURIComponent(c.url.split('/').pop())).join(',');
      document.body.dataset.autoDriveAvailable =
        String(Boolean(wakLoop || car2AutoRoute?.length >= 2));
      document.body.dataset.autoDriveMode =
        MAP_CONFIG.autoDriveMode ?? (CAR2_MODE ? 'tokyoCruise130' : 'none');
      document.body.dataset.carLightsFollowTilt = 'true';
      if (COURSE_KEY === 'indy') {
        document.body.dataset.indyCpuLightsFollowBank = 'true';
      }
      // 通常操作には影響しない、Y/Nモードの実走確認用URL指定。
      if (DEBUG_MAP && pageQuery.get('debugAutoDrive') === '1' && car2AutoRoute?.length >= 2) {
        autoDrive = true;
        autoIdx = -1;
        if (MAP_CONFIG.autoDriveMode === 'indyBankDrift') {
          snapPlayerToIndyAutoRoute();
        }
        document.body.dataset.autoDrive = 'true';
      }
      if (DEBUG_MAP && pageQuery.get('debugNight') === '1' && !nightMode) {
        nightMode = true;
      }
      if (COURSE_KEY === 'harunako' || HARUNA_COURSE) nightMode = true;   // 榛名湖・榛名山: 最初から N を押した夜間の状態(利用者の指示)
      // 初期の照明を確定させる。horizonの明度が最初から50%未満なら
      // この時点で地表も暗い状態から始まる。
      applyNight();
      console.info('[Map Spawn]', {
        course: MAP_CONFIG.label,
        file: MAP_GLTF,
        origin: [0, 0, 0],
        nearestRoadDistance: mapSpawn.distance,
        playerPosition: player.pos.toArray(),
        headingRadians: player.heading,
        roadHeight: getRoadHeightAt(player.pos.x, player.pos.z),
        roadMeshes: roadMeshes.map((mesh) => mesh.name || '(merged)'),
        treeSurfaceMeshes: treeSurfaceMeshes.map((mesh) => mesh.name || '(merged)'),
        ...mapDebugStats,
      });
      initFx();

      // 湘南・TOKYO は自動運転のルートを持たないので、デモのときだけ作る
      if ((DEMO_SEQUENCE_ACTIVE && OSM_COURSE || COURSE_KEY === 'nihonbashi') && !(car2AutoRoute?.length >= 2)) car2AutoRoute = await buildOsmDemoRoute();
      if (COURSE_KEY === 'nihonbashi' && car2AutoRoute?.length >= 2) { cityLoopRoute = car2AutoRoute; ({ routeToLoop } = await import('./tokyo-route.js?v=1')); document.body.dataset.autoDriveAvailable = 'true'; }   // TOKYO: Y でいつでも周回
      if (DEMO_SEQUENCE_ACTIVE && car2AutoRoute?.length >= 2) {
        enterDemoSequence();
      } else {
        demoActive = false;
        document.body.classList.remove('demo');
      }

      window.__loading.done('main');
      window.__voxDrive = {
        player, aiCars, start: () => startGame(), inDemo: () => demoActive,
        autoRoute: () => car2AutoRoute,   // 確かめ用: 自動運転の道すじ
        course: () => gunmaCourse,   // 確かめ用: 峠コース(赤城山など)の道
        soundState: () => ({
          mode: soundMode, interior: interiorCurrent,
          interiorUrl: AUDIO.interiorPlaying(),
        }),
      };
      if (COURSE_KEY === 'harunako') {
        const { limitMapDrawing } = await import('./map-visibility.js?v=1');
        limitMapDrawing(scene, false, () => topView);
      }
      window.__mapDebug = {
        renderReal, city: () => tokyoEkiCity,
        gunmaCourse, camera, scene, renderer, mapRoot, THREE, BOUND_X_MIN, BOUND_X_MAX, BOUND_Z, player, getOsakaMob: () => osakaMob, aiCars,
        freeze: () => { __debugFreezeCam = true; },
        unfreeze: () => { __debugFreezeCam = false; },
        weather: { top: weatherTopHsl, horizon: weatherHorizonHsl, apply: () => applyNight() },   // 確認用(空の明るさを変える)
      };
      document.body.dataset.aiCarCount = String(aiCars.length);
      document.body.dataset.aiSpeedAverageKmh = aiCars.length
        ? (aiCars.reduce((sum, ai) => sum + ai.base * 3.6, 0) / aiCars.length).toFixed(1)
        : '0.0';
      document.body.dataset.aiSpeedMinKmh = aiCars.length
        ? Math.min(...aiCars.map((ai) => ai.base * 3.6)).toFixed(0)
        : '0';
      document.body.dataset.aiSpeedMaxKmh = aiCars.length
        ? Math.max(...aiCars.map((ai) => ai.base * 3.6)).toFixed(0)
        : '0';
      document.body.dataset.kabuCarCount = String(aiCars.filter((ai) => ai.kabu).length);
      document.body.dataset.cpuUsesPlayerCar = String(cpuCars.some((car) => {
        const file = decodeURIComponent(car.url.split('?')[0].split('/').pop() || '').toLowerCase();
        return RESERVED_VOX_FILES.has(file);
      }));
      document.body.dataset.playerTopSpeedKmh = String(PLAYER_TOP_SPEED_KMH);
      requestAnimationFrame(tick);
      return;
    }

    // spawn in the left lane of a central vertical road, heading +Z
    const spawnRoad = V_ROADS[Math.floor(V_ROADS.length / 2)];
    player.pos.set(spawnRoad.pos + LANE_OFF, 0, 30);
    player.heading = 0;
    // ゲーム開始時(デモ解除時)に戻す通常スポーン
    gameSpawn = { x: spawnRoad.pos + LANE_OFF, z: 30, heading: 0 };

    // waypoints along a sampled route, shifted into the left lane
    function routeWps(pts, step) {
      const wps = [];
      for (let i = 0; i < pts.length; i += step) {
        const p = pts[i], q = pts[(i + step) % pts.length];
        const dx = q.x - p.x, dz = q.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        wps.push({ x: p.x + (dz / l) * LANE_OFF, z: p.z - (dx / l) * LANE_OFF });
      }
      return wps;
    }

    // 発見した全車種を使用。ジオメトリは車種ごとに1つだけ持ち、
    // シャドウマップ描画は省く(接地影は残る)。

    // グリッドと外周環状道路に複数の周回コースを用意する。
    const vLast = V_ROADS.length - 1, hLast = H_ROADS.length - 1;
    const loopDefs = [
      rectLoop(V_ROADS[0].pos, V_ROADS[vLast].pos, H_ROADS[0].pos, H_ROADS[hLast].pos, false),
      rectLoop(V_ROADS[1].pos, V_ROADS[Math.min(2, vLast)].pos, H_ROADS[1].pos, H_ROADS[Math.min(2, hLast)].pos, true),
      rectLoop(V_ROADS[Math.min(2, vLast)].pos, V_ROADS[vLast].pos, H_ROADS[0].pos, H_ROADS[Math.min(2, hLast)].pos, true),
      rectLoop(V_ROADS[0].pos, V_ROADS[Math.min(2, vLast)].pos, H_ROADS[Math.min(1, hLast)].pos, H_ROADS[hLast].pos, false),
      rectLoop(-CITY_EDGE, CITY_EDGE, -CITY_EDGE, CITY_EDGE, true),
      routeWps(forestLoop, 5),
    ];

    // ルートの周長に沿って startFrac の位置へ配置(車どうしが重ならないよう分散)
    function placeOnLoop(wps, mesh, startFrac, base, bike) {
      const seg = [];
      let total = 0;
      for (let i = 0; i < wps.length; i++) {
        const a = wps[i], b = wps[(i + 1) % wps.length];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        seg.push(d); total += d;
      }
      let dist = startFrac * total, s = 0;
      while (dist > seg[s]) { dist -= seg[s]; s = (s + 1) % wps.length; }
      const a = wps[s], b = wps[(s + 1) % wps.length];
      const t = seg[s] ? dist / seg[s] : 0;
      const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
      const g = makeCarGroup(mesh, false, bike);
      aiCars.push({
        group: g.group, tilt: g.tilt,
        pos: new THREE.Vector3(px, 0, pz),
        heading: Math.atan2(b.x - a.x, b.z - a.z), v: 0, base,
        wps, idx: (s + 1) % wps.length, radius: carRadiusFor(bike, g.group),
      });
    }

    // 緊急指令のシナリオを先に読み込む。犯人と同じ車種は一般CPU車として出さない
    // (見た目が同じ車が複数走ると、どれが犯人か分からなくなるため)。
    missionScenarios = await loadScenarios();
    missionCpuCars = cpuCars;             // 犯人メッシュ参照用に全車種を保持
    missionRingWps = loopDefs[4];         // 外周環状(フォールバック)
    // 犯人は毎回いろいろなコースを走る: 外周・大ブロック区画・環状・森林(小さすぎる
    // 1ブロックの loopDefs[1] は除外)。
    missionRoutes = [loopDefs[0], loopDefs[2], loopDefs[3], loopDefs[4], loopDefs[5]]
      .filter((r) => r && r.length >= 2);
    missionEnabled = missionScenarios.length > 0 && missionCpuCars.length > 0;
    // 犯人と同じ「車種」(色違い含むベースモデル)は一般CPU車から一切除外する。
    // 例: 犯人が nissan2(青の日産セダン)なら、色違いの日産セダンも出さない。
    const scenarioModels = new Set(missionScenarios.map((s) => voxBaseModel(s.car)));
    const trafficCars = cpuCars.filter((c) => !scenarioModels.has(voxBaseModel(c.url)));
    const trafficMeshes = trafficCars.map((c) => c.mesh);

    // CPU 車をグリッドの5コースへ散らす(デモは別コースなので全ループを使う)
    trafficMeshes.forEach((mesh, i) => {
      const bike = /(^|\/)kabu\d*\.vox$/i.test(trafficCars[i].url);   // スーパーカブはバイク
      const loop = loopDefs[i % loopDefs.length];
      const frac = (i * 0.37) % 1;         // ルート上に散らす
      placeOnLoop(loop, mesh, frac, 7 + (i % 5), bike);   // 25〜40 km/h でばらつき
    });

    const buildingMeshes = BUILDING_VOX.length
      ? await Promise.all(BUILDING_VOX.map((u) => VOX.load(u, { scale: VOXEL_SCALE })))
      : null;
    placeBuildings(buildingMeshes);
    scatterTrees([tree1, tree2], mulberry32(20260711));
    initFx();

    // ドリフトコースにも CPU 車を2台流す(グリッドの車を奪わないよう clone)
    // CPU アセットが少ない場合も、初期ロード済みの車を代替に使う。
    const driftCpuA = trafficMeshes[13] || trafficMeshes[0] || cpuMeshes[0];
    const driftCpuB = trafficMeshes[22] || trafficMeshes[1] || cpuMeshes[1] || cpuMeshes[0];
    if (driftCpuA) placeOnLoop(driftLoopPts, driftCpuA.clone(), 0.0, 8, false);
    if (driftCpuB) placeOnLoop(driftLoopPts, driftCpuB.clone(), 0.5, 7, false);

    // ワンダーランドのデモ場所は、街・外周・森林・峠から毎回ランダム。
    // 同じコースが選ばれても開始地点をずらす。
    const demoCandidates = [...loopDefs, driftLoopPts].filter((route) => route && route.length >= 2);
    const pickedDemoRoute = demoCandidates[Math.floor(Math.random() * demoCandidates.length)];
    const demoStartIndex = Math.floor(Math.random() * pickedDemoRoute.length);
    const randomDemoRoute = pickedDemoRoute
      .slice(demoStartIndex)
      .concat(pickedDemoRoute.slice(0, demoStartIndex));
    const ds = randomDemoRoute[0], dn = randomDemoRoute[1];
    player.pos.set(ds.x, courseHeightAt(ds.x, ds.z), ds.z);
    player.heading = Math.atan2(dn.x - ds.x, dn.z - ds.z);
    enterDemo(randomDemoRoute);
    window.__loading.done('main');
    window.__voxDrive = { player, aiCars, start: () => startGame(), inDemo: () => demoActive, mission };
    document.body.dataset.aiCarCount = String(aiCars.length);
    document.body.dataset.aiSpeedAverageKmh = aiCars.length
      ? (aiCars.reduce((sum, ai) => sum + ai.base * 3.6, 0) / aiCars.length).toFixed(1)
      : '0.0';
    document.body.dataset.cpuUsesPlayerCar = String(cpuCars.some((car) => {
      const file = decodeURIComponent(car.url.split('?')[0].split('/').pop() || '').toLowerCase();
      return RESERVED_VOX_FILES.has(file);
    }));
    document.body.dataset.playerTopSpeedKmh = String(PLAYER_TOP_SPEED_KMH);
    requestAnimationFrame(tick);
  }

  // ------------------------------------------------------------- demo -----
  // デモ開始: 自動運転ルートをセットしてデモ画面に入る。
  function enterDemo(route) {
    demoRoute = route && route.length >= 2 ? route : null;
    demoIdx = 1;
    demoActive = !!demoRoute;
    if (demoActive) {
      document.body.classList.add('demo');
      demoCam.nextChange = performance.now() + 6000;
      demoCam.until = 0;
    }
  }

  // ユーザー操作でデモを抜けてゲーム開始(startGame は先頭で let 宣言済み)。
  startGame = function () {
    if (!demoActive) return;
    demoActive = false;
    document.body.classList.remove('demo');
    player.vel.set(0, 0, 0);
    player.drifting = false;
    player.gear = 2;
    player.steer = 0;
    if (gameSpawn) {                 // デモの位置(コース上)から通常スポーンへ戻す
      const spawnY = Number.isFinite(gameSpawn.y)
        ? gameSpawn.y
        : courseHeightAt(gameSpawn.x, gameSpawn.z);
      player.pos.set(gameSpawn.x, spawnY, gameSpawn.z);
      player.heading = gameSpawn.heading;
    }
    cam.yaw = 0; cam.pitch = 0.34; cam.dist = 10; cam.lastDrag = 0;

    // 緊急指令の開始: プレイ開始1分後に1件目、以降は解決の1分後に次の1件。
    if (missionEnabled && mission.phase === 'off') {
      mission.queue = missionScenarios.map((_, i) => i);
      for (let i = mission.queue.length - 1; i > 0; i--) {   // シャッフル
        const j = Math.floor(Math.random() * (i + 1));
        [mission.queue[i], mission.queue[j]] = [mission.queue[j], mission.queue[i]];
      }
      mission.phase = 'waiting';
      mission.nextAt = performance.now() + 60000;
    }
  };

  // ------------------------------------------------- car2 demo (attract) --
  // タイトル5秒放置でデモ画面へ。道路中央ラインを自動走行で回遊し、
  // 何かボタン/タップでタイトルへ戻る。スワイプ(ドラッグ)はカメラ移動。
  // デモ中は10秒ごとに昼夜が切り替わる。
  let demoTapMove = 1e9;             // タップ/スワイプ判定(移動量合計)
  let demoDayNightAt = 0;            // 次に昼夜を切り替える時刻
  let demoPrevSoundMode = 0;         // デモ前の音声モード(戻すときに復元)
  function enterCar2Demo() {
    if (!CAR2_MODE || !car2AutoRoute || car2AutoRoute.length < 2 || demoActive) return false;
    // スポーンに最も近いルート地点からデモ走行を始める
    let best = 0, bestD2 = Infinity;
    for (let i = 0; i < car2AutoRoute.length; i++) {
      const d2 = (car2AutoRoute[i].x - player.pos.x) ** 2 + (car2AutoRoute[i].z - player.pos.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    const route = car2AutoRoute.slice(best).concat(car2AutoRoute.slice(0, best));
    player.vel.set(0, 0, 0);
    player.drifting = false;
    const hint = document.querySelector('#demo .hint');
    if (hint) hint.textContent = '何かボタンでタイトルへ / スワイプでカメラ';
    demoDayNightAt = performance.now() + 10000;
    bonnetView = 0;                  // デモは通常カメラで車を映す
    autoIdx = -1;                    // 自動運転をデモ開始位置から再同期
    demoPrevSoundMode = soundMode;   // デモ中の音声は車内音
    soundMode = 1;
    applySoundMode();
    enterDemo(route);
    return true;
  }
  function exitCar2Demo() {
    if (!demoActive) return;
    demoActive = false;
    document.body.classList.remove('demo');
    if (nightMode) { nightMode = false; applyNight(); }   // タイトルへは昼で戻る
    soundMode = demoPrevSoundMode;   // 音声モードをデモ前の状態へ戻す
    applySoundMode();
    player.vel.set(0, 0, 0);
    player.drifting = false;
    player.gear = 2;
    player.steer = 0;
    if (gameSpawn) {
      player.pos.set(gameSpawn.x, gameSpawn.y ?? 0, gameSpawn.z);
      player.heading = gameSpawn.heading;
      car2LastRoadPos.copy(player.pos);
    }
    cam.yaw = 0; cam.pitch = 0.34; cam.dist = 10; cam.lastDrag = 0;
    if (window.__titleT) window.__titleT.show();
  }
  window.__car2Demo = { enter: enterCar2Demo };

  // -------------------------------------------- four-course attract demo --
  function postDemoShellMessage(type) {
    if (window.parent === window) return false;
    const targetOrigin = location.origin === 'null' ? '*' : location.origin;
    window.parent.postMessage({ type }, targetOrigin);
    return true;
  }

  // スマホは操作があるまで音付き再生が許可されず、デモは放置から始まるので
  // そのままでは曲が鳴らない。デモ中の操作を外枠(デモシェル)へ伝えて音を出す。
  function notifyDemoUserGesture() {
    if (!DEMO_SEQUENCE_ACTIVE) return;
    postDemoShellMessage('vox-demo-user-gesture');
  }
  window.addEventListener('pointerdown', notifyDemoUserGesture, { capture: true });
  window.addEventListener('touchstart', notifyDemoUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', notifyDemoUserGesture, { capture: true });

  // スマホ: 曲が始まる前(デモ開始から 7 秒)に画面に触れたかを覚えておく
  let demoPageGestured = false;
  if (IS_MOBILE) {
    const markGesture = () => { demoPageGestured = true; };
    window.addEventListener('pointerdown', markGesture, { capture: true });
    window.addEventListener('touchstart', markGesture, { capture: true, passive: true });
  }
  function requestDemoBackgroundMusic() {
    if (postDemoShellMessage('vox-demo-bgm-start')) return;
    // demoShellを経由しないデバッグURLでも、指定曲の再生を試みる。
    if (document.getElementById('demo-sequence-bgm')) return;
    const frame = document.createElement('iframe');
    frame.id = 'demo-sequence-bgm';
    frame.title = 'Demo background music';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.style.cssText =
      'position:fixed;width:400px;height:300px;left:-400px;top:-400px;border:0;pointer-events:none;';
    // デモの外枠を通さず直接開いたとき(?demo=1)も、このマップの曲を鳴らす
    const vid = DEMO_MAP?.video || 'N9JN4aqMduo';
    // スマホは、触っていないページで音付きの自動再生を断られる(無音のまま止まる)。
    // そこで消音で鳴らし始め、画面に触れたときに音を出す(デモの外枠と同じやり方)。
    frame.src =
      `https://www.youtube.com/embed/${vid}`
      + `?autoplay=1&loop=1&playlist=${vid}&controls=0&playsinline=1&enablejsapi=1`
      + (IS_MOBILE && !demoPageGestured ? '&mute=1' : '')   // もう触っていれば音ありで始める
      + `&origin=${encodeURIComponent(location.origin)}`;
    document.body.appendChild(frame);
    document.body.dataset.demoBgmVolume = '80';
    const applyVolume = () => {
      const target = frame.contentWindow;
      if (!target) return;
      if (IS_MOBILE && demoPageGestured) {
        target.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), 'https://www.youtube.com');
      }
      target.postMessage(JSON.stringify({
        event: 'command',
        func: 'setVolume',
        args: [80],
      }), 'https://www.youtube.com');
      target.postMessage(JSON.stringify({
        event: 'command',
        func: 'playVideo',
        args: [],
      }), 'https://www.youtube.com');
    };
    frame.addEventListener('load', () => {
      setTimeout(applyVolume, 300);
      setTimeout(applyVolume, 1200);
      setTimeout(applyVolume, 3000);
    }, { once: true });
    if (IS_MOBILE) {
      // 画面に触れたら消音を解いて鳴らす(触るたびに送る。もう鳴っていれば何も変わらない)
      const unmute = () => {
        const target = frame.contentWindow;
        if (!target) return;
        for (const [func, args] of [['unMute', []], ['setVolume', [80]], ['playVideo', []]]) {
          target.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
        }
      };
      window.addEventListener('pointerdown', unmute, { capture: true });
      window.addEventListener('touchstart', unmute, { capture: true, passive: true });
    }
  }

  // ---- デモの見せ方: マップごとに決まった空・雲・雨・昼夜(game-config.js の DEMO_MAPS)。走っているあいだは変えない ----
  function applyDemoMapLook() {
    if (!DEMO_SEQUENCE_ACTIVE || !DEMO_MAP) return;
    if (DEMO_MAP.sky === 'music') {
      // 曲に紐づけた空(Music⇒Sky): musiclist.txt でこの曲の行に書いた空をそのまま当てる
      fetch('musiclist.txt', { cache: 'no-store' }).then((r) => r.text()).then((text) => {
        const raw = text.split(/\r?\n/).find((line) => line.includes(DEMO_MAP.video) && /「.+?」/.test(line));
        if (!raw) return;
        const label = raw.match(/「(.+?)」/);
        applyMusicEffects(parseMusicEffects(raw.slice(label.index + label[0].length)));
        document.body.dataset.demoMapLook = JSON.stringify({ ...DEMO_MAP, music: raw.trim() });
      }).catch(() => {});
      return;
    }
    const tone = (hex, hsl) => { const t = { h: 0, s: 0, l: 0 }; new THREE.Color(`#${hex}`).getHSL(t); hsl.h = t.h; hsl.s = t.s; hsl.l = clamp(t.l, 0.1, 0.98); };
    if (DEMO_MAP.top) tone(DEMO_MAP.top, weatherTopHsl);
    if (DEMO_MAP.horizon) tone(DEMO_MAP.horizon, weatherHorizonHsl);
    if (DEMO_MAP.clouds != null) weatherCloudMode = DEMO_MAP.clouds;
    weatherRain = !!DEMO_MAP.rain;
    weatherStars = !!DEMO_MAP.night;
    weatherFlatSky = false;
    nightMode = !!DEMO_MAP.night;
    applyNight();             // 空と、それに合わせた地表の明るさ
    refreshWeatherControls();
    document.body.dataset.demoMapLook = JSON.stringify(DEMO_MAP);
  }

  function setDemoRecentCourses(nextQuery) {
    const history = [...DEMO_RECENT_COURSES, COURSE_KEY].slice(-5);
    nextQuery.set('demoRecentCourses', history.join(','));
  }

  function exitDemoSequenceToTitle() {
    if (!demoActive || demoSequenceLeaving) return;
    demoSequenceLeaving = true;
    document.body.dataset.demoSequenceLeaving = 'true';
    if (postDemoShellMessage('vox-demo-exit')) return;
    location.href = location.pathname;
  }

  // デモ用の道すじ(湘南・TOKYO)。湘南は国道134号のルート(大磯行き)、TOKYO は塗ってもらった周回の道すじ。
  // どちらも無いときは始めの位置から道路をまっすぐに近い方へたどる(一方通行は向きを守る)
  async function buildOsmDemoRoute() {
    if (wakLoop) return wakLoop.points;
    try {
      // 塗ってもらった周回の道すじ(TOKYO)。tools/tokyo_demo/paint_to_route.py で作る
      if (MAP_CONFIG.demoRouteData) {
        const d = await (await fetch(MAP_CONFIG.demoRouteData)).json();
        return d.loop.map(([x, z]) => ({ x, z }));
      }
      if (MAP_CONFIG.routeData) {
        const d = await (await fetch(MAP_CONFIG.routeData)).json();
        return d.west.map(([x, z]) => ({ x, z }));
      }
      const roads = (await (await fetch(MAP_CONFIG.cityData)).json()).roads.filter((r) => !r.bridge && r.pts.length >= 2 && !['service', 'footway', 'path', 'track'].includes(r.kind));
      const key = ([x, z]) => `${Math.round(x)},${Math.round(z)}`, at = new Map();
      roads.forEach((r, ri) => r.pts.forEach((p, k) => { if (k === 0 || k === r.pts.length - 1) { const q = key(p); if (!at.has(q)) at.set(q, []); at.get(q).push([ri, k]); } }));
      // 始め: いちばん近い道路の区間と、車の向きに合う向き
      let best = null; const px = player.pos.x, pz = player.pos.z, hx = Math.sin(player.heading), hz = Math.cos(player.heading);
      roads.forEach((r, ri) => { for (let k = 0; k + 1 < r.pts.length; k++) { const [ax, az] = r.pts[k], [bx, bz] = r.pts[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)), d = Math.hypot(ax + dx * t - px, az + dz * t - pz); if (!best || d < best.d) best = { d, ri, k, fwd: dx * hx + dz * hz >= 0 }; } });
      if (!best) return null;
      const pts = []; let ri = best.ri, fwd = best.fwd, k = best.k, len = 0, guard = 0;
      while (len < 3000 && guard++ < 400) {
        const r = roads[ri], seq = fwd ? r.pts.slice(k + 1) : r.pts.slice(0, k + 1).reverse();
        for (const p of seq) { if (pts.length) len += Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]); pts.push(p); }
        const end = pts[pts.length - 1], prev = pts[pts.length - 2] || end, dir = Math.atan2(end[0] - prev[0], end[1] - prev[1]);
        let next = null;
        for (const [rj, kk] of at.get(key(end)) || []) {
          if (rj === ri) continue; const q = roads[rj], f = kk === 0; if (q.oneway && !f) continue;
          const a2 = f ? q.pts[1] : q.pts[q.pts.length - 2], turn = Math.abs(Math.atan2(Math.sin(Math.atan2(a2[0] - end[0], a2[1] - end[1]) - dir), Math.cos(Math.atan2(a2[0] - end[0], a2[1] - end[1]) - dir)));
          if (turn < 1.0 && (!next || turn < next.turn)) next = { rj, f, turn };
        }
        if (!next) break;
        ri = next.rj; fwd = next.f; k = fwd ? 0 : roads[ri].pts.length - 1;
      }
      const out = pts.map(([x, z]) => ({ x, z }));   // 道路の中心線(始めの道は一方通行 3 車線の真ん中)
      return out.length >= 2 ? out : null;
    } catch { return null; }
  }

  function enterDemoSequence() {
    if (!DEMO_SEQUENCE_ACTIVE || !car2AutoRoute || car2AutoRoute.length < 2) return false;
    demoSequenceStartedAt = performance.now();
    demoSequenceActionCount = 0;
    demoSequenceLeaving = false;
    autoIdx = -1;
    autoDrive = false;
    bonnetView = 0;
    cam.yaw = 0;
    cam.pitch = 0.34;
    cam.dist = 11;
    cam.lastDrag = 0;
    demoCamCycleAt = performance.now();   // 第三者視点のアングル切り替えは真後ろから
    if (nightMode) {
      nightMode = false;
      applyNight();
    }
    if (MAP_CONFIG.autoDriveMode === 'indyBankDrift') snapPlayerToIndyAutoRoute();
    if (wakLoop) joinWakLoop();
    const hint = document.querySelector('#demo .hint');
    if (hint) {
      hint.textContent = IS_MOBILE
        ? `スワイプでカメラ / タップで視点${AKAGI_COURSE ? '・昼夜' : ''}切替`
        : `ドラッグ：カメラ移動 クリック：${AKAGI_COURSE ? '視点・昼夜' : 'アングル'}変更`;
    }
    enterDemo(car2AutoRoute);
    // 操作の説明は始めに少し見せて、触らなければ「戻る」と同じく消す(触ると出る)
    clearTimeout(demoBackButtonHideTimer);
    demoBackButtonHideTimer = setTimeout(() => setDemoButtonsVisible(false), DEMO_BACK_BUTTON_LINGER_MS);
    if (DEMO_STAY) {
      // コース選択から開いたデモ: 「Demo」は出さない。触って操作の説明が出る時だけ、その上に「PC PLAY ONLY」を出す
      const word = document.querySelector('#demo .word');
      if (word) {
        word.textContent = 'PC PLAY ONLY';
        word.classList.add('pc-only');
        word.style.opacity = '0';
      }
    }
    document.body.dataset.demoSequence = 'true';
    document.body.dataset.demoSequenceStage = String(DEMO_SEQUENCE_STAGE);
    document.body.dataset.demoSequenceCourse = COURSE_KEY;
    document.body.dataset.demoSequenceElapsed = '0.0';
    document.body.dataset.demoBgmDelayMs = '7000';
    applyDemoMapLook();   // このマップの空・雲・雨・昼夜
    setTimeout(() => {
      if (demoActive && DEMO_SEQUENCE_ACTIVE && !demoSequenceLeaving) {
        requestDemoBackgroundMusic();
      }
    }, 7000);
    return true;
  }

  // デモ画面はドラッグでカメラを動かせるが、その操作はブラウザの音声ロックを
  // 解除する(AUDIO.unlock)ため、以降エンジン音が鳴り続けてしまう。コースが
  // 切り替わる(ページ再読込)と消えるが、曲3は海岸線に留まるので消えない。
  // そこで「デモがカメラアングルを強制的に切り替える」タイミングで音を戻す。
  function resetDemoEngineSound() {
    if (!DEMO_SEQUENCE_ACTIVE || !demoActive) return;
    demoCamUserHeld = false;
    stopInterior();
    AUDIO.silence();
    document.body.dataset.demoEngineSoundResets = String(
      Number(document.body.dataset.demoEngineSoundResets || 0) + 1
    );
  }

  // デモの演出によるカメラ視点(V相当)の強制切り替え。
  function switchDemoCameraView() {
    switchBonnetView();
    resetDemoEngineSound();
  }

  function advanceDemoSequence() {
    if (demoSequenceLeaving) return;
    demoSequenceLeaving = true;
    // 直近5コースと現在のコースを除外してランダム選択する。
    const candidates = DEMO_SEQUENCE
      .map((course, stage) => ({ course, stage }))
      .filter(({ course }) => !DEMO_BLOCKED_COURSES.has(course));
    const selected = candidates[Math.floor(Math.random() * candidates.length)];
    const nextStage = selected.stage;
    const nextCourse = selected.course;
    const carKeys = Object.keys(CAR_CONFIGS), nextCar = carKeys[Math.floor(Math.random() * carKeys.length)];
    const nextQuery = new URLSearchParams();
    nextQuery.set('car', nextCar);
    nextQuery.set('course', nextCourse);
    nextQuery.set('demo', '1');
    nextQuery.set('demoStage', String(nextStage));
    setDemoRecentCourses(nextQuery);
    if (DEMO_EMBEDDED) nextQuery.set('demoEmbedded', '1');
    if (DEBUG_MAP) nextQuery.set('debugMap', '1');
    document.body.dataset.demoNextCar = nextCar;
    // 次のマップへは中から移るので、タイトルへ戻されないよう印を残す(index.html の markInAppNav と同じ)
    try { sessionStorage.setItem('car2026.inAppNav', String(Date.now())); } catch { /* 使えなければ確かめない */ }
    nextQuery.set('t', String(Date.now()));   // 古いページを使い回さないように(index.html の fresh と同じ)
    location.replace(`${location.pathname}?${nextQuery}`);
  }

  function updateDemoSequence(now) {
    if (!demoActive || !DEMO_SEQUENCE_ACTIVE || demoSequenceLeaving) return;
    const elapsed = Math.max(0, (now - demoSequenceStartedAt) / 1000);
    document.body.dataset.demoSequenceElapsed = elapsed.toFixed(1);
    // デモ中のエンジン音は、視点が「主観のボンネットあり」(V=1)の時だけ鳴らす
    AUDIO.setEngineMuted(soundMode !== 0 || bonnetView !== 1);

    // 海岸線と森林地帯は、カメラを切り替えて見せる(空・昼夜はマップごとに決まっていて変えない)
    if (COURSE_KEY === 'sea') {
      const expectedViews = Math.min(2, Math.floor(elapsed / 5));
      while (demoSequenceActionCount < expectedViews) {
        switchDemoCameraView();             // V相当: 5秒/10秒
        demoSequenceActionCount++;
      }
    } else if (COURSE_KEY === 'forest') {
      if (elapsed >= 10 && demoSequenceActionCount === 0) {
        switchDemoCameraView();             // V相当: 10秒
        demoSequenceActionCount = 1;
      }
    }
    document.body.dataset.demoSequenceActions = String(demoSequenceActionCount);
    // 2 分たったら次のマップ。デモの外枠の中では、外枠が曲と一緒に次のマップへ移すので、ここでは移さない
    // コース選択から開いたデモ(DEMO_STAY)は、「戻る」を押すまでこのマップのまま
    if (!DEMO_EMBEDDED && !DEMO_STAY && elapsed >= DEMO_SEQUENCE_STAGE_MS / 1000) advanceDemoSequence();
  }

  // ルートを追い、コーナーでは積極的にサイドブレーキでドリフトする自動運転。
  function demoAutopilot() {
    const wp = demoRoute[demoIdx];
    const dx = wp.x - player.pos.x, dz = wp.z - player.pos.z;
    // car2の一本道: ループ継ぎ目で次の目標が遠い間は直進し、ワープ後に再開
    if (CAR2_MODE && dx * dx + dz * dz > 80 * 80) {
      return { throttle: true, brake: false, handbrake: false, steer: 0 };
    }
    if (dx * dx + dz * dz < 9 * 9) demoIdx = (demoIdx + 1) % demoRoute.length;
    let diff = Math.atan2(dx, dz) - player.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const speed = player.vel.length();
    return {
      throttle: true,
      brake: false,
      handbrake: Math.abs(diff) > 0.35 && speed > 7,   // コーナーでドリフト
      steer: clamp(diff * 1.6, -1, 1),
    };
  }

  // ------------------------------------------------------------- music ----
  // M: 音楽選択モード。musiclist.txt の「」内をリスト表示し、↑↓で選択・
  // Enterで再生・Mで閉じる。開いている間は運転(シミュレーション)を停止する。
  // 行内の「」ラベルと URL 以外の文言(色コード等)は無視する。
  // YouTube は IFrame API、ネットラジオは HTMLAudio(HLS は hls.js)で再生。
  let musicMode = false;
  let musicItems = [];
  let musicSel = 0;
  let musicMenuEl = null;
  let musicListEl = null;
  let toggleMusicSearch = () => {};   // コントロールパネルの曲検索(パネル作成時に差し替え)
  let controlPanelTab = 'music';
  let controlPanelMusicPage = null;
  let controlPanelWeatherPage = null;
  let controlPanelMusicTab = null;
  let controlPanelWeatherTab = null;
  let weatherColorModeLabel = null;
  // スライダーで作った色を、そのままmusiclist.txtへ書ける形で見せる。
  let weatherColorCodeEl = null;
  let weatherHueInput = null;
  let weatherSatInput = null;
  let weatherLightInput = null;
  let weatherSkyColorButton = null;
  let weatherHorizonColorButton = null;
  let weatherRainButton = null;
  let weatherStarButton = null;
  let weatherMusicSkyButton = null;
  let weatherCloudButton = null;
  let musicAudio = null;
  let musicHls = null;
  let musicVolume = 0.8;
  // 曲ごとの音量補正。曲が終わったら1.0へ戻す。
  let musicTrackVolumeScale = 1;
  let engineVolume = 1.0;
  let ytPlayer = null;
  let ytHolder = null;
  let ytPlayerReady = false;
  let ytApiRequested = false;

  // 曲名「」のあとに書かれた演出指示を読む。書式は musiclist.txt を参照。
  //   #rrggbb / 空#rrggbb : 空色    地平線#rrggbb : 地平線色
  //     色相・彩度・明るさをそのまま当てる。曲が終われば元の設定へ戻る。
  //   単色      : 空のグラデーションをやめ、地平線色と上空色をベタ塗りで分ける
  //   音量±N%  : その曲の間だけ音量を上げ下げする
  //   開始N秒   : 頭からではなくN秒目から流す
  //   夜        : 夜間モード(Nキー)にする
  //   星 / 雨   : 星・雨を出す
  //   雲1 / 雲2 : 2種類ある雲のどちらかを出す
  //   P / PP    : ライトを点ける / 消す(Pボタンと同じ。すでにその状態ならそのまま)
  function parseMusicEffects(tail) {
    const effects = {};
    for (const token of String(tail).trim().split(/[\s　]+/)) {
      let matched;
      if ((matched = token.match(/^地平線#([0-9a-fA-F]{6})$/))) {
        effects.horizonHex = matched[1];
      } else if ((matched = token.match(/^(?:空)?#([0-9a-fA-F]{6})$/))) {
        effects.skyHex = matched[1];
      } else if ((matched = token.match(/^音量([+\-]?\d+)[%％]$/))) {
        effects.volumePercent = Number(matched[1]);
      } else if ((matched = token.match(/^開始(\d+)秒$/))) {
        effects.startSeconds = Number(matched[1]);
      } else if (token === '単色') {
        effects.monotone = true;
      } else if (token === '夜') {
        effects.night = true;
      } else if (token === '星') {
        effects.stars = true;
      } else if (token === '雨') {
        effects.rain = true;
      } else if ((matched = token.match(/^雲([12])$/))) {
        effects.cloudMode = Number(matched[1]);
      } else if (/^[PpＰｐ]$/.test(token)) {
        effects.lamp = true;
      } else if (/^[PpＰｐ]{2}$/.test(token)) {
        effects.lamp = false;
      }
    }
    return Object.keys(effects).length ? effects : null;
  }

  async function loadMusicList() {
    try {
      const res = await fetch('musiclist.txt', { cache: 'no-store' });
      if (!res.ok) return;
      for (const raw of (await res.text()).split(/\r?\n/)) {
        const label = raw.match(/「(.+?)」/);
        if (!label) {
          // URLも「」も無い行(●●●●ラジオ●●●●などの見出し)はそのまま表示する。
          // 選択しても何も起きない(playCurrentがURL無しを再生しないため)。
          const trimmed = raw.trim();
          if (trimmed && !/https?:\/\//.test(trimmed)) {
            musicItems.push({ label: trimmed, url: null, type: 'header' });
          }
          continue;
        }
        const url = (raw.match(/https?:\/\/[^\s「」]+/) || [null])[0];
        const type = url
          ? (/youtube\.com|youtu\.be/.test(url) ? 'yt' : 'radio')
          : 'playlist';
        const effects = parseMusicEffects(raw.slice(label.index + label[0].length));
        musicItems.push({ label: label[1], url, type, effects });
      }
      document.body.dataset.musicItemCount = String(musicItems.length);
    } catch (_) { /* 音楽リストが無くても走行には影響しない */ }
  }

  // 実際に鳴らす音量。ユーザー設定に、その曲の補正を掛けたもの。
  function musicOutputVolume() {
    return clamp(musicVolume * musicTrackVolumeScale, 0, 1);
  }

  function applyMusicVolume() {
    const volume = musicOutputVolume();
    if (musicAudio) musicAudio.volume = volume;
    if (ytPlayer && ytPlayer.setVolume) ytPlayer.setVolume(Math.round(volume * 100));
  }

  // 再生中は画面最下部中央に「」の中身を青緑色で表示する(G の表示切替で消える)。
  let nowPlayingEl = null;
  let nowPlayingText = '';
  function updateNowPlayingVisibility() {
    // 音楽(曲名)表示は hudState 0/1/3 のとき(2=スピードのみ, 4=何もなし)
    const musicVisible = hudState === 0 || hudState === 1 || hudState === 3;
    if (nowPlayingEl) {
      nowPlayingEl.style.display = (nowPlayingText && musicVisible) ? 'block' : 'none';
    }
  }
  function setNowPlaying(text) {
    nowPlayingText = text || '';
    if (!nowPlayingEl) {
      // 大きめ・細字・くっきりした青緑。にじむ影ではなく締まった輪郭で読ませる。
      nowPlayingEl = document.createElement('div');
      nowPlayingEl.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);'
        + 'z-index:5;color:#00ffd5;font-weight:400;font-size:21px;letter-spacing:1.5px;'
        + 'text-shadow:0 1px 2px rgba(0,0,0,0.95),0 0 1px rgba(0,0,0,0.9);'
        + 'pointer-events:none;white-space:nowrap;'
        + 'font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif;';
      document.body.appendChild(nowPlayingEl);
    }
    nowPlayingEl.textContent = nowPlayingText ? '♪ ' + nowPlayingText : '';
    updateNowPlayingVisibility();
  }

  // 曲ごとの演出は、当てる前の状態を控えておき、曲が終わったらそこへ戻す。
  // 曲をまたぐ時も一度戻してから次の曲の指示を当てるので、効果は積み重ならない。
  let musicEffectSaved = null;
  // 今かかっている曲の指示。Music⇒Skyの入切で当て直すために覚えておく。
  let musicCurrentEffects = null;
  // 切ると、曲の空色指定で空が変わらなくなる(自分の調整だけが効く)。
  let musicSkyEnabled = true;

  function restoreMusicEffects() {
    if (!musicEffectSaved) return;
    const saved = musicEffectSaved;
    musicEffectSaved = null;
    weatherTopHsl.h = saved.topH;
    weatherTopHsl.s = saved.topS;
    weatherTopHsl.l = saved.topL;
    weatherHorizonHsl.h = saved.horizonH;
    weatherHorizonHsl.s = saved.horizonS;
    weatherHorizonHsl.l = saved.horizonL;
    weatherRain = saved.rain;
    weatherStars = saved.stars;
    weatherCloudMode = saved.cloudMode;
    weatherFlatSky = saved.flatSky;
    musicTrackVolumeScale = 1;
    applyMusicVolume();
    if (!OSAKA_COURSE) nightMode = saved.night;   // 大阪: N の切りかえは曲が変わってもそのまま(次に N を押すまで。利用者の指示)
    // 空だけでなく地表の明るさもやり直す。applyWeatherSky だけだと空が明るく
    // 戻っても道路や車が暗いままになる（明暗に応じた照明は applyNight が持つ）。
    applyNight();
    // 曲の P / PP で変えたライトも、曲の前の状態へ戻す。
    lampOverride = saved.lampOverride;
    refreshLampVisibility();
    refreshWeatherControls();
    document.body.dataset.musicTrackEffects = '';
    document.body.dataset.weatherFlatSky = String(weatherFlatSky);
  }

  function applyMusicEffects(effects) {
    restoreMusicEffects();
    musicCurrentEffects = effects || null;
    if (!effects) return;
    musicEffectSaved = {
      topH: weatherTopHsl.h, topS: weatherTopHsl.s, topL: weatherTopHsl.l,
      horizonH: weatherHorizonHsl.h, horizonS: weatherHorizonHsl.s,
      horizonL: weatherHorizonHsl.l,
      rain: weatherRain, stars: weatherStars, cloudMode: weatherCloudMode,
      flatSky: weatherFlatSky, night: nightMode, lampOverride,
    };
    // 指定色をそのまま当てる。明るさも曲の指定に従う。以前は明るさだけ
    // 残していたが、手で暗くしたあと曲を変えるとその暗さが居座り、次の曲の
    // 指定どおりにならなかった。明るさはパネルの明暗メーターと同じ範囲へ収める。
    const applyTone = (hex, hsl) => {
      const tone = { h: 0, s: 0, l: 0 };
      new THREE.Color(`#${hex}`).getHSL(tone);
      hsl.h = tone.h;
      hsl.s = tone.s;
      hsl.l = clamp(tone.l, 0.1, 0.98);
    };
    // Music⇒Skyを切っている間は、見え方に関わる指示を一切当てない。
    // 音量だけは切っていても常に効かせる。
    if (musicSkyEnabled) {
      if (effects.skyHex) applyTone(effects.skyHex, weatherTopHsl);
      if (effects.horizonHex) applyTone(effects.horizonHex, weatherHorizonHsl);
      // 単色は色をいじらず、空の描き方をベタ塗り2色へ切り替える。
      if (effects.monotone) weatherFlatSky = true;
      if (effects.rain) weatherRain = true;
      if (effects.stars) weatherStars = true;
      if (effects.cloudMode) weatherCloudMode = effects.cloudMode;
    }
    if (effects.volumePercent) {
      musicTrackVolumeScale = clamp(1 + effects.volumePercent / 100, 0, 2);
    }
    applyMusicVolume();
    // 夜指定の曲は夜間モードへ。
    if (musicSkyEnabled && effects.night && !OSAKA_COURSE) nightMode = true;
    // 夜指定でなくても applyNight を通す。曲の指定で明暗が下がったときに
    // 地表の照明もそれに追随させるため（applyWeatherSky だけだと空しか変わらず、
    // 明暗10%の曲でも道路や車が昼のまま明るく残ってしまう）。
    applyNight();
    // P / PP: 空の明暗で決まる自動点灯より後に、指定どおりの点灯状態へそろえる。
    if (musicSkyEnabled && effects.lamp !== undefined) {
      lampOverride = effects.lamp === autoVehicleLightsVisible() ? null : effects.lamp;
      refreshLampVisibility();
    }
    refreshWeatherControls();
    document.body.dataset.musicTrackEffects = JSON.stringify(effects);
    document.body.dataset.weatherFlatSky = String(weatherFlatSky);
  }

  function stopMusic() {
    restoreMusicEffects();
    if (musicHls) { musicHls.destroy(); musicHls = null; }
    if (musicAudio) { musicAudio.pause(); musicAudio = null; }
    clearTimeout(ytWatchTimer);
    if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo();
  }

  // 再生中の項目を再生する。終了したら次の再生可能な曲へ自動で進む。
  // YouTube側で埋め込み禁止になった曲は、自動的に次の曲へ送る。
  let musicAutoAdvance = false;
  let musicSkipAttempts = 0;
  // quiet: 準備中の表示を出さない(ぐんまーのアクセル連動再生用)。
  let musicAutoQuiet = false;
  // keepSky: 曲の空の指示を当てず、音量・開始位置だけ使う(ルート66の既定曲)。
  function playCurrent(isAuto, quiet = false, keepSky = false) {
    musicAutoQuiet = quiet;
    const it = musicItems[musicSel];
    if (!it || !it.url) return false;
    musicAutoAdvance = !!isAuto;
    if (!musicAutoAdvance) musicSkipAttempts = 0;
    stopMusic();
    if (it.type === 'yt') {
      // YouTube API の初回読込みがまだ終わっていない場合はメニューを閉じない。
      // 準備完了後の次の決定操作を、音付き再生のユーザー操作として使う。
      if (!playYouTube(it.url, it.effects?.startSeconds, quiet)) {
        if (!quiet) setNowPlaying(it.label + '（準備中）');
        musicMenuRefresh();
        return false;
      }
    } else {
      playRadio(it.url, it.effects?.startSeconds);
    }
    // 鳴らし始められた時だけ演出を当てる。準備中で抜けた場合は当てない。
    const effects = keepSky && it.effects
      ? Object.fromEntries(Object.entries(it.effects)
        .filter(([key]) => key === 'volumePercent' || key === 'startSeconds'))
      : it.effects;
    applyMusicEffects(effects && Object.keys(effects).length ? effects : null);
    setNowPlaying(it.label);
    musicMenuRefresh();
    return true;
  }
  // ぐんまー・赤城山・榛名山・嵐が丘・ルート66: 最初にアクセルを踏んだとき、musiclist.txt のコースの曲を流す。
  // すでに別の曲を流していれば邪魔しない。YouTubeの準備中は1秒おきに再試行する。
  // 街並み(neo)は既定の曲なし。
  // 阪神高速: 3 曲から 1 曲をランダムに(どれも 1/3。利用者の指示)
  const OSAKA_THEMES = ['上田正樹,悲しい色やね (1983)', 'やしきたかじん,やっぱ好きやねん (1986)', '海原千里・万里,大阪ラプソディー (1976)'];
  const OSAKA_THEME_PICK = OSAKA_THEMES[Math.floor(Math.random() * OSAKA_THEMES.length)];
  const GUNMA_THEME_LABEL = {
    gunma: 'Yellow Magic Orchestra,Tong Poo (1978)',
    akagi: 'NIKO,Night of Fire (1997)',
    haruna: "Max Coveri,Running In The 90's (1998)",
    harunaRetro: "Max Coveri,Running In The 90's (1998)",
    moor: 'Ryuichi Sakamoto,Wuthering Heights (1992)',
    route66: 'David Ferguson,The Housebuilding Song (2021)',
    route66Original: 'David Ferguson,The Housebuilding Song (2021)',
    harunako: 'Akira Senju,The Mystery Of Rampo (1995)',
  }[COURSE_KEY] ?? (COURSE_KEY === 'osaka' ? OSAKA_THEME_PICK : null);
  // ルート66はステージ既定の空のまま流す(曲の空色は当てない)。
  const GUNMA_THEME_KEEP_SKY = ROUTE66_COURSE || DESERT_COURSE;
  let gunmaThemeDone = false;
  let gunmaThemeRetryAt = 0;
  function startGunmaTheme() {
    if (gunmaThemeDone || performance.now() < gunmaThemeRetryAt) return;
    let label = GUNMA_THEME_LABEL;
    if (COURSE_KEY === 'osaka') { const ok = OSAKA_THEMES.filter((l) => musicItems.some((it) => it.label === l)); if (ok.length && !ok.includes(label)) label = ok[Math.floor(Math.random() * ok.length)]; }   // リストにない曲なら、ある曲から
    const idx = musicItems.findIndex((it) => it.label === label);
    if (idx < 0 || (nowPlayingText && !nowPlayingText.startsWith(label))) {
      gunmaThemeDone = true;
      return;
    }
    musicSel = idx;
    if (playCurrent(false, true, GUNMA_THEME_KEEP_SKY)) {
      gunmaThemeDone = true;
      document.body.dataset.gunmaThemeStarted = 'true';
    } else {
      gunmaThemeRetryAt = performance.now() + 1000;
    }
  }
  function playNext(isAuto = true) {
    for (let step = 1; step <= musicItems.length; step++) {
      const idx = (musicSel + step) % musicItems.length;
      if (musicItems[idx].url) { musicSel = idx; playCurrent(isAuto); return; }
    }
  }
  function playPrev() {
    for (let step = 1; step <= musicItems.length; step++) {
      const idx = (musicSel - step + musicItems.length * 2) % musicItems.length;
      if (musicItems[idx].url) { musicSel = idx; playCurrent(); return; }
    }
  }
  // 再生エラー時の共通処理(YouTube・ラジオ共用)
  function handlePlaybackError() {
    const it = musicItems[musicSel];
    const label = it ? it.label : '';
    musicSkipAttempts++;
    if (musicSkipAttempts >= Math.min(20, musicItems.length)) {
      musicToast('⚠ 再生可能な曲が見つかりません');
      setNowPlaying(label + '（エラー）');
      musicSkipAttempts = 0;
      return;
    }
    musicToast('⚠ 「' + label + '」は再生禁止のため次の曲へ');
    playNext(true);
  }

  // スキップ等の通知を曲名表示の少し上に数秒だけ出す。
  let musicToastEl = null;
  let musicToastTimer = 0;
  function musicToast(text) {
    // アクセル連動の自動再生中は、再生前の案内を一切出さない。
    if (musicAutoQuiet) return;
    if (!musicToastEl) {
      musicToastEl = document.createElement('div');
      musicToastEl.style.cssText = 'position:fixed;left:50%;bottom:44px;transform:translateX(-50%);'
        + 'z-index:5;color:#ffb14a;font-size:14px;letter-spacing:1px;'
        + 'text-shadow:0 1px 2px rgba(0,0,0,0.9);pointer-events:none;white-space:nowrap;'
        + 'font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif;';
      document.body.appendChild(musicToastEl);
    }
    musicToastEl.textContent = text;
    musicToastEl.style.display = 'block';
    clearTimeout(musicToastTimer);
    musicToastTimer = setTimeout(() => { musicToastEl.style.display = 'none'; }, 4000);
  }

  // J/K/L: 10秒巻き戻し / 再生・一時停止 / 10秒早送り。運転中も有効。
  function musicSeek(sec) {
    if (musicAudio) {
      try { musicAudio.currentTime = Math.max(0, musicAudio.currentTime + sec); } catch (_) {}
    } else if (ytPlayer && ytPlayer.getCurrentTime) {
      ytPlayer.seekTo(Math.max(0, ytPlayer.getCurrentTime() + sec), true);
    }
  }
  function musicTogglePlay() {
    if (musicAudio) {
      if (musicAudio.paused) musicAudio.play().catch(() => {});
      else musicAudio.pause();
    } else if (ytPlayer && ytPlayer.getPlayerState) {
      const state = ytPlayer.getPlayerState();
      clearTimeout(ytWatchTimer);   // K で止めた・動かした時は、頼み直しをやめる
      if (state === 1 || state === 3) ytPlayer.pauseVideo();   // 再生/バッファ中は停止
      else ytPlayer.playVideo();
    }
  }

  function playRadio(url, startSeconds) {
    musicAudio = new Audio();
    musicAudio.volume = musicOutputVolume();
    musicAudio.addEventListener('ended', playNext);   // 終了で次の曲へ
    musicAudio.addEventListener('error', handlePlaybackError);
    // 「開始N秒」の曲は頭出しをしてから鳴らす。URLの #t=N は読み込み前から効く。
    // 生放送のように飛べない音源では単に無視される。
    const seekable = startSeconds > 0 && !/#/.test(url);
    const srcUrl = seekable ? `${url}#t=${startSeconds}` : url;
    // #t= を解釈しないブラウザ向けの保険。飛べる状態になった時に一度だけ送る。
    if (startSeconds > 0) {
      const seekOnce = () => {
        if (musicAudio.currentTime >= startSeconds || !musicAudio.seekable?.length) return;
        try { musicAudio.currentTime = startSeconds; } catch (_) { /* 飛べない音源 */ }
      };
      musicAudio.addEventListener('loadedmetadata', seekOnce);
      musicAudio.addEventListener('canplay', seekOnce, { once: true });
    }
    const start = () => musicAudio && musicAudio.play().catch((e) => console.warn('ラジオを再生できませんでした:', url, e));
    if (/\.m3u8/.test(url)) {
      // HLS ストリームはブラウザ単体で鳴らないため hls.js を遅延読み込み
      const ready = () => {
        if (window.Hls && window.Hls.isSupported()) {
          musicHls = new window.Hls();
          musicHls.loadSource(url);
          musicHls.attachMedia(musicAudio);
          start();
        } else { musicAudio.src = srcUrl; start(); }
      };
      if (window.Hls) ready();
      else {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1';
        script.onload = ready;
        script.onerror = () => { musicAudio.src = srcUrl; start(); };
        document.head.appendChild(script);
      }
    } else {
      musicAudio.src = srcUrl;
      start();
    }
  }

  function youtubeId(url) {
    const m = url.match(/[?&]v=([\w-]{11})/) || url.match(/youtu\.be\/([\w-]{11})/);
    return m ? m[1] : null;
  }
  let ytPendingId = null;
  let ytCurrentId = null;            // 直近に再生を要求した動画ID
  let ytStarted = false, ytWatchTimer = 0;   // 頼んだ曲が本当に鳴り始めたか
  // 題名は出ているのに鳴らないことがあるので、鳴り始めるまで 2.5 秒おきに見て、鳴っていなければ頼み直す(4 回まで)
  function watchYouTube(id, start, tries = 0) {
    clearTimeout(ytWatchTimer);
    ytWatchTimer = setTimeout(() => {
      if (ytStarted || ytCurrentId !== id || musicAudio || document.body.dataset.youtubePlayer === 'autoplay-blocked') return;
      if (youtubeId(musicItems[musicSel]?.url || '') !== id) return;   // ほかの曲を選んだ・止めた
      let state = -1; try { state = ytPlayer.getPlayerState(); } catch (_) { /* 準備中 */ }
      if (state === 3 && tries < 2) { watchYouTube(id, start, tries + 1); return; }   // 読み込んでいる途中は、もう少し待つ
      if (tries >= 4) {   // 操作がないと鳴らせないブラウザ: 次にアクセルを踏んだ時に、もう一度コースの曲を頼む
        if (musicItems[musicSel]?.label === nowPlayingText && GUNMA_THEME_LABEL && document.body.dataset.gunmaThemeStarted === 'true') { gunmaThemeDone = false; gunmaThemeRetryAt = performance.now() + 1000; }
        return;
      }
      document.body.dataset.youtubeRetry = String(tries + 1);
      ytPlayer.setVolume(Math.round(musicOutputVolume() * 100)); ytPlayer.loadVideoById(start ? { videoId: id, startSeconds: start } : id);
      watchYouTube(id, start, tries + 1);
    }, 2500);
  }
  function ensureYouTubeHolder() {
    if (!ytHolder) {
      // 音声再生のみ: プレイヤーは縮小せずフルサイズのまま画面外に置く。
      // 1px化や opacity:0 だと「隠された埋め込み」とみなされ、音楽系動画が
      // エラー150(再生拒否)になりやすい(shuto で実績のある方式に合わせる)。
      ytHolder = document.createElement('div');
      ytHolder.style.cssText = 'position:fixed;top:-400px;left:-400px;'
        + 'width:400px;height:300px;pointer-events:none;';
      const inner = document.createElement('div');
      inner.id = 'yt-player';
      ytHolder.appendChild(inner);
      document.body.appendChild(ytHolder);
    }
  }

  function prepareYouTubePlayer() {
    ensureYouTubeHolder();

    const create = () => {
      if (ytPlayer || !window.YT || !window.YT.Player) return;
      // 動画を指定せずプレイヤーだけ先に用意する。選曲決定時の
      // loadVideoById / playVideo がユーザー操作の最中に走るようにする。
      ytPlayer = new window.YT.Player('yt-player', {
        width: 400, height: 300,
        playerVars: {
          autoplay: 0,
          controls: 0,
          fs: 0,
          playsinline: 1,
          origin: location.origin,
        },
        events: {
          onReady: (ev) => {
            ytPlayerReady = true;
            ev.target.setVolume(Math.round(musicOutputVolume() * 100));
            const iframe = ev.target.getIframe ? ev.target.getIframe() : null;
            if (iframe) {
              iframe.setAttribute(
                'allow',
                'autoplay; encrypted-media; picture-in-picture'
              );
              iframe.referrerPolicy = 'strict-origin-when-cross-origin';
            }
            document.body.dataset.youtubePlayer = 'ready';
            if (ytPendingId && musicAutoQuiet) gunmaThemeRetryAt = 0;   // コースの曲: 仮置きせず、すぐ頼み直す(仮置きした曲への再生の頼みは、無視されることがある)
            else if (ytPendingId) {
              ev.target.cueVideoById(ytPendingId);
              musicToast('♪ プレイヤー準備完了：もう一度決定すると再生');
            }
          },
          // 再生終了(state=0)で次の曲を自動再生
          onStateChange: (ev) => {
            document.body.dataset.youtubeState = String(ev.data);
            if (ev.data === 1) {
              ytStarted = true;
              document.body.dataset.youtubePlayer = 'playing';
              musicSkipAttempts = 0;
              musicAutoQuiet = false;
            }
            if (ev.data === 0) playNext();
          },
          // ブラウザが音付き自動再生と判断した場合は、黙ったままにせず
          // 選曲画面へ戻し、次の決定操作で確実に playVideo() を呼ぶ。
          onAutoplayBlocked: () => {
            document.body.dataset.youtubePlayer = 'autoplay-blocked';
            // 自動再生のときは選曲画面を開かず、次のアクセル操作で黙って再試行する。
            if (musicAutoQuiet) {
              gunmaThemeDone = false;
              gunmaThemeRetryAt = performance.now() + 1000;
              return;
            }
            musicToast('♪ 再生が制限されました：選択曲をもう一度決定');
            openMusicMenu();
          },
          // 再生できない動画は通知を出して次の曲へスキップ。
          // 切替前の動画のエラーを選択曲のエラーと誤認しないよう、
          // エラー対象のIDを確認する。
          onError: (ev) => {
            document.body.dataset.youtubeError = String(ev.data);
            let errorVideoId = null;
            try {
              errorVideoId = ytPlayer && ytPlayer.getVideoData
                ? ytPlayer.getVideoData().video_id : null;
            } catch (_) { /* 取得できない場合は選択曲のエラーとして扱う */ }
            if (errorVideoId && ytCurrentId && errorVideoId !== ytCurrentId) {
              console.warn('YouTube再生エラー(対象外の動画のため無視):', ev.data, errorVideoId);
              return;
            }
            console.warn('YouTube再生エラー:', ev.data);
            handlePlaybackError();
          },
        },
      });
    };
    if (window.YT && window.YT.Player) create();
    else if (!ytApiRequested) {
      ytApiRequested = true;
      const script = document.createElement('script');
      script.id = 'yt-api';
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => {
        ytApiRequested = false;
        document.body.dataset.youtubePlayer = 'api-error';
        musicToast('⚠ YouTubeプレイヤーを読み込めません');
      };
      document.head.appendChild(script);
      window.onYouTubeIframeAPIReady = create;
    }
  }

  function playYouTube(url, startSeconds, quiet = false) {
    const id = youtubeId(url);
    if (!id) return false;
    ytCurrentId = id;
    ytPendingId = id;
    prepareYouTubePlayer();
    if (!ytPlayerReady || !ytPlayer) {
      document.body.dataset.youtubePlayer = 'preparing';
      if (!quiet) musicToast('♪ YouTubeプレイヤーを準備中…');
      return false;
    }

    ytPlayer.setVolume(Math.round(musicOutputVolume() * 100));
    let loadedId = null;
    try {
      loadedId = ytPlayer.getVideoData
        ? ytPlayer.getVideoData().video_id
        : null;
    } catch (_) { /* 未読込みなら loadVideoById へ進む */ }
    const start = startSeconds > 0 ? startSeconds : 0;
    if (loadedId === id && ytPlayer.playVideo) {
      if (start) ytPlayer.seekTo(start, true);
      ytPlayer.playVideo();
    } else if (start) {
      ytPlayer.loadVideoById({ videoId: id, startSeconds: start });
    } else {
      ytPlayer.loadVideoById(id);
    }
    ytPendingId = null;
    ytStarted = false; watchYouTube(id, start);
    document.body.dataset.youtubePlayer = 'play-requested';
    return true;
  }

  function musicMenuRefresh() {
    if (!musicListEl) return;
    const rows = musicListEl.children;
    for (let i = 0; i < rows.length; i++) {
      // 緑液晶に濃いグレーの太字。選択中は反転表示+行頭を▶に(他は■)
      rows[i].style.background = i === musicSel ? '#2e342e' : 'transparent';
      rows[i].style.color = i === musicSel ? '#33CC33' : '#2e342e';
      const item = musicItems[i];
      if (item) {
        // 見出し行(●●●●ラジオ●●●●等)は再生マークを付けずそのまま表示する。
        rows[i].textContent = item.type === 'header'
          ? item.label
          : (i === musicSel ? '▶ ' : '■ ') + item.label;
      }
    }
    const row = rows[musicSel];
    // offsetTop は共通の親基準なのでリスト自身の位置を引いて中央に合わせる
    if (row) {
      musicListEl.scrollTop = (row.offsetTop - musicListEl.offsetTop) - musicListEl.clientHeight / 2 + 14;
    }
  }

  function switchControlPanelTab(tab) {
    controlPanelTab = tab === 'weather' ? 'weather' : 'music';
    if (controlPanelMusicPage) {
      controlPanelMusicPage.style.display =
        controlPanelTab === 'music' ? 'flex' : 'none';
    }
    if (controlPanelWeatherPage) {
      controlPanelWeatherPage.style.display =
        controlPanelTab === 'weather' ? 'flex' : 'none';
    }
    const styleTab = (button, active, color) => {
      if (!button) return;
      button.style.background = active ? color : '#8a8a8a';
      button.style.color = active ? '#25231e' : '#f4f4f4';
      button.style.boxShadow = active
        ? `inset 0 -4px 0 #25231e`
        : 'inset 0 -1px 0 #555';
    };
    styleTab(controlPanelMusicTab, controlPanelTab === 'music', '#33CC33');
    styleTab(controlPanelWeatherTab, controlPanelTab === 'weather', '#ff7f24');
    document.body.dataset.controlPanelTab = controlPanelTab;
    if (controlPanelTab === 'weather') {
      applyWeatherSky();
      refreshWeatherControls();
    }
  }

  function refreshWeatherControls() {
    const hsl = currentWeatherHsl();
    if (weatherColorModeLabel) {
      weatherColorModeLabel.textContent =
        weatherColorTarget === 'sky' ? '上空色' : '地平線色';
    }
    const brightnessPercentage = Math.round(
      clamp((hsl.l - 0.1) / 0.88, 0, 1) * 100
    );
    weatherHueInput?.renderMeter(hsl.h);
    weatherSatInput?.renderMeter(hsl.s);
    weatherLightInput?.renderMeter(brightnessPercentage / 100);
    weatherRainButton?.renderToggle(weatherRain);
    weatherStarButton?.renderToggle(weatherStars);
    weatherMusicSkyButton?.renderToggle(musicSkyEnabled);
    document.body.dataset.weatherMusicSky = String(musicSkyEnabled);
    // 明暗の確認用。パネルのメーターと同じ%（上空/地平線）。
    document.body.dataset.weatherTopBrightness =
      String(Math.round(clamp((weatherTopHsl.l - 0.1) / 0.88, 0, 1) * 100));
    document.body.dataset.weatherHorizonBrightness =
      String(Math.round(clamp((weatherHorizonHsl.l - 0.1) / 0.88, 0, 1) * 100));
    weatherCloudButton?.renderCloud(weatherCloudMode);
    document.body.dataset.weatherRain = String(weatherRain);
    document.body.dataset.weatherStars = String(weatherStars);
    document.body.dataset.weatherCloudMode = String(weatherCloudMode);
    document.body.dataset.weatherPeriod = nightMode ? 'night' : 'day';
    const styleColorTargetButton = (button, active) => {
      if (!button) return;
      button.style.background = '#050505';
      button.style.color = active ? '#ffffff' : '#747474';
      button.style.textShadow = 'none';
    };
    styleColorTargetButton(weatherSkyColorButton, weatherColorTarget === 'sky');
    styleColorTargetButton(
      weatherHorizonColorButton,
      weatherColorTarget === 'horizon'
    );
  }

  function openMusicMenu() {
    // Music タブを開いている間に YouTube API とプレイヤーを先読みし、
    // 曲を決定した瞬間のユーザー操作で音付き再生を開始できる状態にする。
    prepareYouTubePlayer();
    if (!musicMenuEl) {
      musicMenuEl = document.createElement('div');
      musicMenuEl.style.cssText = 'position:fixed;inset:0;z-index:8;display:flex;'
        + 'align-items:center;justify-content:center;background:rgba(8,14,20,0.22);';
      musicMenuEl.id = 'control-panel';

      // 黒筐体+白二重枠。上部は画像に合わせてタイトル/Music/Weatherの3区画。
      const panel = document.createElement('div');
      panel.className = 'control-panel-window';
      panel.style.cssText = 'width:min(639px,90vw);height:min(426px,88vh);display:flex;flex-direction:column;'
        + 'overflow:hidden;position:relative;'
        + 'background:#0a0a0a;border:3px double #fff;border-radius:0;padding:8px 14px 14px;color:#fff;'
        + 'font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif;';

      const tabs = document.createElement('div');
      tabs.className = 'control-panel-tabs';
      tabs.style.cssText = 'display:grid;grid-template-columns:1.15fr 1fr 1fr 52px;'
        + 'gap:4px;margin:-1px 2px 14px;font:24px/1.6 "Courier New",monospace;';
      // タイトルは左に詰めて小さく。右側に曲の検索ボタン(虫メガネ)。
      const title = document.createElement('div');
      title.style.cssText = 'background:#030303;color:#fff;padding:0 6px 0 8px;white-space:nowrap;'
        + 'border-bottom:1px solid #fff;display:flex;align-items:center;gap:6px;';
      const titleText = document.createElement('span');
      titleText.textContent = 'Control Panel';
      titleText.style.cssText = 'flex:1;font-size:17px;letter-spacing:0;';
      const searchButton = document.createElement('button');
      searchButton.type = 'button';
      searchButton.textContent = '🔍';
      searchButton.title = '曲を検索';
      searchButton.setAttribute('aria-label', '曲を検索');
      searchButton.style.cssText = 'border:1px solid #fff;background:#030303;color:#fff;'
        + 'cursor:pointer;font:18px/1 sans-serif;padding:3px 6px;outline:none;';
      searchButton.addEventListener('click', () => toggleMusicSearch());
      title.append(titleText, searchButton);
      const makeTab = (text, tab) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.style.cssText = 'border:0;border-left:4px solid #111;cursor:pointer;'
          + 'font:inherit;line-height:1.6;transition:none;';
        button.addEventListener('click', () => {
          if (controlPanelTab === tab) return;
          playControlPanelSound(controlPanelTabSound, 'tab');
          switchControlPanelTab(tab);
        });
        return button;
      };
      controlPanelMusicTab = makeTab('Music', 'music');
      controlPanelWeatherTab = makeTab('Weather', 'weather');
      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.textContent = '×';
      closeButton.setAttribute('aria-label', '閉じる');
      closeButton.title = '閉じる';
      closeButton.style.cssText = 'border:0;border-left:4px solid #111;outline:none;'
        + 'background:#030303;color:#fff;cursor:pointer;'
        + 'font:inherit;line-height:1.6;transition:none;';
      closeButton.addEventListener('click', closeMusicMenu);
      tabs.append(title, controlPanelMusicTab, controlPanelWeatherTab, closeButton);
      panel.appendChild(tabs);

      // 曲の検索: 虫メガネで浮かび上がる検索ボックス。入力するたびに
      // 曲名に検索語を含む曲を下に並べる。クリック(Enterは先頭)でその曲を
      // 選び、ダブルクリック(Shift+Enter)で再生する。Escで閉じる。
      const searchBox = document.createElement('div');
      searchBox.style.cssText = 'display:none;position:absolute;left:24px;right:24px;top:52px;'
        + 'z-index:5;flex-direction:column;gap:6px;padding:10px;max-height:70%;'
        + 'background:#0a0a0a;border:3px double #fff;box-shadow:0 6px 24px rgba(0,0,0,.6);';
      const searchInput = document.createElement('input');
      searchInput.type = 'text';
      searchInput.placeholder = '曲名・アーティスト名';
      searchInput.style.cssText = 'font:900 19px "MS Gothic","ＭＳ ゴシック","Courier New",monospace;'
        + 'padding:6px 8px;border:1px solid #666;background:#33CC33;color:#2e342e;outline:none;';
      const searchResults = document.createElement('div');
      searchResults.style.cssText = 'overflow-y:auto;min-height:0;flex:1;'
        + 'font:900 17px/1.5 "MS Gothic","ＭＳ ゴシック","Courier New",monospace;color:#33CC33;';
      searchBox.append(searchInput, searchResults);
      panel.appendChild(searchBox);
      let searchHits = [];
      const pickHit = (idx, play) => {
        switchControlPanelTab('music');
        musicSel = idx;
        musicMenuRefresh();
        searchBox.style.display = 'none';
        if (play && playCurrent()) closeMusicMenu();
      };
      const renderHits = () => {
        const words = searchInput.value.trim().toLowerCase().split(/[\s　]+/).filter(Boolean);
        searchHits = words.length
          ? musicItems.map((it, i) => ({ it, i }))
            .filter(({ it }) => it.url && words.every((w) => it.label.toLowerCase().includes(w)))
          : [];
        searchResults.replaceChildren(...searchHits.slice(0, 100).map(({ it, i }) => {
          const row = document.createElement('div');
          row.textContent = '■ ' + it.label;
          row.style.cssText = 'padding:1px 6px;white-space:nowrap;overflow:hidden;cursor:pointer;';
          row.addEventListener('mouseenter', () => { row.style.background = '#2e342e'; });
          row.addEventListener('mouseleave', () => { row.style.background = 'transparent'; });
          row.addEventListener('click', () => pickHit(i, false));
          row.addEventListener('dblclick', () => pickHit(i, true));
          return row;
        }));
        if (words.length && !searchHits.length) searchResults.textContent = '見つかりません';
      };
      searchInput.addEventListener('input', renderHits);
      // 入力中のキーはゲーム側(M・矢印など)へ渡さない。
      searchInput.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') searchBox.style.display = 'none';
        if (event.key === 'Enter' && searchHits.length) pickHit(searchHits[0].i, event.shiftKey);
      });
      searchInput.addEventListener('keyup', (event) => event.stopPropagation());
      toggleMusicSearch = () => {
        const open = searchBox.style.display === 'none';
        searchBox.style.display = open ? 'flex' : 'none';
        if (open) { searchInput.select(); searchInput.focus(); renderHits(); }
      };

      // 音量メーター: 音楽タブでは音量部も曲リストも緑色液晶へ統一。
      const makeSlider = (labelText, value, oninput) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:flex;align-items:center;gap:10px;font-size:13px;margin:0 0 8px;';
        const caption = document.createElement('span');
        caption.textContent = labelText;
        caption.style.cssText = 'width:120px;flex:none;color:#333029;font-weight:900;'
          + 'letter-spacing:1px;font-size:19px;'
          + 'font-family:"MS Gothic","ＭＳ ゴシック","Courier New",monospace;';
        const SEGS = 24;
        const meter = document.createElement('div');
        meter.style.cssText = 'flex:1;display:flex;gap:3px;align-items:center;height:28px;'
          + 'padding:5px 8px;box-sizing:border-box;cursor:pointer;'
          + 'border:1px solid rgba(0,0,0,0.35);';
        const cells = [];
        for (let i = 0; i < SEGS; i++) {
          const cell = document.createElement('div');
          cell.style.cssText = 'flex:1;height:14px;';
          meter.appendChild(cell);
          cells.push(cell);
        }
        // 音量の数値表示(%)
        const readout = document.createElement('span');
        readout.style.cssText = 'width:60px;flex:none;text-align:right;color:#333029;'
          + 'font-family:"MS Gothic","ＭＳ ゴシック","Courier New",monospace;'
          + 'font-weight:900;font-size:19px;';
        const render = (v) => {
          const lit = Math.round(v * SEGS);
          cells.forEach((cell, i) => {
            // 点灯セグメント=濃いグレー(黒) / 消灯=液晶のゴースト表示
            cell.style.background = i < lit ? '#333029' : 'rgba(0,0,0,0.12)';
          });
          readout.textContent = Math.round(v * 100) + '%';
        };
        render(value);
        const setFromEvent = (ev) => {
          const rect = meter.getBoundingClientRect();
          const v = Math.max(0, Math.min(1, (ev.clientX - rect.left - 8) / (rect.width - 16)));
          render(v);
          oninput(v);
        };
        let meterDragging = false;
        meter.addEventListener('pointerdown', (ev) => {
          meterDragging = true;
          meter.setPointerCapture(ev.pointerId);
          setFromEvent(ev);
        });
        meter.addEventListener('pointermove', (ev) => { if (meterDragging) setFromEvent(ev); });
        meter.addEventListener('pointerup', () => { meterDragging = false; });
        wrap.appendChild(caption);
        wrap.appendChild(meter);
        wrap.appendChild(readout);
        return wrap;
      };

      controlPanelMusicPage = document.createElement('div');
      controlPanelMusicPage.style.cssText =
        'display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden;'
        + 'padding:4px;background:#050505;box-sizing:border-box;';
      const volPanel = document.createElement('div');
      volPanel.style.cssText = 'background:linear-gradient(180deg,#43dd3d,#2fc92f);'
        + 'border:1px solid #666;padding:9px 12px 3px;margin:0 0 8px;';
      volPanel.appendChild(makeSlider('環境音量', engineVolume, (v) => {
        engineVolume = v;
        AUDIO.setVolume(v);
        AUDIO.setInteriorVolume(0.85 * v);
      }));
      volPanel.appendChild(makeSlider('音楽音量', musicVolume, (v) => {
        musicVolume = v;
        applyMusicVolume();
      }));
      controlPanelMusicPage.appendChild(volPanel);
      musicListEl = document.createElement('div');
      // 曲リスト: 青緑液晶バックに濃いグレーの太字(液晶風の等幅ゴシック)。
      // スクロールバーは表示しない(十字キー上下の高速閲覧で移動する)。
      musicListEl.style.cssText = 'overflow-y:hidden;font-size:19px;line-height:1.55;'
        + 'height:auto;flex:1;min-height:0;margin:0;padding:6px 4px 10px;border:1px solid #666;'
        + 'box-sizing:border-box;'
        + 'font-family:"MS Gothic","ＭＳ ゴシック","Courier New",monospace;'
        + 'font-weight:900;-webkit-text-stroke:0.5px currentColor;'
        + 'background:#33CC33;';
      musicItems.forEach((it, i) => {
        const row = document.createElement('div');
        // 行頭は ■ で統一し、カーソルが合っている行だけ ▶ にする(refreshで更新)
        row.textContent = '■ ' + it.label;
        row.style.cssText = 'padding:1px 10px;border-radius:0;white-space:nowrap;'
          + 'overflow:hidden;color:#2e342e;cursor:pointer;';
        // マウス操作: クリックで選択、ダブルクリックで再生
        row.addEventListener('click', () => { musicSel = i; musicMenuRefresh(); });
        row.addEventListener('dblclick', () => {
          musicSel = i;
          if (playCurrent()) closeMusicMenu();
        });
        musicListEl.appendChild(row);
      });
      controlPanelMusicPage.appendChild(musicListEl);
      const musicBottomFrame = document.createElement('div');
      musicBottomFrame.style.cssText =
        'height:18px;flex:none;background:#050505;';
      controlPanelMusicPage.appendChild(musicBottomFrame);
      // マウスホイールで選択を上下に送る(1ノッチ=1行)
      musicListEl.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        if (!musicItems.length) return;
        const step = Math.sign(ev.deltaY);
        musicSel = (musicSel + step + musicItems.length) % musicItems.length;
        musicMenuRefresh();
      }, { passive: false });
      panel.appendChild(controlPanelMusicPage);

      controlPanelWeatherPage = document.createElement('div');
      controlPanelWeatherPage.style.cssText =
        'display:none;flex:1;flex-direction:column;min-height:0;overflow:hidden;'
        + 'padding:4px;box-sizing:border-box;background:#050505;';
      const weatherLcdPanel = document.createElement('div');
      weatherLcdPanel.style.cssText =
        'display:flex;flex:none;flex-direction:column;min-height:0;overflow:hidden;'
        + 'padding:10px 20px 8px;box-sizing:border-box;border:1px solid #666;'
        + 'background:repeating-linear-gradient(0deg,rgba(77,35,0,.035) 0,'
        + 'rgba(77,35,0,.035) 1px,transparent 1px,transparent 4px),'
        + 'linear-gradient(180deg,#ff8a2a 0%,#ff8527 55%,#fe8324 100%);'
        + 'box-shadow:inset 0 0 48px rgba(88,36,0,.04);color:#302d27;'
        + 'font:900 19px "MS Gothic","ＭＳ ゴシック","Courier New",monospace;';

      const makeWeatherMeter = (labelText, key) => {
        const row = document.createElement('div');
        row.className = 'control-panel-lcd-text';
        row.style.cssText = 'display:grid;grid-template-columns:96px 1fr 58px;'
          + 'align-items:center;gap:8px;font-size:19px;line-height:1;';
        const label = document.createElement('span');
        label.textContent = labelText;
        label.style.whiteSpace = 'nowrap';
        const meter = document.createElement('div');
        meter.className = 'control-panel-segment-meter';
        meter.tabIndex = 0;
        meter.setAttribute('role', 'slider');
        meter.setAttribute('aria-label', labelText);
        meter.setAttribute('aria-valuemin', '0');
        meter.setAttribute('aria-valuemax', '100');
        meter.dataset.weatherKey = key;
        meter.style.cssText = 'display:flex;gap:3px;align-items:center;height:28px;'
          + 'padding:5px 8px;box-sizing:border-box;cursor:pointer;touch-action:none;'
          + 'background:#ff7f24;border:2px solid rgba(0,0,0,.45);';
        const segments = [];
        const segmentCount = 24;
        for (let index = 0; index < segmentCount; index++) {
          const segment = document.createElement('span');
          segment.style.cssText = 'display:block;flex:1;height:14px;';
          meter.appendChild(segment);
          segments.push(segment);
        }
        const readout = document.createElement('span');
        readout.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;'
          + 'height:28px;padding:0 4px;box-sizing:border-box;text-align:right;'
          + 'background:#ff7f24;color:#333029;font:900 19px "MS Gothic","Courier New",monospace;';
        meter.renderMeter = (fraction) => {
          const value = clamp(fraction, 0, 1);
          const percentage = Math.round(value * 100);
          const lit = Math.round(value * segmentCount);
          segments.forEach((segment, index) => {
            segment.style.background =
              index < lit ? '#333029' : 'rgba(51,52,46,.12)';
          });
          meter.value = String(percentage);
          meter.setAttribute('aria-valuenow', String(percentage));
          readout.textContent = `${percentage}%`;
        };
        meter.rowElement = row;
        const applyMeterValue = (fraction) => {
          const value = clamp(fraction, 0, 1);
          meter.renderMeter(value);
          if (key === 'l') {
            const lightness = 0.1 + value * 0.88;
            currentWeatherHsl().l = lightness;
            // 明暗は連続調整とし、25%付近で夜間モードへ強制移行しない。
            // 夜間モードの切替はNキーだけに任せる。
            // ただし horizon の明度が50%を切ったら地表の照明も合わせて落とす
            // （applyNight 内の weatherDuskLevel）。空だけ暗くなるのを防ぐ。
            if (weatherColorTarget === 'horizon') applyNight();
            else applyWeatherSky();
          } else {
            currentWeatherHsl()[key] = value;
            applyWeatherSky();
          }
        };
        const setFromPointer = (event) => {
          const rect = meter.getBoundingClientRect();
          const fraction =
            (event.clientX - rect.left - 8) / Math.max(1, rect.width - 16);
          applyMeterValue(fraction);
        };
        let dragging = false;
        meter.addEventListener('pointerdown', (event) => {
          dragging = true;
          meter.setPointerCapture(event.pointerId);
          setFromPointer(event);
        });
        meter.addEventListener('pointermove', (event) => {
          if (dragging) setFromPointer(event);
        });
        meter.addEventListener('pointerup', () => { dragging = false; });
        meter.addEventListener('pointercancel', () => { dragging = false; });
        meter.addEventListener('keydown', (event) => {
          let step = 0;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') step = -1;
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') step = 1;
          if (!step) return;
          event.preventDefault();
          applyMeterValue((Number(meter.value) + step) / 100);
        });
        meter.renderMeter(0);
        row.append(label, meter, readout);
        return { row, meter };
      };
      const hue = makeWeatherMeter('色調', 'h');
      const sat = makeWeatherMeter('彩度', 's');
      const light = makeWeatherMeter('明暗', 'l');
      weatherHueInput = hue.meter;
      weatherSatInput = sat.meter;
      weatherLightInput = light.meter;
      // 3本のスライダーで作った色。musiclist.txtへそのまま書き写せる。
      const colorCodeRow = document.createElement('div');
      colorCodeRow.className = 'control-panel-lcd-text';
      // ラベルが「色調」より長いので、等幅グリッドではなく間隔を空けて並べる。
      colorCodeRow.style.cssText = 'display:flex;align-items:center;gap:22px;'
        + 'font-size:19px;line-height:1;';
      const colorCodeLabel = document.createElement('span');
      colorCodeLabel.textContent = 'カラーコード';
      colorCodeLabel.style.whiteSpace = 'nowrap';
      weatherColorCodeEl = document.createElement('span');
      weatherColorCodeEl.style.cssText = 'padding:0 8px;color:#302d27;'
        + 'font:900 23px "MS Gothic","Courier New",monospace;letter-spacing:2px;';
      colorCodeRow.append(colorCodeLabel, weatherColorCodeEl);
      const weatherSliderFrame = document.createElement('div');
      weatherSliderFrame.style.cssText =
        // 背景も影も置かず、外枠の面をそのまま見せる。ここに色を敷くと
        // 上と左右にだけ外枠の色が残り、境目の線に見えてしまう。
        'display:flex;flex-direction:column;justify-content:center;gap:18px;'
        + 'min-height:160px;padding:14px 28px;border:0;box-sizing:border-box;'
        + 'background:transparent;';
      const colorTargetRow = document.createElement('div');
      colorTargetRow.style.cssText =
        'display:grid;grid-template-columns:1fr 1fr;gap:0;margin:0;'
        + 'height:30px;min-height:30px;background:#050505;';
      const makeColorTargetButton = (label, target) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.style.cssText = 'height:30px;min-height:30px;border:0;border-radius:0;outline:none;'
          + 'cursor:pointer;font:900 18px "MS Gothic","Courier New",monospace;';
        if (target === 'sky') button.style.borderRight = '2px solid #fff';
        button.addEventListener('click', () => {
          weatherColorTarget = target;
          applyWeatherSky();
          refreshWeatherControls();
        });
        colorTargetRow.appendChild(button);
        return button;
      };
      weatherSkyColorButton = makeColorTargetButton('Sky Color', 'sky');
      weatherHorizonColorButton = makeColorTargetButton('Horizon Color', 'horizon');
      weatherSliderFrame.append(hue.row, sat.row, light.row, colorCodeRow);
      weatherLcdPanel.append(colorTargetRow, weatherSliderFrame);

      const weatherButtons = document.createElement('div');
      weatherButtons.style.cssText =
        'display:grid;flex:1;grid-template-columns:1.25fr 1fr 1fr 1.25fr;gap:10px;'
        + 'min-height:62px;margin:8px 0 0;padding:4px 8px;'
        + 'border:1px solid #666;box-sizing:border-box;'
        + 'background:repeating-linear-gradient(0deg,rgba(77,35,0,.035) 0,'
        + 'rgba(77,35,0,.035) 1px,transparent 1px,transparent 4px),'
        + 'linear-gradient(180deg,#ff8a2a 0%,#ff8527 55%,#fe8324 100%);'
        + 'color:#302d27;font:900 19px "MS Gothic","ＭＳ ゴシック","Courier New",monospace;';
      const makeWeatherSwitch = (labelText, handler) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.style.cssText = 'min-height:54px;padding:2px 8px;border:0;'
          + 'border-radius:0;background:transparent;color:#302d27;cursor:pointer;'
          + 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;'
          + 'font:900 19px "MS Gothic","Courier New",monospace;';
        const title = document.createElement('span');
        title.textContent = labelText;
        title.style.cssText = 'display:flex;align-items:center;justify-content:center;'
          + 'width:100%;height:24px;line-height:1;white-space:nowrap;';
        const track = document.createElement('span');
        track.style.cssText = 'display:flex;align-items:center;justify-content:center;'
          + 'width:84px;height:30px;border:2px solid #050505;box-sizing:border-box;';
        const spacer = document.createElement('span');
        spacer.style.cssText = 'display:block;width:100%;height:14px;';
        button.append(title, track, spacer);
        button.renderToggle = (active) => {
          button.setAttribute('aria-pressed', String(active));
          track.textContent = active ? 'ON' : 'OFF';
          track.style.background = active ? '#ff7f24' : '#050505';
          track.style.color = active ? '#050505' : '#9a9a9a';
        };
        button.addEventListener('click', handler);
        weatherButtons.appendChild(button);
        return button;
      };
      // 曲の空色指定を効かせるかどうか。切ると自分の調整だけが空へ反映される。
      const makeMusicSkyCheckbox = () => {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'weather-music-sky';
        button.setAttribute('role', 'checkbox');
        button.style.cssText = 'min-height:54px;padding:2px 8px;border:0;'
          + 'border-radius:0;background:transparent;color:#302d27;cursor:pointer;'
          + 'display:flex;align-items:center;justify-content:center;gap:10px;';
        const box = document.createElement('span');
        box.style.cssText = 'display:flex;align-items:center;justify-content:center;'
          + 'width:30px;height:30px;flex:none;box-sizing:border-box;'
          + 'border:2px solid #050505;background:transparent;'
          + 'font:900 24px "MS Gothic","Courier New",monospace;line-height:1;';
        const title = document.createElement('span');
        // 2行表示。改行と行頭の全角空白をそのまま出すため white-space:pre。
        title.textContent = 'Music\n　→Sky Color';
        title.style.cssText = 'font:900 18px "MS Gothic","ＭＳ ゴシック","Courier New",monospace;'
          + 'white-space:pre;line-height:1.15;';
        button.append(box, title);
        button.renderToggle = (active) => {
          button.setAttribute('aria-checked', String(active));
          box.textContent = active ? '✓' : '';
        };
        button.addEventListener('click', () => {
          musicSkyEnabled = !musicSkyEnabled;
          // 入切した時点で、今の曲の指示を当て直す(切れば自分の色へ戻る)。
          applyMusicEffects(musicCurrentEffects);
          refreshWeatherControls();
        });
        weatherButtons.appendChild(button);
        return button;
      };
      weatherMusicSkyButton = makeMusicSkyCheckbox();
      weatherRainButton = makeWeatherSwitch('☂ Rain', () => {
        weatherRain = !weatherRain;
        refreshWeatherControls();
      });
      weatherStarButton = makeWeatherSwitch('★ Star', () => {
        weatherStars = !weatherStars;
        refreshWeatherControls();
      });
      const makeCloudSlider = () => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'min-height:54px;padding:2px 8px;border:0;'
          + 'box-sizing:border-box;display:flex;flex-direction:column;align-items:center;'
          + 'justify-content:center;gap:4px;color:#302d27;';
        const title = document.createElement('span');
        title.textContent = '☁ Cloud';
        title.style.cssText = 'display:flex;align-items:center;justify-content:center;'
          + 'width:100%;height:24px;line-height:1;white-space:nowrap;';
        const track = document.createElement('div');
        track.tabIndex = 0;
        track.setAttribute('role', 'slider');
        track.setAttribute('aria-label', 'Cloud');
        track.setAttribute('aria-valuemin', '0');
        track.setAttribute('aria-valuemax', '2');
        track.style.cssText = 'position:relative;display:grid;grid-template-columns:repeat(3,1fr);'
          + 'align-items:center;width:100%;height:30px;border:0;box-sizing:border-box;'
          + 'background:transparent;cursor:pointer;touch-action:none;';
        const cloudRail = document.createElement('span');
        cloudRail.style.cssText = 'position:absolute;left:0;right:0;top:50%;height:4px;'
          + 'background:#050505;transform:translateY(-50%);pointer-events:none;';
        track.appendChild(cloudRail);
        const cloudSegments = [];
        for (let mode = 0; mode < 3; mode++) {
          const segment = document.createElement('span');
          segment.style.cssText = 'position:relative;height:100%;background:transparent;';
          track.appendChild(segment);
          cloudSegments.push(segment);
        }
        const marker = document.createElement('span');
        marker.style.cssText = 'position:absolute;top:-3px;width:10px;height:36px;'
          + 'box-sizing:border-box;border:2px solid #050505;'
          + 'background:linear-gradient(90deg,#8d8d8d,#f2f2f2,#aaa);'
          + 'pointer-events:none;transform:translateX(-50%);';
        track.appendChild(marker);
        const labels = document.createElement('span');
        labels.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);width:100%;'
          + 'font:900 13px "MS Gothic","Courier New",monospace;text-align:center;';
        for (const text of ['0', 'A', 'B']) {
          const label = document.createElement('span');
          label.textContent = text;
          labels.appendChild(label);
        }
        const setCloudMode = (mode) => {
          weatherCloudMode = clamp(Math.round(mode), 0, 2);
          refreshWeatherControls();
        };
        track.renderCloud = (mode) => {
          const current = clamp(Math.round(mode), 0, 2);
          track.value = String(current);
          track.setAttribute('aria-valuenow', String(current));
          track.setAttribute(
            'aria-valuetext',
            ['0 No Clouds', 'A Cloud A', 'B Cloud B'][current]
          );
          cloudSegments.forEach((segment) => {
            segment.style.background = 'transparent';
          });
          marker.style.left = `${((current + 0.5) / 3) * 100}%`;
        };
        const setFromPointer = (event) => {
          const rect = track.getBoundingClientRect();
          const mode = Math.floor(
            clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 0.9999) * 3
          );
          setCloudMode(mode);
        };
        track.addEventListener('pointerdown', setFromPointer);
        track.addEventListener('keydown', (event) => {
          let step = 0;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') step = -1;
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') step = 1;
          if (!step) return;
          event.preventDefault();
          setCloudMode(Number(track.value) + step);
        });
        wrap.append(title, track, labels);
        weatherButtons.appendChild(wrap);
        return track;
      };
      weatherCloudButton = makeCloudSlider();
      controlPanelWeatherPage.appendChild(weatherLcdPanel);
      controlPanelWeatherPage.appendChild(weatherButtons);
      const weatherBottomFrame = document.createElement('div');
      weatherBottomFrame.style.cssText =
        'height:18px;flex:none;background:#050505;';
      controlPanelWeatherPage.appendChild(weatherBottomFrame);
      panel.appendChild(controlPanelWeatherPage);

      musicMenuEl.appendChild(panel);
      document.body.appendChild(musicMenuEl);
    }
    musicMode = true;
    switchControlPanelTab('music');
    for (const key of Object.keys(keys)) keys[key] = false;   // 押しっぱなし解除
    musicMenuEl.style.display = 'flex';
    musicMenuRefresh();
    document.body.dataset.musicMode = 'true';
    document.body.dataset.controlPanelOpen = 'true';
  }
  function closeMusicMenu() {
    musicMode = false;
    if (musicMenuEl) musicMenuEl.style.display = 'none';
    document.body.dataset.musicMode = 'false';
    document.body.dataset.controlPanelOpen = 'false';
  }
  // musicMode 中のキー処理。運転側へはキーを渡さない。
  // ↑↓は押しっぱなし(リピート)で3行ずつ進み、高速に閲覧できる。
  function musicKeydown(k, isRepeat) {
    if (controlPanelTab !== 'music') return;
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      if (musicItems.length) {
        const dir = (k === 'ArrowUp' ? -1 : 1) * (isRepeat ? 3 : 1);
        musicSel = (musicSel + dir + musicItems.length * 3) % musicItems.length;
      }
      musicMenuRefresh();
    } else if (k === 'Enter') {
      if (playCurrent()) closeMusicMenu();
    }
  }
  loadMusicList();

  function snapPlayerToIndyAutoRoute() {
    const wps = car2AutoRoute;
    if (!wps || wps.length < 2) return;
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < wps.length; i++) {
      const d2 = (wps[i].x - player.pos.x) ** 2 + (wps[i].z - player.pos.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const at = wps[best];
    const next = wps[(best + 1) % wps.length];
    const speed = player.vel.length();
    player.pos.set(
      at.x,
      at.y + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.012,
      at.z
    );
    player.heading = Math.atan2(next.x - at.x, next.z - at.z);
    player.vel.set(
      Math.sin(player.heading) * speed,
      0,
      Math.cos(player.heading) * speed
    );
    player.drifting = false;
    car2LastRoadPos.copy(player.pos);
    autoIdx = (best + 1) % wps.length;
    document.body.dataset.autoDriveSnapDistance =
      Math.sqrt(bestD2).toFixed(2);
    document.body.dataset.autoDriveBankEntry = 'true';
  }

  // Y: コース別自動運転。首都高は従来ルート、海岸線は左車線130km/h巡航、
  // 森林地帯は道路中央を130km/h巡航して急カーブだけドリフト、
  // インディアナポリスは外周バンクを右回りし直線全開・カーブドリフト。
  // ---- 湘南: Y で行き先を選ぶ(大磯 / 稲村ヶ崎)。国道134号の左の車線を自動運転 ----
  let shonanRoutes = null, destMenuOpen = false, destMenuEl = null;
  if (MAP_CONFIG.routeData) fetch(MAP_CONFIG.routeData).then((r) => r.json()).then((d) => { shonanRoutes = d; }).catch(() => {});
  // ---- 湘南: CPU車(国道134号だけ)。上り・下りの左車線を走る。
  // 自車と同じ向きの車は 60〜80km/h で巡航、自車と逆向き(対向車線)の車は 40km/h。
  // 自車の前後 650m に片側 10 台。離れた車はずっと先へ置き直して使い回す。CPU車どうし・自車とも当たり判定なし(すり抜ける)。
  let shonanTraffic = null;
  const TRAFFIC_PER_LANE = 10, TRAFFIC_RANGE = 650;
  function buildShonanTraffic() {
    if (shonanTraffic || !shonanRoutes || !shonanTrafficVehicles?.length) return;
    const lanes = ['west', 'east'].map((dir) => {
      const p = shonanRoutes[dir], cum = [0];
      for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      return { p, cum, L: cum[cum.length - 1], ps: 0, pi: 0 };
    });
    const cars = [];
    lanes.forEach((lane, li) => {
      for (let i = 0; i < TRAFFIC_PER_LANE; i++) {
        const v = pickCpuVehicle(shonanTrafficVehicles, li * TRAFFIC_PER_LANE + i);
        const g = makeCarGroup(v.mesh.clone(), false, isKabuVoxUrl(v.url));
        addFarProxy(g.group);
        cars.push({ group: g.group, lane, s: -1, v: 0, cruise: (60 + Math.random() * 20) / 3.6, idx: 0 });
      }
    });
    shonanTraffic = { lanes, cars };
  }
  // 車線上の位置 s の座標と向き(idx は前回の位置から探す)
  function laneAt(lane, s, car) {
    const { p, cum } = lane;
    let i = Math.min(Math.max(car ? car.idx : 0, 0), p.length - 2);
    while (i < p.length - 2 && cum[i + 1] < s) i++;
    while (i > 0 && cum[i] > s) i--;
    if (car) car.idx = i;
    const t = (s - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]);
    const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1];
    return { x: p[i][0] + dx * t, z: p[i][1] + dz * t, heading: Math.atan2(dx, dz), dx, dz };
  }
  // 自車に一番近い車線上の位置(前回の近くだけ探す)
  function projectPlayer(lane) {
    const { p, cum } = lane, px = player.pos.x, pz = player.pos.z;
    let best = 1e18, bi = lane.pi, bt = 0;
    const from = lane.searched ? Math.max(0, lane.pi - 40) : 0, to = lane.searched ? Math.min(p.length - 2, lane.pi + 40) : p.length - 2;
    for (let i = from; i <= to; i++) {
      const ax = p[i][0], az = p[i][1], dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l2));
      const d = (ax + dx * t - px) ** 2 + (az + dz * t - pz) ** 2;
      if (d < best) { best = d; bi = i; bt = t; }
    }
    lane.searched = best < 200 * 200; lane.pi = bi;
    lane.ps = cum[bi] + (cum[bi + 1] - cum[bi]) * bt; lane.pd = Math.sqrt(best);
  }
  function placeFree(lane, from, to) {   // 他の車から 30m 以上離れた位置
    for (let k = 0; k < 12; k++) {
      const s = from + Math.random() * (to - from);
      if (s < 5 || s > lane.L - 5) continue;
      if (Math.abs(s - lane.ps) < 80) continue;   // 自車の前後 80m には置かない
      if (!shonanTraffic.cars.some((c) => c.lane === lane && c.s >= 0 && Math.abs(c.s - s) < 30)) return s;
    }
    return -1;
  }
  function updateShonanTraffic(dt) {
    buildShonanTraffic();
    if (!shonanTraffic || !player.group) return;
    const sp = Math.hypot(player.vel.x, player.vel.z);
    const pdx = sp > 1 ? player.vel.x / sp : Math.sin(player.heading), pdz = sp > 1 ? player.vel.z / sp : Math.cos(player.heading);
    for (const lane of shonanTraffic.lanes) projectPlayer(lane);
    for (const car of shonanTraffic.cars) {
      const lane = car.lane;
      // 出番: 範囲の外・道の端なら、自車から離れた所へ置き直す
      if (car.s < 0 || Math.abs(car.s - lane.ps) > TRAFFIC_RANGE || car.s > lane.L - 2) {
        const first = car.s < 0;
        const ahead = first ? Math.random() < 0.5 : car.s < lane.ps;   // 後ろへ抜けた車は前へ、前へ抜けた車は後ろへ
        const s = first ? placeFree(lane, lane.ps - TRAFFIC_RANGE + 60, lane.ps + TRAFFIC_RANGE - 60)
          : ahead ? placeFree(lane, lane.ps + 450, lane.ps + 620) : placeFree(lane, lane.ps - 620, lane.ps - 450);
        car.s = s; car.idx = 0; car.group.visible = s >= 0;
        if (s < 0) continue;
        const a = laneAt(lane, s, car);
        car.v = (a.dx * pdx + a.dz * pdz > 0 ? car.cruise : 40 / 3.6);
      }
      const here = laneAt(lane, car.s, car), len = Math.hypot(here.dx, here.dz) || 1;
      const same = (here.dx * pdx + here.dz * pdz) / len > 0;
      let target = same ? car.cruise : 40 / 3.6;
      // CPU車どうしも当たり判定・減速なし(数珠つなぎにならないよう、すり抜ける)
      car.v += THREE.MathUtils.clamp(target - car.v, -9 * dt, 2.5 * dt);
      car.s += car.v * dt;
      const a = laneAt(lane, car.s, car);
      car.group.position.set(a.x, 0, a.z);
      car.group.rotation.y = a.heading;
      // 自車との当たり判定はなし(すり抜ける)
    }
    document.body.dataset.shonanTraffic = String(shonanTraffic.cars.filter((c) => c.group.visible).length);
  }
  // 並び順: 稲村ヶ崎・湘南大橋・大磯のスタート地点のうち、稲村ヶ崎がいちばん近い時は 大磯 → 稲村ヶ崎、それ以外(湘南大橋など真ん中・大磯の近く)は 稲村ヶ崎 → 大磯
  let DESTS = [['east', '稲村ヶ崎'], ['west', '大磯']];
  function orderDests() {
    const st = MAP_CONFIG.starts || [];
    const d2 = (k) => { const q = st.find((s) => s.key === k); return q ? (q.x - player.pos.x) ** 2 + (q.z - player.pos.z) ** 2 : Infinity; };
    const nearInamura = d2('inamuragasaki') < Math.min(d2('shonanohashi'), d2('oiso'));
    DESTS = nearInamura ? [['west', '大磯'], ['east', '稲村ヶ崎']] : [['east', '稲村ヶ崎'], ['west', '大磯']];
  }
  let destSel = 0;
  function paintDest() {
    destMenuEl.innerHTML = '<div style="margin-bottom:10px">自動運転目的地</div>'
      + DESTS.map(([d, label], i) => `<div data-d="${d}" style="padding:5px 0 5px 1.6em;position:relative;cursor:pointer">`
        + (i === destSel ? '<span style="position:absolute;left:0">→</span>' : '') + label + '</div>').join('');
  }
  function openDestMenu() {
    if (!shonanRoutes) return;
    if (!destMenuEl) {
      // ドラクエ風の窓: 黒地・白枠・白文字
      destMenuEl = document.createElement('div');
      destMenuEl.style.cssText = 'position:fixed;left:50%;top:36%;transform:translate(-50%,-50%);z-index:50;background:#000;color:#fff;padding:16px 22px;width:260px;border:4px solid #fff;border-radius:8px;box-shadow:0 0 0 4px #000;font:600 22px "Hiragino Kaku Gothic ProN","Noto Sans JP",system-ui,sans-serif;text-align:left';
      destMenuEl.addEventListener('click', (e) => { const d = e.target.closest('[data-d]')?.dataset.d; if (d) chooseDest(d); });
      document.body.appendChild(destMenuEl);
    }
    orderDests(); destSel = 0; paintDest();
    destMenuEl.style.display = 'block'; destMenuOpen = true;
  }
  function closeDestMenu() { if (destMenuEl) destMenuEl.style.display = 'none'; destMenuOpen = false; }
  function chooseDest(dir) {
    closeDestMenu();
    car2AutoRoute = shonanRoutes[dir].map(([x, z]) => ({ x, z }));
    // 車がルートから離れている(40m 超)か、ルートと逆向き(100度超)なら、いちばん近いルート上の点へ移して向きをそろえる
    // (大磯の西の端で着いた後に稲村ヶ崎へ戻る時など。その場で U ターンさせると中央分離帯や壁に当たるため)
    {
      const w = car2AutoRoute, m = w.length;
      let bi = 0, bd = Infinity;
      for (let i = 0; i < m - 1; i++) { const d2 = (w[i].x - player.pos.x) ** 2 + (w[i].z - player.pos.z) ** 2; if (d2 < bd) { bd = d2; bi = i; } }
      const h = Math.atan2(w[bi + 1].x - w[bi].x, w[bi + 1].z - w[bi].z);
      let dh = h - player.heading; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
      if (Math.sqrt(bd) > 40 || Math.abs(dh) > 1.75) {
        player.pos.x = w[bi].x; player.pos.z = w[bi].z;
        player.heading = h; player.vel.set(0, 0, 0); player.drifting = false;
        car2LastRoadPos.copy(player.pos); neoLastFreePos = { x: player.pos.x, z: player.pos.z };
        document.body.dataset.autoDriveSnapped = '1';
      }
    }
    autoDrive = true; autoIdx = -1;
    document.body.dataset.autoDrive = 'true';
    document.body.dataset.autoDriveDest = dir === 'west' ? '大磯' : '稲村ヶ崎';
  }

  function car2Autopilot() {
    const wps = car2AutoRoute;
    const n = wps.length;
    const speed = player.vel.length();
    const autoMode = MAP_CONFIG.autoDriveMode;
    const angleTo = (p) => {
      let a = Math.atan2(p.x - player.pos.x, p.z - player.pos.z) - player.heading;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };
    if (autoMode === 'forestCruise130Drift' || autoMode === 'gunmaTouge') {
      // ドリフトで外へ膨らんでも樹木側へ逸走し続けないよう、道路幅を越えた時だけ
      // 最寄りのWood_Chips路面中心へ滑らかに戻す。道路内では位置補正しない。
      let nearest = 0;
      let nearestD2 = Infinity;
      for (let i = 0; i < n; i++) {
        const d2 = (wps[i].x - player.pos.x) ** 2 + (wps[i].z - player.pos.z) ** 2;
        if (d2 < nearestD2) {
          nearestD2 = d2;
          nearest = i;
        }
      }
      let nearestPoint = wps[nearest];
      if (autoMode === 'gunmaTouge') {
        // 3m間隔の点までの距離では、車線上でも中間点で約1.5mずれる。
        // 道路区間へ射影し、車線からの横ずれだけを補正する。
        for (const index of [(nearest - 1 + n) % n, nearest]) {
          const a = wps[index], b = wps[(index + 1) % n];
          const dx = b.x - a.x, dz = b.z - a.z;
          const t = clamp(((player.pos.x - a.x) * dx + (player.pos.z - a.z) * dz)
            / (dx * dx + dz * dz || 1), 0, 1);
          const x = a.x + dx * t, z = a.z + dz * t;
          const distance2 = (player.pos.x - x) ** 2 + (player.pos.z - z) ** 2;
          if (distance2 < nearestD2) {
            nearestD2 = distance2;
            nearestPoint = { x, z, width: a.width };
            nearest = index;
          }
        }
      }
      const routeDistance = Math.sqrt(nearestD2);
      const allowedDistance = autoMode === 'gunmaTouge'
        ? 0.85
        : clamp((nearestPoint.width ?? 7) * 0.42, 2.6, 4.8);
      document.body.dataset.autoDriveRoadDistance = routeDistance.toFixed(2);
      if (autoMode === 'gunmaTouge' && routeDistance > 12 && gunmaCourse?.route) {
        // 山肌や湖のそばなど、道から遠い所で自動運転を始めた時は、いちばん近い道の上へ置き直す(横へ引き寄せるだけだと、高さが追いつかず宙に浮く)
        const k = Math.min(nearest, n - 2), a = wps[k], b = wps[k + 1]; let y = player.pos.y, reach = Infinity;
        for (const p of gunmaCourse.route) { const d = (p.x - a.x) ** 2 + (p.z - a.z) ** 2; if (d < reach) { reach = d; y = p.y; } }
        const go = Math.min(speed, 12); player.pos.set(a.x, y + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.1, a.z); player.heading = Math.atan2(b.x - a.x, b.z - a.z);
        player.vel.set(Math.sin(player.heading) * go, 0, Math.cos(player.heading) * go); player.steer = 0; player.drifting = false;
        car2LastRoadPos.copy(player.pos); autoIdx = k + 1; document.body.dataset.autoDriveLaneAssist = 'gunma-put-on-road';
      } else if (routeDistance > allowedDistance) {
        const correction = autoMode === 'gunmaTouge'
          ? 0.1
          : routeDistance > allowedDistance * 1.8 ? 0.16 : 0.07;
        player.pos.x = THREE.MathUtils.lerp(player.pos.x, nearestPoint.x, correction);
        player.pos.z = THREE.MathUtils.lerp(player.pos.z, nearestPoint.z, correction);
        autoIdx = (nearest + 1) % n;
        car2LastRoadPos.copy(player.pos);
        document.body.dataset.autoDriveLaneAssist = autoMode === 'gunmaTouge'
          ? 'gunma-left-lane' : 'forest-road-center';
      } else {
        document.body.dataset.autoDriveLaneAssist = 'inside-road';
      }
    }
    // 開始時・ループ端ワープ後は最寄りの少し先へ再同期する
    if (autoIdx < 0
        || Math.hypot(wps[autoIdx].x - player.pos.x, wps[autoIdx].z - player.pos.z) > 80) {
      let best = 0, bestD2 = Infinity;
      for (let i = 0; i < n; i++) {
        const d2 = (wps[i].x - player.pos.x) ** 2 + (wps[i].z - player.pos.z) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
      autoIdx = (best + 1) % n;
      // ループ地点の継ぎ目(次の目標が遠い)は直進で通過し、ワープ後に再同期
      if (Math.hypot(wps[autoIdx].x - player.pos.x, wps[autoIdx].z - player.pos.z) > 80) {
        if (autoMode === 'seaCruise130' || autoMode === 'forestCruise130Drift') {
          const target = 130 * PLAYER_SPEED_SCALE / 3.6;
          document.body.dataset.autoDriveTargetKmh = '130';
          document.body.dataset.autoDrivePhase =
            autoMode === 'forestCruise130Drift'
              ? 'forest-portal-cruise'
              : 'left-lane-portal-cruise';
          return {
            throttle: speed < target,
            brake: speed > target + 1.5,
            handbrake: false,
            steer: 0,
          };
        }
        return { throttle: true, brake: false, handbrake: false, steer: 0 };
      }
    }
    if (autoMode === 'shonanRoute' || autoMode === 'cityLoop') {
      // 行き先まで: 先のカーブを見て速度を決め、終点で止まる(ループしない)。cityLoop(TOKYO)は周回して止まらない
      const loop = autoMode === 'cityLoop';
      const W = (i) => wps[loop ? ((i % n) + n) % n : i];
      // 車線(左の車線の中心線)をなぞる: いちばん近い点を探し、そこから道に沿って先の点を見る(角を内側へ切らない)
      const near = (i0, i1) => { if (!loop) { i0 = Math.max(0, i0); i1 = Math.min(n - 1, i1); } let b = i0, bd = Infinity; for (let i = i0; i <= i1; i++) { const d = (W(i).x - player.pos.x) ** 2 + (W(i).z - player.pos.z) ** 2; if (d < bd) { bd = d; b = i; } } return [loop ? ((b % n) + n) % n : b, Math.sqrt(bd)]; };
      let [ni, nd] = autoIdx < 0 ? near(0, n - 1) : near(autoIdx - 5, autoIdx + 60);
      if (nd > 40) [ni, nd] = near(0, n - 1);
      autoIdx = ni;
      if (wps.enter && ni > wps.enter + 2) { car2AutoRoute = cityLoopRoute; autoIdx = -1; }   // コースに入ったら、あとは周回だけ
      { // 点ではなく線分までの距離(車線からのずれ)
        let best = nd, bx = W(ni).x, bz = W(ni).z;
        for (const j of [ni - 1, ni]) { if (!loop && (j < 0 || j >= n - 1)) continue;
          const ax = W(j).x, az = W(j).z, dx = W(j + 1).x - ax, dz = W(j + 1).z - az, L2 = dx * dx + dz * dz || 1;
          const u = Math.max(0, Math.min(1, ((player.pos.x - ax) * dx + (player.pos.z - az) * dz) / L2));
          const dd = Math.hypot(ax + dx * u - player.pos.x, az + dz * u - player.pos.z);
          if (dd < best) { best = dd; bx = ax + dx * u; bz = az + dz * u; } }
        nd = best;
        // TOKYO の周回: 角で曲がりきれず歩道や建物へ寄ったら、道すじへ少しずつ戻す(引っかかって止まらないように)
        if (loop && nd > 3.5) {
          const pull = Math.min(0.08, 0.3 / nd);   // 遠い時は急に引き寄せない
          player.pos.x = THREE.MathUtils.lerp(player.pos.x, bx, pull);
          player.pos.z = THREE.MathUtils.lerp(player.pos.z, bz, pull);
        }
      }
      // 車線から外れているほど近くを見て早く戻る
      const look = Math.max(5, Math.min(speed * 0.7, 30)) * (nd > 2 ? 0.6 : 1);
      let acc = 0, k = autoIdx;
      while ((loop || k < n - 1) && acc < look) { acc += Math.hypot(W(k + 1).x - W(k).x, W(k + 1).z - W(k).z); k++; }
      let wp = W(k);
      const left = n - 1 - autoIdx;
      document.body.dataset.autoDriveLaneError = nd.toFixed(2);
      if (!loop && left <= 2 && Math.hypot(wps[n - 1].x - player.pos.x, wps[n - 1].z - player.pos.z) < 15) {
        if (speed < 0.5) { autoDrive = false; document.body.dataset.autoDrive = 'false'; document.body.dataset.autoDriveArrived = '1'; }
        return { throttle: false, brake: true, handbrake: false, steer: 0 };
      }
      let diff = angleTo(wp);
      if (loop) {   // TOKYO: 信号待ちでも前の車でもないのに 2 秒ほど進めない(壁に当たった・切り返せない)時は、道の上に戻して向きを直す
        cityStuck = speed < 1.2 && (!tokyoLife || tokyoLife.cap(player) > 3) ? cityStuck + 1 : speed > 3 ? 0 : cityStuck;
        if (cityStuck > 100) {
          const a = W(ni), b = W(ni + 1), dx = b.x - a.x, dz = b.z - a.z, u = clamp(((player.pos.x - a.x) * dx + (player.pos.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), ox = a.x + dx * u - player.pos.x, oz = a.z + dz * u - player.pos.z, d = Math.hypot(ox, oz), k = cityStuck > 280 ? 1 : Math.min(1, 0.1 / (d || 1));   // 壁の裏などで戻れない時は、道の上へ移す
          player.pos.x += ox * k; player.pos.z += oz * k; player.heading += clamp(diff, -0.05, 0.05); diff = angleTo(wp);
          if (d < 0.3 && Math.abs(diff) < 0.2) cityStuck = 0; else return { throttle: false, brake: true, handbrake: false, steer: 0 };
        }
      }
      let curve = 0;
      if (loop) {
        // 点の間隔がまちまちなので、道のりで 15〜60m 先の曲がり具合を見る
        let a2 = 0, kk = autoIdx;
        while (a2 < 60) { a2 += Math.hypot(W(kk + 1).x - W(kk).x, W(kk + 1).z - W(kk).z); kk++; if (a2 > 15) curve = Math.max(curve, Math.abs(angleTo(W(kk)))); }
      } else {
        for (const kk of [6, 12, 20]) curve = Math.max(curve, Math.abs(angleTo(wps[Math.min(n - 1, autoIdx + kk)])));
      }
      let targetKmh = curve > 0.6 ? 30 : curve > 0.35 ? 45 : curve > 0.18 ? 60 : 70;
      if (loop && curve > 1.2) targetKmh = 18;   // 折り返すような急な角(TOKYO)はもっと落とす
      if (!loop && left < 12) targetKmh = Math.min(targetKmh, 20 + left * 3);   // 終点の手前で減速
      const target = Math.min(targetKmh / 3.6, tokyoLife ? tokyoLife.cap(player) : Infinity);   // TOKYO: 前の車に追いついたら合わせる
      document.body.dataset.autoDriveTargetKmh = String(targetKmh);
      return { throttle: speed < target, brake: speed > target + (tokyoLife ? .6 : 2), handbrake: false, steer: clamp(diff * 2.0, -1, 1) };
    }
    let wp = wps[autoIdx];
    const reach = Math.max(9, speed * 0.4);
    if (Math.hypot(wp.x - player.pos.x, wp.z - player.pos.z) < reach) {
      autoIdx = (autoIdx + 1) % n;
      wp = wps[autoIdx];
    }
    const diff = angleTo(wp);
    const diffFar = angleTo(wps[(autoIdx + 2) % n]);   // 先読みでカーブの深さを見る
    document.body.dataset.autoDriveWaypoint = [
      wp.x.toFixed(2),
      wp.z.toFixed(2),
      diff.toFixed(3),
    ].join(',');

    if (autoMode === 'seaCruise130') {
      const target = 130 * PLAYER_SPEED_SCALE / 3.6;
      document.body.dataset.autoDriveTargetKmh = String(130 * PLAYER_SPEED_SCALE);
      document.body.dataset.autoDrivePhase = 'left-lane-cruise';
      return {
        throttle: speed < target,
        brake: speed > target + 1.5,
        handbrake: false,
        steer: clamp(diff * 1.45, -1, 1),
      };
    }

    if (autoMode === 'forestCruise130Drift' || autoMode === 'gunmaTouge') {
      // 2m間隔の森林道路ルートを約12m・24m先まで読み、
      // 緩いカーブは130km/h巡航、急カーブだけサイドブレーキで旋回する。
      const diffNearCurve = angleTo(wps[(autoIdx + 6) % n]);
      const diffFarCurve = angleTo(wps[(autoIdx + 12) % n]);
      const curveAmount = Math.max(
        Math.abs(diff),
        Math.abs(diffFar),
        Math.abs(diffNearCurve),
        Math.abs(diffFarCurve)
      );
      const sharp = curveAmount > 0.42;
      const bend = curveAmount > 0.22;
      // 通常道路と緩いカーブは130km/hを維持。急カーブだけ
      // ドリフト旋回に必要な105km/hまで落とす。
      // 赤城山のデモ: ヘアピン(折り返すような角)は速度を残してドリフトで回る
      const akagiDrift = AKAGI_COURSE && demoActive;
      const hairpin = akagiDrift && curveAmount > 0.85;
      const targetKmh = hairpin ? 62
        : autoMode === 'gunmaTouge'
        ? DESERT_COURSE ? 110 : sharp ? 48 : bend ? 78 : 105
        : sharp ? 105 : 130;
      const target = targetKmh / 3.6;
      // 遠方の急カーブを見つけた時点では減速だけ行い、サイドブレーキは
      // 実際の曲がり口へ来てから使う。長時間のロックによる失速を防ぐ。
      const driftNow = hairpin
        ? Math.abs(diff) > 0.2 || Math.abs(diffFar) > 0.28
        : sharp && (Math.abs(diff) > 0.24 || Math.abs(diffFar) > 0.32);
      document.body.dataset.autoDriveTargetKmh = String(targetKmh);
      document.body.dataset.autoDrivePhase = driftNow
        ? (autoMode === 'gunmaTouge' ? 'gunma-hairpin' : 'forest-drift')
        : bend
          ? 'forest-bend'
          : 'forest-cruise';
      return {
        throttle: speed < target,
        brake: sharp && speed > target + 5,
        handbrake: hairpin ? driftNow && speed > 11 : driftNow && speed > 24,
        steer: clamp(diff * (player.drifting ? 2.45 : 1.7), -1, 1),
      };
    }

    if (autoMode === 'indyBankDrift') {
      const diffCurve = angleTo(wps[(autoIdx + 10) % n]);
      const curve = Math.abs(diffCurve) > 0.16 || Math.abs(diffFar) > 0.22;
      const sharp = Math.abs(diffCurve) > 0.38 || Math.abs(diffFar) > 0.42;
      // 直線はコース別のユーザー車上限。バンクカーブは速度を残してサイドブレーキで旋回。
      const target = curve ? (sharp ? 112 : 142) / 3.6 : PLAYER_TOP_SPEED;
      document.body.dataset.autoDriveTargetKmh =
        String(curve ? (sharp ? 112 : 142) : PLAYER_TOP_SPEED_KMH);
      document.body.dataset.autoDrivePhase = curve ? 'bank-drift' : 'full-throttle';
      return {
        throttle: speed < target,
        brake: sharp && speed > target + 7,
        handbrake: curve && speed > 24,
        steer: clamp(diff * (player.drifting ? 2.35 : 1.75), -1, 1),
      };
    }

    // 急カーブ(直角に近い)はドリフトで曲がる
    const sharp = Math.abs(diffFar) > 0.55 || Math.abs(diff) > 0.5;
    let target = 130 / 3.6;                            // 巡航 130km/h
    if (Math.abs(diffFar) > 0.35) target = 26;         // カーブ手前は減速
    if (Math.abs(diffFar) > 0.7) target = 19;
    return {
      throttle: speed < target,
      brake: speed > target + 3,
      handbrake: sharp && speed > 14,
      steer: clamp(diff * (player.drifting ? 2.2 : 1.6), -1, 1),
    };
  }

  // ------------------------------------------------------------ mission ---
  const missionPopupEl = document.getElementById('mission-popup');
  const missionObjEl = document.getElementById('mission-obj');
  let missionPopupTimer = 0;

  // ゲームシナリオ.txt を読む。失敗しても既定の5件で動くようにする。
  function parseScenarios(text) {
    const out = [];
    let car = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const mCar = line.match(/^車両[:：]\s*(.+)$/);
      const mMsg = line.match(/^指令[:：]\s*(.+)$/);
      if (mCar) car = mCar[1].trim();
      else if (mMsg && car) { out.push({ car, msg: mMsg[1].trim() }); car = null; }
    }
    return out;
  }
  async function loadScenarios() {
    try {
      const res = await fetch(encodeURIComponent('ゲームシナリオ') + '.txt', { cache: 'no-store' });
      if (res.ok) {
        const sc = parseScenarios(await res.text());
        if (sc.length) return sc;
      }
    } catch (_) { /* フォールバックへ */ }
    return [
      { car: 'keitora03.vox', msg: '本部より緊急指令!管内で銅線ケーブルの盗難が発生した。逃亡している緑の軽トラを追跡、確保せよ。' },
      { car: 'nissan2.vox', msg: '本部より緊急指令!管内でひったくりが多発している。逃走中の青い日産セダンを追跡、確保せよ。' },
      { car: 'nissan3.vox', msg: '本部より緊急指令!管内で車上荒らしが発生した。逃走中の黄色い日産セダンを追跡、確保せよ。' },
    ];
  }

  function missionPopup(text, kind) {
    missionPopupEl.className = kind === 'caught' ? 'caught' : 'command';
    const head = kind === 'caught' ? 'CASE CLOSED' : '緊急指令 / EMERGENCY';
    missionPopupEl.innerHTML = '<span class="head"></span>';
    missionPopupEl.firstChild.textContent = head;
    missionPopupEl.appendChild(document.createTextNode(text));
    missionPopupEl.classList.add('show');
    clearTimeout(missionPopupTimer);
    missionPopupTimer = setTimeout(() => missionPopupEl.classList.remove('show'), kind === 'caught' ? 2800 : 6500);
  }
  function missionObjective(text) {
    if (text) { missionObjEl.textContent = '🚨 追跡中: ' + text; missionObjEl.classList.add('show'); }
    else missionObjEl.classList.remove('show');
  }
  function missionTargetLabel(msg) {
    const m = msg.match(/(?:逃亡中の|逃走中の|逃亡している|逃走している)(.{2,24}?)を(?:追跡|確保)/)
      || msg.match(/([^。、]{2,24}?)を(?:追跡|確保)/)
      || msg.match(/([^。、]{2,24}?)が(?:逃走|逃亡)/);
    return m ? m[1] : '犯人車両';
  }
  function missionFindMesh(carFile) {
    const enc = encodeURIComponent(carFile);
    const hit = missionCpuCars.find((c) => c.url.endsWith(enc) || c.url.endsWith('/' + carFile));
    return (hit || missionCpuCars[0] || {}).mesh || null;
  }

  function missionIssue() {
    const idx = mission.queue.shift();
    const sc = missionScenarios[idx];
    const mesh = missionFindMesh(sc.car);
    const routes = (missionRoutes && missionRoutes.length) ? missionRoutes
      : (missionRingWps ? [missionRingWps] : null);
    if (!mesh || !routes) {                      // 車両/コースが無ければスキップして次へ
      mission.phase = mission.queue.length ? 'waiting' : 'done';
      mission.nextAt = performance.now() + 60000;
      return;
    }
    const wps = routes[Math.floor(Math.random() * routes.length)];   // 毎回ランダムなコース
    const s = Math.floor(Math.random() * wps.length);
    const a = wps[s], b = wps[(s + 1) % wps.length];
    const bike = /(^|\/)kabu\d*\.vox$/i.test(sc.car);   // カブはバイク: 影・当たりを小さく
    const g = makeCarGroup(mesh.clone(), false, bike);
    const crim = {
      group: g.group, tilt: g.tilt,
      pos: new THREE.Vector3(a.x, 0, a.z),
      heading: Math.atan2(b.x - a.x, b.z - a.z), v: 0, base: 30,   // 30 m/s = 108 km/h
      wps, idx: (s + 1) % wps.length, radius: carRadiusFor(bike, g.group), criminal: true,
    };
    aiCars.push(crim);
    mission.active = crim;
    mission.phase = 'active';
    missionPopup(sc.msg, 'command');
    missionObjective(missionTargetLabel(sc.msg));
  }
  function missionCapture() {
    const c = mission.active;
    if (c) {
      scene.remove(c.group);
      const i = aiCars.indexOf(c);
      if (i >= 0) aiCars.splice(i, 1);
    }
    mission.active = null;
    missionPopup('犯人確保!', 'caught');
    missionObjective('');
    if (mission.queue.length) { mission.phase = 'waiting'; mission.nextAt = performance.now() + 60000; }
    else mission.phase = 'done';
  }
  function updateMission() {
    if (!missionEnabled || demoActive) return;
    if (mission.phase === 'waiting' && performance.now() >= mission.nextAt) missionIssue();
    else if (mission.phase === 'active' && mission.active && missionHit) missionCapture();
  }

  // ------------------------------------------------------------- update ---
  function updatePlayer(dt) {
    // 4コースデモはすべて各コースのY自動運転と同じ5速巡航。
    const guided=wakLoop && (autoDrive || demoActive) && !window.__devTool?.on;   // 稚内: デモも Y と同じ道を走る
    if (demoActive) player.gear = car2AutoRoute ? 6 : (SUZUKA_MODE ? 5 : 3);
    // gears
    // シフトが実際に動いた時だけ音を鳴らす（端で押しても鳴らさない）。
    if (shiftUp) {
      const next = Math.min(player.gear + 1, GEARS.length - 1);
      if (next !== player.gear) AUDIO.playGearShift();
      player.gear = next;
      shiftUp = false;
    }
    if (shiftDown) {
      const next = Math.max(player.gear - 1, 0);
      if (next !== player.gear) AUDIO.playGearShift();
      player.gear = next;
      shiftDown = false;
    }
    if(guided) player.gear=5;
    const gear = GEARS[player.gear];

    let throttle, brake, handbrake, input;
    if (demoActive && !guided) {
      // 各コースのデモはY自動運転と同じルート/速度/ドリフト制御を使う。
      const c = car2AutoRoute ? car2Autopilot() : demoAutopilot();
      throttle = c.throttle; brake = c.brake; handbrake = c.handbrake; input = c.steer;
    } else if(guided){
      const target=wakLoop.target(), speed=player.vel.length();
      throttle=speed<target; brake=speed>target+.6; handbrake=false; input=0;
    } else if (autoDrive && car2AutoRoute) {
      if (player.gear < 6) player.gear = 6;   // 自動運転は5速固定で巡航
      const c = car2Autopilot();
      throttle = c.throttle; brake = c.brake; handbrake = c.handbrake; input = c.steer;
    } else if (indyBankCrossDebug) {
      // 急バンク再現試験は、実プレイと同じくアクセルとドリフトを維持する。
      throttle = true;
      brake = false;
      handbrake = true;
      input = 0;
    } else {
      throttle = !!keys['s'] || gamepadState.throttle;   // S / RT = アクセル
      if (throttle && GUNMA_THEME_LABEL) startGunmaTheme();
      brake = !!keys['a'] || gamepadState.brake;         // A / LT = ブレーキ
      handbrake = !!(keys[' '] || keys['z']) || gamepadState.handbrake; // Space・Z / ガムパッドA = ドリフト
      input = clamp((keys['arrowleft'] ? 1 : 0) - (keys['arrowright'] ? 1 : 0) + gamepadState.steer, -1, 1);
    }
    player.braking = !!brake;
    if (window.__devTool?.on) { throttle = false; handbrake = false; brake = true; input = 0; }   // 開発モード中は車を止める(キーで動かない)
    // steering (less lock at speed, extra lock while sliding for counter-steer)
    const speedAlong = player.vel.x * Math.sin(player.heading) + player.vel.z * Math.cos(player.heading);
    let lock = 0.55 / (1 + Math.abs(speedAlong) * (player.drifting ? 0.02 : 0.055));
    // 1 秒で向きが変わる量の上限(利用者の指示の表: 40・60km/h で 80 度、100km/h で 70 度、150km/h で 45 度、200km/h で 35 度。
    // あいだは直線でつなぎ、200km/h より速いと速さに反比例して減る)。20km/h より遅い所はハンドルの切れる限界のまま。ドリフト中は今のまま
    if (!player.drifting && Math.abs(speedAlong) > 1) {
      const v = Math.abs(speedAlong), kmh = v * 3.6, T = [[60, 80], [100, 70], [150, 45], [200, 35]];
      let deg = 80;
      if (kmh >= 200) deg = 35 * 200 / kmh;
      else if (kmh > 60) for (let k = 0; k < T.length - 1; k++) if (kmh <= T[k + 1][0]) { const [a, da] = T[k], [b, db] = T[k + 1]; deg = da + (db - da) * (kmh - a) / (b - a); break; }
      const yawMax = deg * Math.PI / 180;
      lock = Math.min(lock, Math.atan(yawMax * 2.8 / v));
    }
    player.steer += (input * lock - player.steer) * Math.min(1, dt * 7);
    if (Math.abs(speedAlong) > 0.05) {
      const yawGain = player.drifting ? 1.6 : 1.0;
      player.heading += (speedAlong / 2.8) * Math.tan(player.steer) * yawGain * dt;
    }

    // decompose momentum against the (new) heading: the mismatch is wheel slip
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    const sx = -fz, sz = fx;
    let vF = player.vel.x * fx + player.vel.z * fz;   // along the car
    let vS = player.vel.x * sx + player.vel.z * sz;   // sideways slip
    const vBefore = vF;

    // drift state: handbrake at speed kicks the tail out, momentum keeps it out
    player.drifting = (handbrake && Math.abs(vF) > 4) || (player.drifting && Math.abs(vS) > 1.4);

    if (throttle && gear.acc > 0) {
      // torque tapers off as the gear approaches its top speed
      const t = vF / gear.vmax;                       // >0 when moving with the gear
      const factor = clamp(1 - Math.max(t, 0), 0, 1);
      const accelMultiplier = gear.vmax > 0 ? PLAYER_ACCEL_MULTIPLIER : 1;
      vF += Math.sign(gear.vmax) * gear.acc * accelMultiplier * factor * dt;
    }
    if (WAKKANAI_COURSE && tokyoEkiCity && Math.abs(vF) > 0.2) {
      const { x, z } = player.pos;
      const height = tokyoEkiCity.heightAt;
      let rise = height(x + fx * 3, z + fz * 3) - height(x - fx * 3, z - fz * 3);
      if (Math.abs(rise) > .5 && tokyoEkiCity.fordNear?.(x, z)) rise = Math.sign(rise) * .5;   // 小川・湖の岸: 急でも上がれるように、坂の重さを軽くする
      vF -= 9.81 * rise / Math.hypot(6, rise) * dt;
    }
    if (brake) {
      const dec = 11 * dt;
      vF -= clamp(vF, -dec, dec);
    }
    if (handbrake) {
      const dec = 6 * dt;                             // locked rear wheels scrub speed
      vF -= clamp(vF, -dec, dec);
    }
    // rolling resistance + aero drag + engine braking when off throttle
    // エンジンブレーキ(アクセルを離した時)は 0.5m/s²(前は 0.9。利用者「すごくかかる」)。ニュートラルでは無し
    const drag = 0.25 + Math.abs(vF) * 0.012 + (throttle || gear.acc === 0 ? 0 : 0.5);
    vF -= clamp(vF, -drag * dt, drag * dt);
    // over-rev after a downshift: engine drags the car toward the gear's max
    // 引き戻す強さは 1 秒あたり差の 0.6 倍、ただし減速は 2.0m/s² まで(前は差の 1.2 倍で上限なし。3 速で 100km/h だと 8m/s² もかかっていた)
    if (gear.acc > 0 && Math.abs(vF) > Math.abs(gear.vmax) && Math.sign(vF) === Math.sign(gear.vmax)) {
      const pull = (gear.vmax - vF) * Math.min(1, dt * 0.6), cap = 2.0 * dt;
      vF += clamp(pull, -cap, cap);
    }
    if (vF > PLAYER_TOP_SPEED) vF = PLAYER_TOP_SPEED;

    // lateral tyre grip: strong normally, nearly gone while drifting
    vS *= Math.exp(-(player.drifting ? 1.1 : 7.0) * dt);
    vS -= clamp(vS, -2 * dt, 2 * dt);

    player.vel.set(fx * vF + sx * vS, 0, fz * vF + sz * vS);
    // 移動後では高速時に薄い壁を通り越すため、現在位置から移動予定距離の
    // 全体へ先行レイを飛ばし、速度を壁面方向から除いてから移動する。
    const wallBlockedThisFrame = mapRoot && !guided ? collideWalls(dt) : false;
    if(guided){
      wakLoop.move(player,dt,vF);
      neoLastFreePos={x:player.pos.x,z:player.pos.z};
      tokyoEkiCity.setBlockFrom(player.pos.x,player.pos.z);
    }else advancePlayerAcrossMap(player.vel.x * dt, player.vel.z * dt);

    // world bounds
    if (player.pos.x < BOUND_X_MIN || player.pos.x > BOUND_X_MAX) {
      player.pos.x = clamp(player.pos.x, BOUND_X_MIN, BOUND_X_MAX);
      player.vel.x *= -0.3;
    }
    if (Math.abs(player.pos.z) > BOUND_Z) { player.pos.z = clamp(player.pos.z, -BOUND_Z, BOUND_Z); player.vel.z *= -0.3; }

    // collisions: push out of the obstacle and reflect the velocity off it
    function collideCircle(cx, cz, r) {
      const dx = player.pos.x - cx, dz = player.pos.z - cz;
      const min = player.radius + r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-6) return false;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      player.pos.x = cx + nx * min;
      player.pos.z = cz + nz * min;
      const dot = player.vel.x * nx + player.vel.z * nz;
      if (dot < 0) {
        player.vel.x -= 1.6 * dot * nx;
        player.vel.z -= 1.6 * dot * nz;
        player.vel.multiplyScalar(0.5);
      }
      return true;
    }
    if (COURSE_KEY !== 'sea') {
      for (const o of obstacles) collideCircle(o.x, o.z, o.r);
    }
    // CPU車との衝突は、車の向きに合わせた長方形（車体よりやや小さめ）で判定する。
    // ユーザー車側は前後2点の円で近似し、長方形へ入り込んだ分だけ外へ押し出す。
    function collideCarRect(cx, cz, heading, halfL, halfW) {
      const fxr = Math.sin(heading), fzr = Math.cos(heading);   // 相手の前方
      const rxr = fzr, rzr = -fxr;                              // 相手の右方
      const pfx = Math.sin(player.heading), pfz = Math.cos(player.heading);
      let hit = false;
      for (const off of [1.4, -1.4]) {
        const px = player.pos.x + pfx * off;
        const pz = player.pos.z + pfz * off;
        const dx = px - cx, dz = pz - cz;
        const lf = clamp(dx * fxr + dz * fzr, -halfL, halfL);
        const lr = clamp(dx * rxr + dz * rzr, -halfW, halfW);
        const nearX = cx + fxr * lf + rxr * lr;
        const nearZ = cz + fzr * lf + rzr * lr;
        let nx = px - nearX, nz = pz - nearZ;
        const d2 = nx * nx + nz * nz;
        if (d2 >= player.radius * player.radius) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-6) {
          // 中心まで食い込んだ場合は相手の中心から離れる向きへ出す。
          const away = Math.hypot(dx, dz) || 1;
          nx = dx / away;
          nz = dz / away;
          d = 0;
        } else {
          nx /= d;
          nz /= d;
        }
        const push = player.radius - d;
        player.pos.x += nx * push;
        player.pos.z += nz * push;
        const dot = player.vel.x * nx + player.vel.z * nz;
        if (dot < 0) {
          player.vel.x -= 1.6 * dot * nx;
          player.vel.z -= 1.6 * dot * nz;
          player.vel.multiplyScalar(0.5);
        }
        hit = true;
      }
      return hit;
    }
    // 自動運転中(Yキー・デモ)はCPU車とすり抜ける。ユーザー車はルート上を、
    // CPU車は走行ライン上を、どちらも毎フレーム強制されるため、当たり判定を
    // 効かせると押し合いになって両方その場で止まってしまう。
    // ユーザーが操作している間は従来どおり当たり判定あり（ぶつかれば避ける）。
    // 海岸線は交通量を優先し、操作中も相互にすり抜ける。
    // 首都高速も、ドリフトで抜きつ抜かれつを楽しめるようにユーザー車とすり抜ける。
    const cpuCollisionOff = STRAIGHT_SEQUENCE_COURSE || TOUGE_COURSE || CAR2_MODE
      || demoActive || autoDrive;
    document.body.dataset.playerCpuCollisionMode = cpuCollisionOff ? 'pass' : 'solid';
    if (!cpuCollisionOff) {
      for (const ai of aiCars) {
        // 出番待ちの車（非表示）には当たらない。位置が残ったままなので、
        // 判定すると見えない車に衝突する。
        if (ai.appearManaged && !ai.active) continue;
        // 普通車2.1×4.6mに対し1.9×4.2mの長方形（やや小さめ＝ユーザー指定）。
        // 長さは車体の実寸に合わせてあるので、track.vox など長い車では長くなる。
        const halfL = ai.group.userData.collideHalfLength
          ?? (ai.kabu ? BIKE_COLLIDE_HALF_LENGTH : CAR_COLLIDE_HALF_LENGTH);
        const halfW = ai.group.userData.collideHalfWidth
          ?? (ai.kabu ? BIKE_COLLIDE_HALF_WIDTH : CAR_COLLIDE_HALF_WIDTH);
        if (collideCarRect(
          ai.group.position.x, ai.group.position.z, ai.heading, halfL, halfW
        )) {
          document.body.dataset.playerCpuCollisions = String(
            Number(document.body.dataset.playerCpuCollisions || 0) + 1
          );
        }
      }
      if (tokyoLife) for (const m of tokyoLife.still(player.pos.x, player.pos.z)) collideCarRect(m.x, m.z, m.heading, m.halfL, m.halfW);   // TOKYO: 駐車の車だけ。走る車とは互いにすり抜ける(利用者の指示)
      if (osakaMob) for (const m of osakaMob.cars) {   // 大阪のモブの車
        if (m.placed && Math.abs(m.x - player.pos.x) < 8 && Math.abs(m.z - player.pos.z) < 8 && Math.abs(m.y - player.pos.y) < 3
          && collideCarRect(m.x, m.z, m.heading, m.halfL, m.halfW)) osakaMob.hit(m);
      }
    }

    // 犯人車への接触判定は、犯人が updateAI で動く前(=衝突を解決したこの時点)で行う。
    // 高速で毎フレーム約1.6m進むため、動いた後だと射程から外れて取り逃がしてしまう。
    missionHit = false;
    if (mission.active) {
      const c = mission.active;
      const dx = player.pos.x - c.pos.x, dz = player.pos.z - c.pos.z;
      const reach = player.radius + c.radius + 1.6;   // 体当たりで確保
      if (dx * dx + dz * dz < reach * reach) missionHit = true;
    }

    // custom maps: collide with vertical structures, ride on the surface
    let slopePitch = 0;
    let mapSurfaceAligned = false;
    playerOnSand = false; playerDust = 0;
    if (mapRoot) {
      let roadSurface = keepCar2OnRoad();
      const wrongLayerAfterWall = roadSurface
        && Math.abs(roadSurface.point.y - player.pos.y) > playerVehicleHeight * 0.75;
      if (wallBlockedThisFrame && (!roadSurface || wrongLayerAfterWall)) {
        // 壁際で走行面を見失ったり、壁の向こう側の屋根・上層を拾った場合は、
        // 直前の正常な接地位置へ戻して宙に浮く状態を防ぐ。
        player.pos.copy(car2LastRoadPos);
        player.vel.multiplyScalar(0.2);
        roadSurface = getMapSurfaceAt(player.pos.x, player.pos.z, player.pos.y);
      }
      if (roadSurface?.face) {
        playerOnSand = sandMeshes.includes(roadSurface.object)
          || !!(OSM_COURSE && tokyoEkiCity?.isSand?.(player.pos.x, player.pos.z))   // 日本橋・湘南: 砂浜
          || !!((FUJI_COURSE || AKAGI_COURSE) && roadSurface.object === gunmaCourse?.ground && gunmaCourse.softGroundAt?.(player.pos.x, player.pos.z));   // 富士: 草地・砂地
        if ((FUJI_COURSE || AKAGI_COURSE) && COURSE_KEY !== 'akagi' && playerOnSand) {   // 赤城山は草地でも遅くしない(利用者の指示)
          // 富士: 草地・砂地では速さが半分まで落ちる
          const cap = PLAYER_TOP_SPEED * 0.5, sp = player.vel.length();
          if (sp > cap) player.vel.multiplyScalar(Math.max(cap / sp, Math.exp(-2.5 * dt)));
        }
        playerDust = groundDustAt(roadSurface);
        document.body.dataset.playerSurface = playerOnSand ? 'sand' : 'drivable';
        document.body.dataset.playerDust = String(playerDust);
        mapFallVelocity = 0;
        mapMissingSurfaceTime = 0;
        // 中心面の法線でバンクを取得する。親グループが旋回角を持つため、
        // 法線は車体ローカルへ戻してからピッチ/ロールへ変換する。
        roadSurfaceNormal.copy(roadSurface.face.normal)
          .transformDirection(roadSurface.object.matrixWorld)
          .normalize();
        // 表裏が逆の面でも、車体の上方向へ揃えてから傾きを計算する。
        if (roadSurfaceNormal.y < 0) roadSurfaceNormal.negate();
        roadSurfaceLocalUp.copy(roadSurfaceNormal)
          .applyAxisAngle(UP, -player.heading)
          .normalize();
        let roadPitch = Math.atan2(roadSurfaceLocalUp.z, roadSurfaceLocalUp.y);
        let roadRoll = Math.atan2(-roadSurfaceLocalUp.x, roadSurfaceLocalUp.y);

        // 4輪位置で路面を測る。斜めに坂へ入る場合や、片側だけバンクへ入る場合も
        // 車体全体に対するピッチ・ロール・中心高を同時に求める。
        const rightX = fz;
        const rightZ = -fx;
        const centerSurfaceY = roadSurface.point.y;
        // ぐんまーの低い垂直リップは、前輪が先に上面を拾うことで車体を
        // 短い仮想坂のように持ち上げる。他マップは従来値のまま。
        const maxWheelLayerError = Math.max(
          0.32,
          playerClimbHeight * 1.1,
          roadSeamAssistHeight(roadSurface.object)
        );
        const sampleWheelY = (forward, right) => {
          const dx = fx * forward + rightX * right;
          const dz = fz * forward + rightZ * right;
          if (roadSurface.seaBridgeInfo) {
            // 仮想スロープ上では4輪それぞれの進み具合から高さを求める。
            // 前輪→後輪の順に上下するため、道路と草地の往復でも車体が自然に傾く。
            return seaBridgeHeightAt(
              roadSurface.seaBridgeInfo,
              player.pos.x + dx,
              player.pos.z + dz
            );
          }
          // 中心面の平面上で予想した高さを基準にする。これにより橋・トンネル・
          // バンクで一輪だけ下層の面を拾い、車体が地面へ沈むことを防ぐ。
          const expectedY = centerSurfaceY
            - (roadSurfaceNormal.x * dx + roadSurfaceNormal.z * dz)
              / Math.max(0.05, roadSurfaceNormal.y);
          const surface = getMapSurfaceAt(player.pos.x + dx, player.pos.z + dz, expectedY);
          if (!surface) return expectedY;
          const layerError = surface.point.y - expectedY;
          if (Math.abs(layerError) > maxWheelLayerError) return expectedY;
          // 数cmの三角面誤差は姿勢計算へ入れず、連続した坂・バンクはそのまま使う。
          return Math.abs(layerError) < 0.035 ? expectedY : surface.point.y;
        };
        const frontLeftY = sampleWheelY(PLAYER_AXLE_HALF, -PLAYER_TRACK_HALF);
        const frontRightY = sampleWheelY(PLAYER_AXLE_HALF, PLAYER_TRACK_HALF);
        const rearLeftY = sampleWheelY(-PLAYER_AXLE_HALF, -PLAYER_TRACK_HALF);
        const rearRightY = sampleWheelY(-PLAYER_AXLE_HALF, PLAYER_TRACK_HALF);
        const frontY = (frontLeftY + frontRightY) * 0.5;
        const rearY = (rearLeftY + rearRightY) * 0.5;
        const leftY = (frontLeftY + rearLeftY) * 0.5;
        const rightY = (frontRightY + rearRightY) * 0.5;
        roadPitch = -Math.atan2(frontY - rearY, PLAYER_AXLE_HALF * 2);
        roadRoll = Math.atan2(rightY - leftY, PLAYER_TRACK_HALF * 2);
        // ぐんまーの粗い路面は、4点が同一平面に乗らない「ねじれ」がある。
        // 平均高だと高い側へ車体がめり込むため、求めた剛体平面が全支持点より
        // 必ず上になる最小の中心高を使う（低い側のタイヤが少し浮くのは許容）。
        const forwardSlope = (frontY - rearY) / (PLAYER_AXLE_HALF * 2);
        const rightSlope = (rightY - leftY) / (PLAYER_TRACK_HALF * 2);
        const supportCenterY = Math.max(
          centerSurfaceY,
          frontLeftY - forwardSlope * PLAYER_AXLE_HALF
            + rightSlope * PLAYER_TRACK_HALF,
          frontRightY - forwardSlope * PLAYER_AXLE_HALF
            - rightSlope * PLAYER_TRACK_HALF,
          rearLeftY + forwardSlope * PLAYER_AXLE_HALF
            + rightSlope * PLAYER_TRACK_HALF,
          rearRightY + forwardSlope * PLAYER_AXLE_HALF
            - rightSlope * PLAYER_TRACK_HALF
        );
        player.pos.y = supportCenterY
          + CAR_CONFIGS[PLAYER_CAR_KEY].groundOffset + 0.012;
        roadTiltEuler.set(roadPitch, 0, roadRoll);
        roadTiltTarget.setFromEuler(roadTiltEuler);
        mapSurfaceAligned = true;
        document.body.dataset.playerFallingOutsideRoad = 'false';
        if (seaRoadGrassDebug) {
          seaRoadGrassDebug.minY = Math.min(seaRoadGrassDebug.minY, player.pos.y);
          seaRoadGrassDebug.maxY = Math.max(seaRoadGrassDebug.maxY, player.pos.y);
          seaRoadGrassDebug.maxYStep = Math.max(
            seaRoadGrassDebug.maxYStep,
            Math.abs(player.pos.y - seaRoadGrassDebug.lastY)
          );
          seaRoadGrassDebug.maxTiltDeg = Math.max(
            seaRoadGrassDebug.maxTiltDeg,
            THREE.MathUtils.radToDeg(Math.max(Math.abs(roadPitch), Math.abs(roadRoll)))
          );
          seaRoadGrassDebug.lastY = player.pos.y;
        }
        if (indyBankCrossDebug) {
          indyBankCrossDebug.frames++;
          if (player.drifting) indyBankCrossDebug.driftFrames++;
          indyBankCrossDebug.minY = Math.min(indyBankCrossDebug.minY, player.pos.y);
          indyBankCrossDebug.maxY = Math.max(indyBankCrossDebug.maxY, player.pos.y);
          indyBankCrossDebug.minSpeed = Math.min(
            indyBankCrossDebug.minSpeed,
            player.vel.length()
          );
          indyBankCrossDebug.maxTiltDeg = Math.max(
            indyBankCrossDebug.maxTiltDeg,
            THREE.MathUtils.radToDeg(Math.max(Math.abs(roadPitch), Math.abs(roadRoll)))
          );
        }
      } else {
        if (MAP_CONFIG.fallOutsideRoad) {
          // M08道路の外では、緑地・建物上面など別材質を足場として拾わない。
          // ただし三角面のごく小さな継ぎ目は0.12秒だけ保持し、走行中の瞬間的な
          // レイ抜けで落下しないようにする。
          mapMissingSurfaceTime += dt;
          if (mapMissingSurfaceTime > 0.12) {
            mapFallVelocity = Math.max(-45, mapFallVelocity - 18 * dt);
            player.pos.y += mapFallVelocity * dt;
            document.body.dataset.playerFallingOutsideRoad = 'true';
          }
        } else {
          // 小さな穴やメッシュ境界では直前の高さ・傾きを保持する。無条件の
          // 下向きレイは道路下の地面を拾い、坂道カーブで落下する原因になる。
          mapSurfaceAligned = true;
          if (TOUGE_COURSE && GRID_GROUND_COURSE && (mapMissingSurfaceTime += dt) > 0.15) {
            // 峠・湖のコース: 0.15 秒より長く足場がない = 宙に浮いている。下の面まで落とし、地面の下なら上へ戻す
            const all = getMapSurfacesAt(player.pos.x, player.pos.z).map((h) => h.point.y), low = all.filter((y) => y <= player.pos.y);
            if (low.length) { mapFallVelocity = Math.max(-30, mapFallVelocity - 18 * dt); player.pos.y = Math.max(Math.max(...low) + 0.02, player.pos.y + mapFallVelocity * dt); }
            else if (all.length) player.pos.y = Math.min(...all) + 0.02;
          }
        }
      }
    } else {
      // 街モード: ドリフトコースの坂に乗る(平地では高さ 0 で従来どおり)
      const gy = courseHeightAt(player.pos.x, player.pos.z);
      player.pos.y += (gy - player.pos.y) * Math.min(1, dt * 9);
      const hx = Math.sin(player.heading) * 3, hz = Math.cos(player.heading) * 3;
      const hF = courseHeightAt(player.pos.x + hx, player.pos.z + hz);
      const hB = courseHeightAt(player.pos.x - hx, player.pos.z - hz);
      slopePitch = Math.atan2(hF - hB, 6);   // 登りで + / 下りで -
    }

    if (seaSideCrossDebug && player.pos.x <= seaSideCrossDebug.targetX) {
      document.body.dataset.debugSeaSideCross = 'passed';
      document.body.dataset.debugSeaSideCrossDistance =
        (seaSideCrossDebug.startX - player.pos.x).toFixed(2);
      document.body.dataset.debugSeaSideCrossBlockedStops =
        document.body.dataset.mapBlockedSurfaceStops || '0';
      player.vel.set(0, 0, 0);
      seaSideCrossDebug = null;
    }
    if (seaGrassClimbDebug && player.pos.x >= seaGrassClimbDebug.targetX) {
      document.body.dataset.debugSeaGrassClimb = 'passed';
      document.body.dataset.debugSeaGrassClimbDistance =
        (player.pos.x - seaGrassClimbDebug.startX).toFixed(2);
      document.body.dataset.debugSeaGrassClimbFinalY = player.pos.y.toFixed(3);
      document.body.dataset.debugSeaGrassClimbRise =
        (player.pos.y - seaGrassClimbDebug.startY).toFixed(3);
      document.body.dataset.debugSeaGrassClimbBlockedStops =
        document.body.dataset.mapBlockedSurfaceStops || '0';
      document.body.dataset.debugSeaGrassClimbBridgeUses =
        document.body.dataset.mapSeaForwardBridgeUses || '0';
      player.vel.set(0, 0, 0);
      seaGrassClimbDebug = null;
    }
    if (seaRoadGrassDebug) {
      if (
        seaRoadGrassDebug.phase === 'outbound'
        && player.pos.x <= seaRoadGrassDebug.targetX
      ) {
        seaRoadGrassDebug.phase = 'return';
        player.heading = Math.PI / 2;
        player.vel.set(8, 0, 0);
        document.body.dataset.debugSeaRoadGrass = 'return';
      } else if (
        seaRoadGrassDebug.phase === 'return'
        && player.pos.x >= seaRoadGrassDebug.startX
      ) {
        document.body.dataset.debugSeaRoadGrass = 'passed';
        document.body.dataset.debugSeaRoadGrassMinY =
          seaRoadGrassDebug.minY.toFixed(3);
        document.body.dataset.debugSeaRoadGrassMaxY =
          seaRoadGrassDebug.maxY.toFixed(3);
        document.body.dataset.debugSeaRoadGrassMaxYStep =
          seaRoadGrassDebug.maxYStep.toFixed(4);
        document.body.dataset.debugSeaRoadGrassMaxTiltDeg =
          seaRoadGrassDebug.maxTiltDeg.toFixed(2);
        document.body.dataset.debugSeaRoadGrassBridgeUses =
          document.body.dataset.mapSeaForwardBridgeUses || '0';
        player.vel.set(0, 0, 0);
        seaRoadGrassDebug = null;
      }
    }
    if (indyBankCrossDebug) {
      const reachedTarget = indyBankCrossDebug.directionX > 0
        ? player.pos.x >= indyBankCrossDebug.target.x
        : player.pos.x <= indyBankCrossDebug.target.x;
      const returnedToStart = indyBankCrossDebug.directionX > 0
        ? player.pos.x <= indyBankCrossDebug.start.x
        : player.pos.x >= indyBankCrossDebug.start.x;
      if (indyBankCrossDebug.phase === 'climb' && reachedTarget) {
        indyBankCrossDebug.phase = 'descent';
        const descentHeading = indyBankCrossDebug.directionX > 0
          ? -Math.PI / 2
          : Math.PI / 2;
        player.heading = descentHeading - indyBankCrossDebug.directionX * 0.45;
        player.vel.set(-indyBankCrossDebug.directionX * 10, 0, 0);
        player.drifting = true;
        document.body.dataset.debugIndyBankCross = 'descent';
      } else if (indyBankCrossDebug.phase === 'descent' && returnedToStart) {
        document.body.dataset.debugIndyBankCross = 'passed';
        document.body.dataset.debugIndyBankCrossMinY =
          indyBankCrossDebug.minY.toFixed(3);
        document.body.dataset.debugIndyBankCrossMaxY =
          indyBankCrossDebug.maxY.toFixed(3);
        document.body.dataset.debugIndyBankCrossMinSpeedKmh =
          (indyBankCrossDebug.minSpeed * 3.6).toFixed(1);
        document.body.dataset.debugIndyBankCrossMaxTiltDeg =
          indyBankCrossDebug.maxTiltDeg.toFixed(2);
        document.body.dataset.debugIndyBankCrossDriftPercent = (
          indyBankCrossDebug.driftFrames
          / Math.max(1, indyBankCrossDebug.frames) * 100
        ).toFixed(1);
        document.body.dataset.debugIndyBankCrossWallHits = String(
          mapWallCollisionCount - indyBankCrossDebug.startWallHits
        );
        document.body.dataset.debugIndyBankCrossSeamPasses =
          document.body.dataset.indyBankSeamPasses || '0';
        player.vel.set(0, 0, 0);
        indyBankCrossDebug = null;
      }
    }

    // visuals
    player.group.position.copy(player.pos);
    player.group.rotation.y = player.heading;   // テールランプ残像はCPU車のみ
    const acc = (vF - vBefore) / Math.max(dt, 1e-4);
    player.accSmooth += (acc - player.accSmooth) * Math.min(1, dt * 5);
    // 荷重移動:
    // 左操舵(正)では右側を沈め、右操舵(負)では左側を沈める。
    // 加速(正)では後ろを沈め、減速・ブレーキ(負)では前を沈める。
    const driveRoll = clamp(-player.steer * vF * 0.010 + vS * 0.008, -0.09, 0.09);
    const drivePitch = clamp(-player.accSmooth * 0.006, -0.28, 0.28);
    if (mapSurfaceAligned) {
      // 路面だけを滑らかに追従させ、以前の旋回・加減速の傾きは遅延なしで重ねる。
      // 前後車軸の高さと同時に姿勢を合わせるため、路面側も遅延させない。
      smoothedRoadTilt.copy(roadTiltTarget);
      driveTiltEuler.set(drivePitch, 0, driveRoll);
      driveTiltTarget.setFromEuler(driveTiltEuler);
      combinedTiltTarget.copy(smoothedRoadTilt).multiply(driveTiltTarget);
      player.tilt.quaternion.copy(combinedTiltTarget);
      // 富士: 加速・旋回で車体が傾いても、下がった側(後ろ・外側)が路面にめり込まないように持ち上げる
      player.tilt.position.y = FUJI_COURSE ? 2.3 * Math.abs(Math.sin(drivePitch)) + 0.9 * Math.abs(Math.sin(driveRoll)) : 0;
    } else {
      player.tilt.position.y = 0;
      // 手続き生成コースでも同じ荷重移動方向を使い、地形ピッチを加える。
      player.tilt.rotation.z = driveRoll;
      player.tilt.rotation.x = clamp(drivePitch - slopePitch, -0.28, 0.28);
    }

    // D02砂浜は通常走行でも砂煙を出す。ドリフト中は発生間隔を短くして濃くする。
    const sandDustHeavy = player.drifting && Math.abs(vS) > 1.6;
    if (playerDust > 0 && player.vel.length() > 1.0 && dustPool.length) {
      emitSandDust(fx, fz, sx, sz, dt, sandDustHeavy, playerDust);
    } else if (player.drifting && Math.abs(vS) > 1.6) {
      emitTyreFx(fx, fz, sx, sz, dt);
    }

    // sound
    AUDIO.update(dt, {
      gear: player.gear,
      rpm: gear.vmax !== 0 ? clamp(Math.abs(vF / gear.vmax), 0, 1) : 0,
      throttle,
      slip: Math.abs(vS),
      drifting: player.drifting,
      brakeSkid: brake && Math.abs(vF) > 6,
      speed: Math.abs(vF),
      // 自動運転中は重ね音(アクセルON/OFFで変わるほう)を止める。
      // 自分で操作していないのに音だけ賑やかになってうるさいため。
      autoDrive: autoDrive || demoActive,
    });

    updateInteriorSound(player.vel.length() * 3.6);

    // HUD
    speedEl.textContent = Math.round(player.vel.length() * 3.6);
    gearEls.forEach((el, i) => el.classList.toggle('on', i === player.gear));
    if(drivingLabel && drivingLabel.hidden===autoDrive) drivingLabel.hidden=!autoDrive;
    driftEl.classList.toggle('on', player.drifting);
    let rpm = 0.12;
    if (player.gear !== 1) rpm = clamp(Math.abs(vF / gear.vmax), 0, 1);
    if (throttle && player.gear !== 1) rpm = Math.max(rpm, 0.3);
    rpmEl.style.width = (rpm * 100).toFixed(1) + '%';
    rpmEl.classList.toggle('red', rpm > 0.93);

  }

  function buildFujiSpeedProfile(path) {
    const pts = path.points, n = pts.length, v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 5 + n) % n], b = pts[i], c = pts[(i + 5) % n];
      const h1 = Math.atan2(b.x - a.x, b.z - a.z), h2 = Math.atan2(c.x - b.x, c.z - b.z);
      const turn = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
      const len = Math.hypot(c.x - a.x, c.z - a.z) / 2 || 1;
      const radius = turn > 1e-4 ? len / turn : 1e6;
      v[i] = Math.min(90, Math.sqrt((OSAKA_COURSE ? 30 : 8) * radius));   // カーブはドリフトで曲がるので自車より少し遅い(横 8m/s²)。カーブで追い抜ける。大阪のライバルは自車並み(横 30m/s²)
    }
    for (let k = 0; k < 2; k++) for (let i = n - 1; i >= 0; i--) {   // 手前から減速(輪なので2周)
      const j = (i + 1) % n, ds = path.distances[i + 1] - path.distances[i];
      v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * (OSAKA_COURSE ? 9 : 6) * ds));
    }
    return v;
  }
  let akagiTrafficProjectionAt = -Infinity;
  let akagiTrafficRouteIndex = 0;
  function updateAkagiTrafficCar(ai, dt) {
    const path = ai.gunmaPath;
    const endDistance = path.distances[path.points.length - 1];
    const now = performance.now();
    if (now - akagiTrafficProjectionAt > 250) {
      akagiTrafficRouteIndex = nearestRouteIndexTo(gunmaCourse.route, player.pos.x, player.pos.z);
      akagiTrafficProjectionAt = now;
    }
    const routeIndex = akagiTrafficRouteIndex;
    const playerDistance = ai.gunmaTraffic === 'same'
      ? ai.gunmaPath.distances[routeIndex]
      : ai.gunmaPath.distances[ai.gunmaPath.points.length - 1 - routeIndex];
    const ring = gunmaCourse.closed, wrap = (d) => ((d % path.length) + path.length) % path.length;   // 榛名湖: 一周の輪(端がない)
    let relativeDistance = ai.gunmaDistance - playerDistance;
    if (ring) relativeDistance = wrap(relativeDistance + path.length / 2) - path.length / 2;
    // 夜はCPU車を半分にする(赤城山・榛名山・榛名湖。利用者の指示)。目の前で消えないよう、300m より離れてから休ませる。朝になれば、また出てくる
    if (ai.nightRest && nightMode) {
      if (!ai.active || !ai.nightSeen || Math.abs(relativeDistance) > 300) { ai.active = false; ai.group.visible = false; ai.nightSeen = true; return; }
    }
    ai.nightSeen = true;
    // 自車から650mを超えた車、コース端で消えた車は、視界外の所定距離へ再配置。
    if (!ai.active || Math.abs(relativeDistance) > 650
      || (!ring && (ai.gunmaDistance < 20 || ai.gunmaDistance > endDistance - 20))) {
      const nextDistance = ring ? wrap(playerDistance + ai.akagiOffsetMeters) : playerDistance + ai.akagiOffsetMeters;
      if (!ring && (nextDistance < 20 || nextDistance > endDistance - 20)) {
        ai.active = false;
        ai.group.visible = false;
        return;
      }
      ai.gunmaDistance = nextDistance;
      ai.active = true;
      if (ai.looks) {   // 出し直すたびに、車かバイクかを選び直す(バイクは 25 台に 1 台、夜は 50 台に 1 台)
        const look = Math.random() < (nightMode ? 1 / 50 : 1 / 25) ? ai.looks.bike : ai.looks.car;
        if (look.group !== ai.group) { ai.group.visible = false; Object.assign(ai, { group: look.group, tilt: look.tilt, radius: look.radius, kabu: look.kabu }); }
      }
      { const ds = document.body.dataset; ds.akagiTrafficRespawns = String((+ds.akagiTrafficRespawns || 0) + 1); if (ai.kabu) ds.akagiBikeRespawns = String((+ds.akagiBikeRespawns || 0) + 1); }
      ai.group.visible = true;
    }
    ai.gunmaDistance += ai.v * dt;
    if (ring) ai.gunmaDistance = wrap(ai.gunmaDistance);
    else if (ai.gunmaDistance >= endDistance - 1) {
      ai.group.visible = false;
      ai.active = false;
      return;
    }
    const at = sampleGunmaTrafficPath(path, ai.gunmaDistance);
    const ahead = sampleGunmaTrafficPath(path, ring ? ai.gunmaDistance + 4 : Math.min(ai.gunmaDistance + 4, endDistance));
    const behind = sampleGunmaTrafficPath(path, ring ? ai.gunmaDistance - 4 + path.length : Math.max(0, ai.gunmaDistance - 4));
    ai.pos.set(at.x, at.y, at.z);
    ai.heading = Math.atan2(ahead.x - at.x, ahead.z - at.z);
    ai.group.position.copy(ai.pos);
    ai.group.rotation.y = ai.heading;
    ai.tilt.rotation.x = -Math.atan2(ahead.y - behind.y, 8);
  }

  function updateGunmaTrafficCar(ai, dt) {
    if (AKAGI_COURSE) {
      updateAkagiTrafficCar(ai, dt);
      return;
    }
    const path = ai.gunmaPath;
    if (FUJI_COURSE) {
      // サーキット: カーブの手前で減速し、出口で加速する(曲がる半径から出せる速さ。横 9m/s²、減速 6m/s²)
      if (!path.fujiSpeed) path.fujiSpeed = buildFujiSpeedProfile(path);
      let lo = 0, hi = path.points.length;
      const d0 = ((ai.gunmaDistance % path.length) + path.length) % path.length;
      while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (path.distances[mid] <= d0) lo = mid; else hi = mid; }
      const target = Math.min(ai.base, OSAKA_COURSE ? Infinity : PLAYER_TOP_SPEED, path.fujiSpeed[lo], ai.osSpeedCap ?? Infinity);   // 直線の上限は自車の最高速まで(大阪: ライバルごとの最高速。抜けない時は前の車に合わせる)
      ai.v += THREE.MathUtils.clamp(target - ai.v, -(OSAKA_COURSE ? 9 : 6) * dt, (OSAKA_COURSE ? 7 * PLAYER_ACCEL_MULTIPLIER : 3.5) * dt);   // 大阪のライバルは自車並みの加速
    }
    const endDistance = path.distances[path.points.length - 1];
    if (AKAGI_COURSE) {
      ai.gunmaDistance += ai.v * dt;
      if (ai.gunmaDistance >= endDistance - 1) {
        ai.group.visible = false;
        ai.active = false;
        return;
      }
    } else {
      ai.gunmaDistance = (ai.gunmaDistance + ai.v * dt) % path.length;
    }
    const at = sampleGunmaTrafficPath(path, ai.gunmaDistance);
    const ahead = sampleGunmaTrafficPath(path, Math.min(ai.gunmaDistance + 4, endDistance));
    const behind = sampleGunmaTrafficPath(path, Math.max(0, ai.gunmaDistance - 4));
    // Near the seam, draw each car on whichever copy of the endless road is
    // nearest the player, so traffic carries straight across it. The copies
    // only reach about 160 m past each end; farther out the shifted spot has
    // no road and the car would float in the air.
    const seam = gunmaCourse.seam.offset;
    const reach = gunmaCourse.seamReach ?? 150, nearSeam = ai.gunmaDistance < reach || ai.gunmaDistance > path.length - reach;
    let shift = 0, best = Infinity;
    for (const k of nearSeam ? [-1, 0, 1] : [0]) {
      const d2 = (at.x + seam.x * k - player.pos.x) ** 2 + (at.z + seam.z * k - player.pos.z) ** 2;
      if (d2 < best) { best = d2; shift = k; }
    }
    ai.pos.set(at.x + seam.x * shift, at.y, at.z + seam.z * shift);
    ai.heading = Math.atan2(ahead.x - at.x, ahead.z - at.z);
    if (OSAKA_COURSE && ai.osLat != null) {   // 大阪: 車線を変えながら走る(横の位置は js/osaka-mob.js が決める)。道の中心線から右へ osLat
      const hx = Math.cos(ai.heading), hz = -Math.sin(ai.heading);
      ai.pos.x += hx * ai.osLat; ai.pos.z += hz * ai.osLat;
      const prevLat = ai.osLatPrev ?? ai.osLat; ai.osLatPrev = ai.osLat;
      ai.heading += Math.atan2((ai.osLat - prevLat) / Math.max(dt, 1e-3), Math.max(ai.v, 5)) * 0.8;   // 車線を変える時は少し斜めを向く
    }
    ai.osBankRoll = 0;
    if (OSAKA_COURSE && gunmaCourse?.bank) {
      // 大阪: カーブの傾いた路面(オーバル)。道の中心の高さのままだと、高い外側の車線で車が路面にめり込んでいた。
      // 車の所の路面の高さに乗せ、左右 0.8m の路面の高さの差だけ車体を傾ける(上下の別の道を拾わないよう、中心から 1.5m 以内の高さだけ使う)
      const gy = gunmaCourse.groundHeightAt(ai.pos.x, ai.pos.z);
      if (Math.abs(gy - at.y) < 1.5) ai.pos.y = gy;
      const rx = Math.cos(ai.heading) * 0.8, rz = -Math.sin(ai.heading) * 0.8;
      const ya = gunmaCourse.groundHeightAt(ai.pos.x + rx, ai.pos.z + rz), yb = gunmaCourse.groundHeightAt(ai.pos.x - rx, ai.pos.z - rz);
      if (Math.abs(ya - ai.pos.y) < 1.5 && Math.abs(yb - ai.pos.y) < 1.5 && Math.abs(ya - yb) < 1) ai.osBankRoll = Math.atan2(ya - yb, 1.6);
    }
    ai.group.position.copy(ai.pos);
    ai.group.rotation.y = ai.heading;
    ai.tilt.rotation.x = -Math.atan2(ahead.y - behind.y, 8);
    if (FUJI_COURSE) {
      // 首都高と同じく、曲がり角が20度より大きいカーブはドリフトで回る:
      // 車体を曲がる向きへ先に振り(横滑り角)、直線で素早く戻す。ドリフト中はリアからタイヤスモーク
      const far = sampleGunmaTrafficPath(path, ai.gunmaDistance + 30);
      let turn = Math.atan2(far.x - ahead.x, far.z - ahead.z) - ai.heading;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const sharp = Math.abs(turn) > 0.35 && ai.v > 12;
      let slip = ai.slip || 0;
      const targetSlip = sharp ? Math.sign(turn) * Math.min(0.5, 0.18 + Math.abs(turn) * 0.42) : 0;
      slip += (targetSlip - slip) * Math.min(1, dt * (sharp ? 3.2 : 4.5));
      ai.slip = slip;
      ai.group.rotation.y = ai.heading + slip;
      if (Math.abs(slip) > 0.15) document.body.dataset.fujiCpuDriftSeen = String(Number(document.body.dataset.fujiCpuDriftSeen || 0) + 1);
      ai.tilt.rotation.z = clamp(-slip * 0.18, -0.1, 0.1) + ai.osBankRoll;   // 大阪はオーバルの傾きも足す
      if (Math.abs(slip) > 0.15 && smokePool.length) {
        ai.smokeIn = (ai.smokeIn ?? 0) - dt;
        const dpx = ai.pos.x - player.pos.x, dpz = ai.pos.z - player.pos.z;
        if (ai.smokeIn <= 0 && dpx * dpx + dpz * dpz < 130 * 130) {
          ai.smokeIn = 0.09;
          const sm = smokePool[smokeIdx]; smokeIdx = (smokeIdx + 1) % SMOKE_MAX;
          const bodyH = ai.heading + slip, rearX = ai.pos.x - Math.sin(bodyH) * 1.5, rearZ = ai.pos.z - Math.cos(bodyH) * 1.5;
          sm.position.set(rearX + (Math.random() - 0.5) * 0.6, ai.pos.y + 0.25, rearZ + (Math.random() - 0.5) * 0.6);
          sm.scale.setScalar(0.6);
          const sd = sm.userData; sd.life = 0; sd.max = 0.6 + Math.random() * 0.3;
          sd.vx = (Math.random() - 0.5) * 1.2; sd.vy = 1.0 + Math.random(); sd.vz = (Math.random() - 0.5) * 1.2;
          sm.visible = true;
        }
      }
    }
    // 大阪: ライバル車のテールランプの残像(長さは首都高速の 1/3。近い車は短く)
    if (OSAKA_COURSE && ai.osLat != null && vehicleLightsShouldBeVisible()) {
      const d = Math.hypot(ai.pos.x - player.pos.x, ai.pos.z - player.pos.z);
      if (d < 320) { rivalTrail ||= createTailTrail(scene); rivalTrail.emit({ pos: ai.pos, heading: ai.group.rotation.y, tilt: ai.tilt, trail: ai }, 0.25 * (0.5 + 0.5 * clamp((d - 30) / 90, 0, 1))); }
    }
  }

  // ---- ライバル車の遠くの姿(赤城山・榛名山): vox の車は 1 台 2 万枚ほどあるので、150m より遠い時は、モブ車の形(1 千枚ほど)を
  //      vox の車と同じ大きさ・おおよその色にして代わりに描く。近づけば vox の車に戻る(利用者の指示) ----
  var farProxyGeo = null;   // var: 車を作る所(先に書いてある)から呼ばれても使えるように
  var farProxies = [];
  function addFarProxy(group) {
    let vox = null; group.traverse((o) => { if (!vox && o.isMesh && o.userData?.voxSize) vox = o; });
    if (!vox) return;
    if (!farProxyGeo) { const G = buildMobCarGeos(THREE, { detail: false }); farProxyGeo = G; for (const g of [G.body, G.dark, G.lamp]) g.computeBoundingBox(); }
    // vox の車の、親から見た箱
    vox.geometry.computeBoundingBox(); vox.updateMatrix();
    const bb = vox.geometry.boundingBox.clone().applyMatrix4(vox.matrix), size = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
    const mb = farProxyGeo.body.boundingBox.clone().union(farProxyGeo.dark.boundingBox), ms = mb.getSize(new THREE.Vector3()), mc = mb.getCenter(new THREE.Vector3());
    // 車体の色: vox の色のうち、明るさがまん中くらいのものの平均(窓・タイヤの黒、ライトの白を除く)
    const col = vox.geometry.getAttribute('color'), c = new THREE.Color(0, 0, 0); let n = 0;
    if (col) for (let k = 0; k < col.count; k += 7) { const r = col.getX(k), g = col.getY(k), b = col.getZ(k), l = (r + g + b) / 3; if (l > 0.12 && l < 0.85) { c.r += r; c.g += g; c.b += b; n++; } }
    if (n) c.multiplyScalar(1 / n); else c.set(0x888888);
    const lam = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });
    const proxy = new THREE.Group(); proxy.name = 'cpu-far-proxy';
    proxy.add(new THREE.Mesh(farProxyGeo.body, lam({ color: c })), new THREE.Mesh(farProxyGeo.dark, lam({ vertexColors: true })), new THREE.Mesh(farProxyGeo.lamp, lam({ vertexColors: true })));
    proxy.scale.set(size.x / ms.x, size.y / ms.y, size.z / ms.z);
    proxy.position.set(ctr.x - mc.x * proxy.scale.x, ctr.y - mc.y * proxy.scale.y, ctr.z - mc.z * proxy.scale.z);   // 前は vox の車と同じ +z
    proxy.visible = false; vox.parent.add(proxy);
    farProxies.push({ group, vox, proxy });
  }
  function updateFarProxies() {
    for (const f of farProxies) { f.group.getWorldPosition(_fpV); const far = _fpV.distanceTo(camera.position) > (summer ? 80 : 150); f.vox.visible = !far; f.proxy.visible = far; }
  }
  var _fpV = new THREE.Vector3();
  function updateAI(dt, sigStates) {
    let cpuOvertakingNow = 0;
    let tokyoCpuDriftingNow = 0;
    let tokyoCpuMinSpeedNow = Infinity;
    let indyCpuDriftingNow = 0;
    let indyCpuBankAlignedNow = 0;
    let indyCpuBankSurfaceMissesNow = 0;
    let indyCpuMinSpeedNow = Infinity;
    let indyCpuMaxSlipNow = 0;
    // 出現タイマーと、離れすぎた車の引き上げ。
    if (CAR2_MODE) updateCar2CpuTraffic(dt);
    if (osakaMob) osakaMob.update(dt, player, aiCars);
    for (const ai of aiCars) {
      // 出番待ちの車は動かさない（描画もしない）。
      if (ai.appearManaged && !ai.active) continue;
      if (ai.gunmaTraffic) {
        updateGunmaTrafficCar(ai, dt);
        continue;
      }
      if (ai.car2Loop) {
        // ワープ検出。前フレームの速度から進めるはずの距離を大きく超えたら記録。
        if (ai.stepPrevX !== undefined) {
          const step = Math.hypot(ai.pos.x - ai.stepPrevX, ai.pos.z - ai.stepPrevZ);
          const limit = (ai.v + 10) * (ai.stepPrevDt || dt) * 2 + 1;
          if (step > limit && step > cpuWorstJumpMeters) {
            cpuWorstJumpMeters = step;
            // どの状況で跳んだかを残す（原因調査用）。
            document.body.dataset.cpuMaxJumpInfo = [
              'idx=' + ai.idx, 'len=' + ai.wps.length,
              'lane=' + (ai.laneShift ?? 0).toFixed(1),
              'v=' + (ai.v * 3.6).toFixed(0),
              'from=' + ai.stepPrevX.toFixed(1) + ',' + ai.stepPrevZ.toFixed(1),
              'to=' + ai.pos.x.toFixed(1) + ',' + ai.pos.z.toFixed(1),
            ].join(' ');
          }
        }
        ai.stepPrevX = ai.pos.x;
        ai.stepPrevZ = ai.pos.z;
        ai.stepPrevDt = dt;
      }
      if (ai.car2Loop) {
        const targetWp = ai.wps[ai.idx];
        const previousWp = ai.wps[Math.max(0, ai.idx - 1)];
        const segX = targetWp.x - previousWp.x;
        const segZ = targetWp.z - previousWp.z;
        const passed = (ai.pos.x - targetWp.x) * segX + (ai.pos.z - targetWp.z) * segZ > 0;
        // 海岸線・ルート66の交通は3m間隔の点を追う。11mで次へ進めると目標が
        // 毎フレーム1点ずつ先へ逃げ、経路への引き戻しで設定速度に関係なく
        // 1フレーム3m(約200km/h)で引っぱられていた。通過か1.5m以内で進める。
        const reachRadius = ai.sequenceTraffic ? 1.5 : 11;
        const reached = Math.hypot(targetWp.x - ai.pos.x, targetWp.z - ai.pos.z) < reachRadius;
        if ((passed || reached) && ai.idx >= ai.wps.length - 1 && ai.closedLoop) {
          // 周回コース(インディ)はルートが輪。位置も向きもそのままに
          // 目標だけ先頭へ戻す。座標を書き換えると周回のたびに車が跳ぶ。
          ai.idx = 0;
        } else if (passed && ai.idx >= ai.wps.length - 1
          && !ai.overtakeTraffic && car2VisualLoopSpanZ > 0) {
          // 縦ループの地図では、ルート端を過ぎた車は「先頭の座標へ移す」のでは
          // なく「1周ぶんだけZを動かす」。地図のコピーも同じ間隔で置いてあるので、
          // こうすると画面上の位置が連続したまま巻き戻る（跳ねない）。
          // Xは動かさない。ループ地点の前後は直線なのでレーンずれも保てる。
          // 手前で切り上げる reached では巻き戻さない。ラインの端より外へ出ると
          // 走行ラインへの引き戻しが働いて、その分だけ跳ねてしまうため。
          const last = ai.wps[ai.wps.length - 1];
          const shift = ai.wps[0].z > last.z ? car2VisualLoopSpanZ : -car2VisualLoopSpanZ;
          const z = ai.pos.z + shift;
          ai.pos.set(ai.pos.x, groundHeightAt(ai.pos.x, 6, z), z);
          ai.idx = 0;
          ai.travelFromX = ai.pos.x;
          ai.travelFromZ = ai.pos.z;
          ai.stepPrevX = undefined;   // ルート端の巻き戻しはワープ検出に数えない
        } else if ((passed || reached) && ai.idx >= ai.wps.length - 1
          && !ai.overtakeTraffic && car2VisualLoopSpanZ > 0) {
          // 端に近づいただけ（reached）ではまだ巻き戻さず、通り過ぎるのを待つ。
        } else if ((passed || reached) && ai.idx >= ai.wps.length - 1) {
          // 追越し用交通はループ先頭へ一斉に出現させず、その時点の
          // プレイヤー前方へ各車固有の車間で再配置する。
          const respawnIndex = ai.overtakeTraffic
            ? routeIndexAheadByDistance(
              ai.wps,
              nearestRouteIndexTo(ai.wps, player.pos.x, player.pos.z),
              ai.respawnAheadM ?? 180
            )
            : 0;
          const nextIndex = Math.min(ai.wps.length - 1, respawnIndex + 1);
          const start = ai.wps[respawnIndex], next = ai.wps[nextIndex];
          const startY = Number.isFinite(start.y)
            ? start.y
            : groundHeightAt(start.x, 6, start.z);
          ai.pos.set(start.x, startY, start.z);
          ai.heading = Math.atan2(next.x - start.x, next.z - start.z);
          ai.idx = nextIndex;
          ai.travelFromX = ai.pos.x;
          ai.travelFromZ = ai.pos.z;
          ai.stepPrevX = undefined;   // ルート端の巻き戻しはワープ検出に数えない
          if (ai.overtakeTraffic) {
            document.body.dataset.cpuRespawnedAhead = String(
              Number(document.body.dataset.cpuRespawnedAhead || 0) + 1
            );
          }
        } else if (passed || reached) {
          ai.idx++;
        }
      }
      // 前をふさいでいる車を1台だけ拾い（ユーザー車も含む）、抜けるならレーンをずらす。
      let blockedAhead = null;
      if (ai.rankLane || ai.indyLane) {
        const fx = Math.sin(ai.heading), fz = Math.cos(ai.heading);
        let outerBusy = false;
        let innerBusy = false;
        const consider = (x, z, v, otherShift) => {
          const rx = x - ai.pos.x, rz = z - ai.pos.z;
          const ahead = rx * fx + rz * fz;
          const lateral = Math.abs(rx * fz - rz * fx);
          const distance = Math.hypot(rx, rz);
          if (ahead >= 0 && ahead <= CAR2_CPU_OVERTAKE_LOOK_M
            && lateral <= CAR2_CPU_OVERTAKE_LATERAL_M
            && (!blockedAhead || ahead < blockedAhead.gap)) {
            blockedAhead = { gap: ahead, v };
          }
          if (!ai.indyLane) return;
          // インディは隣のラインが空いているかも見る（前後どちらの車も邪魔になる）。
          if (distance < INDY_CROWD_LOOK_M && ahead > -12) {
            const relative = otherShift - (ai.laneShift ?? 0);
            if (relative > 0.8) outerBusy = true;
            if (relative < -0.8) innerBusy = true;
          }
        };
        for (const other of aiCars) {
          if (other !== ai && (other.rankLane || other.indyLane) && other.active !== false) {
            consider(other.pos.x, other.pos.z, other.v, other.laneShift ?? 0);
          }
        }
        // ユーザー車はバンクの外寄りを走るので、外側の混雑として数える。
        consider(
          player.pos.x, player.pos.z,
          Math.hypot(player.vel.x, player.vel.z),
          ai.indyLane ? 99 : 0
        );
        // 自分より遅い相手にだけ仕掛ける。首都高は同じくらいの速さの相手でも
        // 前にいればラインを変える（同ランク同士が同じ線で連なるのを避ける）。
        const blocked = Boolean(blockedAhead)
          && blockedAhead.v < ai.v + (ai.rankLane ? 1.5 : -0.6);
        const playerNearby = Math.hypot(
          player.pos.x - ai.pos.x, player.pos.z - ai.pos.z
        ) < CAR2_PLAYER_LANE_CLEAR_M;
        // 行き先を毎フレーム決め直すと車が左右にフラつく。一度決めたら
        // しばらく保ってから次の判断に移る。
        ai.laneHoldIn = (ai.laneHoldIn ?? 0) - dt;
        if (ai.laneHoldIn <= 0) {
          const decided = ai.indyLane
            ? indyLaneShiftFor(blocked, outerBusy, innerBusy)
            : car2LaneShiftFor(ai, blocked, playerNearby);
          if (decided !== ai.laneTarget) {
            ai.laneTarget = decided;
            ai.laneHoldIn = CPU_LANE_HOLD_S;
            cpuOvertakeStartTotal++;
          }
        }
        const previousShift = ai.laneShift ?? 0;
        const targetShift = ai.laneTarget ?? 0;
        // 車線変更は実車と同じくらいの時間をかける。速いと横へワープしたように見える。
        ai.laneShift = previousShift
          + (targetShift - previousShift) * Math.min(1, dt * CPU_LANE_CHANGE_RATE);
        if (Math.abs(ai.laneShift) < 0.02) ai.laneShift = 0;
        if (Math.abs(ai.laneShift) > 0.5) cpuOvertakingNow++;
      }
      let wp = ai.wps[ai.idx];
      if (ai.laneShift) {
        // 追い越し中は目標点も横へずらし、隣の線をなぞらせる。
        const previous = ai.wps[Math.max(0, ai.idx - 1)];
        const ex = wp.x - previous.x, ez = wp.z - previous.z;
        const length = Math.hypot(ex, ez) || 1;
        wp = {
          x: wp.x + (ez / length) * ai.laneShift,
          z: wp.z - (ex / length) * ai.laneShift,
        };
      }
      const dx = wp.x - ai.pos.x, dz = wp.z - ai.pos.z;
      if (!ai.car2Loop && dx * dx + dz * dz < 6 * 6) ai.idx = (ai.idx + 1) % ai.wps.length;

      let diff = Math.atan2(dx, dz) - ai.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      let indyCurve = 0;
      if (ai.indyBanked) {
        const lookAhead = ai.wps[(ai.idx + 5) % ai.wps.length];
        indyCurve = Math.atan2(
          lookAhead.x - ai.pos.x,
          lookAhead.z - ai.pos.z
        ) - ai.heading;
        while (indyCurve > Math.PI) indyCurve -= Math.PI * 2;
        while (indyCurve < -Math.PI) indyCurve += Math.PI * 2;
        // バンクのコーナーへ入る瞬間に、そのコーナーをドリフトで回るか1回だけ決める。
        // 8割はドリフト・2割はグリップ走行。ドリフトの方がコーナーで遅い。
        const inCorner = Math.abs(indyCurve) > 0.08 || Math.abs(diff) > 0.08;
        if (inCorner && !ai.wasInCorner) ai.cornerDrift = Math.random() < INDY_DRIFT_CHANCE;
        ai.wasInCorner = inCorner;
      }
      const turn = ai.turnRate ?? (ai.criminal ? 2.2 : 1.7);   // 犯人はキビキビ曲がる
      ai.heading += clamp(diff, -turn * dt, turn * dt);

      // slow down for corners(犯人は減速控えめ)
      const cornerSlowdown = ai.cornerSlowdown ?? (ai.criminal ? 0.45 : 0.72);
      let target;
      if (ai.indyBanked) {
        const nearCurve = Math.max(Math.abs(diff), Math.abs(indyCurve));
        if (ai.cornerDrift === false) {
          // グリップ走行: 205km/hまで進入前に減速を終えてから曲がる。
          // 60m先まで見てブレーキし、コーナー中は上限を強制する。
          const farAhead = ai.wps[(ai.idx + 11) % ai.wps.length];
          let farCurve = Math.atan2(
            farAhead.x - ai.pos.x, farAhead.z - ai.pos.z
          ) - ai.heading;
          while (farCurve > Math.PI) farCurve -= Math.PI * 2;
          while (farCurve < -Math.PI) farCurve += Math.PI * 2;
          const cap = INDY_CORNER_GRIP_KMH / 3.6;
          const intensity = Math.min(1, Math.max(nearCurve, Math.abs(farCurve)) * 4);
          target = ai.base - Math.max(0, ai.base - cap) * intensity;
          ai.cornerCapNow = nearCurve > 0.08 ? cap : null;
          ai.driftScrubCap = null;
        } else {
          // ドリフト走行: ブレーキで事前減速しない。コーナーへ入ったら横滑り
          // そのものが速度を削り、150km/h近辺まで勝手に落ちる（ユーザー車と同じ）。
          const cap = INDY_CORNER_DRIFT_KMH / 3.6;
          target = nearCurve > 0.08 ? Math.min(ai.base, cap) : ai.base;
          ai.cornerCapNow = null;
          ai.driftScrubCap = cap;
        }
      } else if (ai.driftOnSharpCurve) {
        // 首都高もコーナリング性能はユーザー車と同じ絶対値。ドリフトで入る
        // カーブはブレーキではなく横滑りが速度を削る（下のスクラブ処理）。
        const capKmh = car2CornerCapKmh(ai);
        target = capKmh === null ? ai.base : Math.min(ai.base, capKmh / 3.6);
        ai.cornerCapNow = null;
        ai.driftScrubCap = capKmh === null ? null : capKmh / 3.6;
      } else {
        target = ai.base * (1 - cornerSlowdown * Math.min(1, Math.abs(diff) * 1.4));
      }
      // CPU同士は前車に合わせて減速しない。詰まったら横のレーンへ出て抜き、
      // それでも詰まる場面はすり抜けさせる。速度を落として車間を保つと、
      // 抜けない車が次々に後ろへ連なって数珠つなぎになるため（ユーザー指定）。
      if (ai.indyBanked) {
        // 同じ右回りライン上でCPUが自車へ後方から追突しないよう、
        // 前方の自車を検出した時だけ速度を合わせて最低12mの車間を守る。
        // 横へ並んだ自車には反応しないため、ユーザー側の追い越しは妨げない。
        const forwardX = Math.sin(ai.heading);
        const forwardZ = Math.cos(ai.heading);
        const toPlayerX = player.pos.x - ai.pos.x;
        const toPlayerZ = player.pos.z - ai.pos.z;
        const playerAhead = toPlayerX * forwardX + toPlayerZ * forwardZ;
        const playerLateral = Math.abs(
          toPlayerX * forwardZ - toPlayerZ * forwardX
        );
        let headingDifference = player.heading - ai.heading;
        while (headingDifference > Math.PI) headingDifference -= Math.PI * 2;
        while (headingDifference < -Math.PI) headingDifference += Math.PI * 2;
        if (
          playerAhead > 0
          && playerAhead < 34
          && playerLateral < 3.4
          && Math.abs(headingDifference) < 0.7
        ) {
          const playerForwardSpeed = Math.max(
            0,
            player.vel.x * forwardX + player.vel.z * forwardZ
          );
          const followingSpeed = playerForwardSpeed
            + Math.max(0, playerAhead - 12) * 0.55;
          target = Math.min(target, followingSpeed);
          // 高速接近時は通常の緩いCPU減速を待たず、追突前に速度を落とす。
          ai.v = Math.min(ai.v, followingSpeed);
          document.body.dataset.indyCpuRearEndBraking = String(
            Number(document.body.dataset.indyCpuRearEndBraking || 0) + 1
          );
          document.body.dataset.indyCpuFollowingGapMeters =
            playerAhead.toFixed(2);
        }
      }
      if (ai.criminal) {
        // 逃走車は信号無視。加速はユーザー車の約1.5倍(≈18 m/s^2)に制限。
        const dv = target - ai.v;
        ai.v += clamp(dv, -40 * dt, 18 * dt);
      } else {
        // obey the signals: brake to a halt at the stop line on red/yellow
        const stop = aiStopDistance(ai, sigStates);
        let rate = 1.6;
        if (stop < 22) {
          target = Math.min(target, Math.max(0, (stop - 1.5) * 0.7));
          rate = 3.5;
        }
        // グリップ走行の車だけブレーキで進入前に減速を終える。
        // ドリフト車はブレーキを使わず、横滑りの削り（下のスクラブ処理）に任せる。
        if (ai.indyBanked && ai.cornerDrift === false && target < ai.v) rate = 4;
        let deltaV = (target - ai.v) * Math.min(1, dt * rate);
        if ((ai.indyBanked || ai.driftOnSharpCurve) && deltaV > 0) {
          // 加速性能はユーザー車と同じ。速度差に比例した従来式のままだと
          // ドリフト明けに37m/s^2まで出てユーザー車(最大21m/s^2)を超えていた。
          // 首都高も同じ。とくにSは最高速162km/hとコーナー上限(100〜150km/h)の
          // 差が大きく、立ち上がりで130km/h時に13m/s^2＝ユーザー車の3倍まで出て
          // いた。ドリフトで減速したユーザー車が追いつけない原因はここ。
          deltaV = Math.min(deltaV, playerLikeMaxAccel(ai.v) * dt);
        }
        ai.v += deltaV;
        if (dt > 0) {
          if (ai.indyBanked) {
            indyCpuMaxAccelNow = Math.max(indyCpuMaxAccelNow, deltaV / dt);
          } else if (ai.driftOnSharpCurve) {
            tokyoCpuMaxAccelNow = Math.max(tokyoCpuMaxAccelNow, deltaV / dt);
          }
        }
        if (ai.cornerCapNow) {
          // グリップ走行のコーナー上限(205km/h)は絶対値で強制する。
          ai.v = Math.min(ai.v, ai.cornerCapNow);
        }
      }
      // car2 のCPU車はドリフトで曲がる: 車体(heading)が先に向きを変え、
      // 進行方向(dir)はグリップ分だけ遅れて追従する。コーナーではグリップを
      // 落として横滑り角がつき、直線で素早く収束する。
      let moveDir = ai.heading;
      if (ai.car2Loop) {
        if (ai.sequenceTraffic) {
          // 海岸線の一般車はドリフトさせず、左右それぞれの車線中心を走る。
          ai.dir = ai.heading;
          ai.slip = 0;
        } else {
          if (ai.dir === undefined) ai.dir = ai.heading;
          let slip = ai.heading - ai.dir;
          while (slip > Math.PI) slip -= Math.PI * 2;
          while (slip < -Math.PI) slip += Math.PI * 2;
          const curveAmount = ai.indyBanked
            ? Math.max(Math.abs(diff), Math.abs(indyCurve))
            : Math.abs(diff);
          // 首都高速CPUは、走行ラインの曲がり角が20度より大きいカーブをドリフトで回る。
          const sharpTurn = ai.driftOnSharpCurve ? car2SharpTurnAhead(ai) : 0;
          const indyDrifting = ai.indyBanked
            && curveAmount > 0.08 && ai.cornerDrift !== false;
          const grip = ai.indyBanked
            ? (indyDrifting ? 0.85 : 4.5)
            : sharpTurn
              ? 1.1
              : (Math.abs(diff) > 0.12 ? 2.0 : 5.5);
          slip = clamp(slip * Math.exp(-grip * dt), -0.55, 0.55);
          // トラックはドリフトしない。スモークの出る横滑り角(0.15)まで行かせない。
          if (ai.noDrift) slip = clamp(slip, -0.08, 0.08);
          if (ai.indyBanked && !indyDrifting) {
            // グリップ走行の車はスモークの出る横滑り角(0.15)まで行かせない。
            // コーナー中の追い越しで姿勢角が瞬間的に増えると、205km/hのまま
            // 「ドリフトしている」ように見えてしまうため。
            slip = clamp(slip, -0.12, 0.12);
          }
          if (indyDrifting) {
            // バンクカーブでは車体を先に内側へ向け、進行方向を遅らせて
            // 明確な横滑り角を維持する。直線へ入ると通常グリップへ戻る。
            const driftSign = Math.sign(indyCurve || diff || 1);
            const targetSlip = driftSign * Math.min(0.48, 0.12 + curveAmount * 0.75);
            slip += (targetSlip - slip) * Math.min(1, dt * 2.8);
          } else if (sharpTurn) {
            // 曲がる向きへ車体を先に振り、進行方向を遅らせて横滑り角を作る。
            const targetSlip = Math.sign(sharpTurn)
              * Math.min(0.5, 0.18 + Math.abs(sharpTurn) * 0.42);
            slip += (targetSlip - slip) * Math.min(1, dt * 3.2);
          }
          // ドリフトはブレーキではなく横滑りそのものが速度を削る（ユーザー車と同じ）。
          // 削り量は横滑り角に比例し、コーナー上限速度まで勝手に落ちて下回らない。
          if (ai.driftScrubCap != null && Math.abs(slip) > 0.12
            && ai.v > ai.driftScrubCap) {
            ai.v = Math.max(
              ai.driftScrubCap,
              ai.v - Math.abs(slip) * CPU_DRIFT_SCRUB_DECEL * dt
            );
          }
          ai.dir = ai.heading - slip;
          ai.slip = slip;
          moveDir = ai.dir;
          if (ai.indyBanked && Math.abs(slip) > 0.08) indyCpuDriftingNow++;
          if (ai.driftOnSharpCurve && Math.abs(slip) > 0.15) tokyoCpuDriftingNow++;
        }
      }
      ai.pos.x += Math.sin(moveDir) * ai.v * dt;
      ai.pos.z += Math.cos(moveDir) * ai.v * dt;
      if (ai.driftOnSharpCurve) {
        // 「同じ場所で震えて止まる」検出用に、実際に動いた距離を積算する。
        if (ai.travelFromX !== undefined) {
          ai.travelMeters = (ai.travelMeters || 0)
            + Math.hypot(ai.pos.x - ai.travelFromX, ai.pos.z - ai.travelFromZ);
        }
        ai.travelFromX = ai.pos.x;
        ai.travelFromZ = ai.pos.z;
        tokyoCpuMinSpeedNow = Math.min(tokyoCpuMinSpeedNow, ai.v);
        // すれ違い回数。近づいて離れるまでを1回と数える。
        const near = Math.hypot(ai.pos.x - player.pos.x, ai.pos.z - player.pos.z)
          < CAR2_CPU_ENCOUNTER_M;
        if (near && !ai.playerNear) car2CpuEncounterTotal++;
        ai.playerNear = near;
      }
      if (ai.sequenceTraffic && Number.isFinite(ai.fixedRouteX)) {
        // 海岸線は全区間が直線。固定経路へ戻したうえで、左右それぞれの
        // 車線X範囲から一切出ないよう座標で強制制限する。
        ai.pos.x = clamp(ai.fixedRouteX, ai.laneMinX, ai.laneMaxX);
        const prefix = ai.sequenceTraffic === 'oncoming'
          ? 'seaCpuOncomingActual'
          : 'seaCpuSameDirectionActual';
        const minKey = `${prefix}MinX`;
        const maxKey = `${prefix}MaxX`;
        const previousMin = Number(document.body.dataset[minKey]);
        const previousMax = Number(document.body.dataset[maxKey]);
        document.body.dataset[minKey] = String(
          Number.isFinite(previousMin) ? Math.min(previousMin, ai.pos.x) : ai.pos.x
        );
        document.body.dataset[maxKey] = String(
          Number.isFinite(previousMax) ? Math.max(previousMax, ai.pos.x) : ai.pos.x
        );
      }
      if (ai.car2Loop) {
        // 道路外へ出ないよう、毎フレーム走行ラインから横±2.5mに位置を制限。
        // ドリフトで膨らんでも壁の外へは絶対に出ない。
        // 周回コースは継ぎ目(終端→先頭)もセグメントとして見る。見ないと
        // idxが0へ戻った瞬間に「最寄り＝先頭の点」となり、継ぎ目の隙間の分
        // だけ車が前へスナップして毎周ワープになる。
        const segCount = ai.wps.length;
        let bestD2 = Infinity, bestX = 0, bestY = ai.pos.y, bestZ = 0, tanA = ai.heading;
        for (let off = -3; off <= 0; off++) {
          let s = ai.idx + off;
          if (ai.closedLoop) s = ((s % segCount) + segCount) % segCount;
          else if (s < 0 || s > segCount - 2) continue;
          const a = ai.wps[s];
          const b = ai.wps[ai.closedLoop ? (s + 1) % segCount : s + 1];
          const ex = b.x - a.x, ez = b.z - a.z;
          const len2 = ex * ex + ez * ez || 1;
          const t = clamp(((ai.pos.x - a.x) * ex + (ai.pos.z - a.z) * ez) / len2, 0, 1);
          const px = a.x + ex * t, pz = a.z + ez * t;
          const d2 = (ai.pos.x - px) ** 2 + (ai.pos.z - pz) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestX = px;
            bestY = Number.isFinite(a.y) && Number.isFinite(b.y)
              ? a.y + (b.y - a.y) * t
              : ai.pos.y;
            bestZ = pz;
            tanA = Math.atan2(ex, ez);
          }
        }
        if (ai.indyBanked) ai.routeSupportY = bestY;
        // 追い越し中は拘束の基準ライン自体を横へずらす。
        if (ai.laneShift) {
          bestX += Math.cos(tanA) * ai.laneShift;
          bestZ += -Math.sin(tanA) * ai.laneShift;
          bestD2 = (ai.pos.x - bestX) ** 2 + (ai.pos.z - bestZ) ** 2;
        }
        // 追い越し中は中心線側へ寄っているので、膨らみ代を絞って外へ出さない。
        const MAX_OFF = ai.laneShift && ai.overtakeMaxRouteOffset !== undefined
          ? ai.overtakeMaxRouteOffset
          : (ai.maxRouteOffset ?? 2.5);
        if (bestD2 > MAX_OFF * MAX_OFF) {
          const d = Math.sqrt(bestD2);
          ai.pos.x = bestX + (ai.pos.x - bestX) * (MAX_OFF / d);
          ai.pos.z = bestZ + (ai.pos.z - bestZ) * (MAX_OFF / d);
          ai.dir = tanA;                                // 端に達したら道なりへ戻す
          // インディCPUはファンタジー路面ロック。経路補正で速度を落とさない。
          if (!ai.indyBanked) {
            const pullbackCap = ai.base * 0.85;
            if (ai.v > pullbackCap) {
              const before = ai.v;
              ai.v = Math.max(pullbackCap, ai.v - CPU_LINE_PULLBACK_DECEL * dt);
              if (ai.driftOnSharpCurve) {
                tokyoCpuLinePullbacks++;
                tokyoCpuMaxPullbackDropKmh = Math.max(
                  tokyoCpuMaxPullbackDropKmh, (before - ai.v) * 3.6
                );
              }
            }
          }
        }
        ai.roadCheckIn -= dt;
        if (!ai.skipRoadRecovery && ai.roadCheckIn <= 0) {
          ai.roadCheckIn = 0.25;
          if (!isCar2RoadAt(ai.pos.x, ai.pos.z)) {
            let nearest = 0;
            let nearestD2 = Infinity;
            for (let i = 0; i < ai.wps.length; i++) {
              const rx = ai.wps[i].x - ai.pos.x;
              const rz = ai.wps[i].z - ai.pos.z;
              const d2 = rx * rx + rz * rz;
              if (d2 < nearestD2) { nearestD2 = d2; nearest = i; }
            }
            const at = ai.wps[nearest];
            const nextIndex = Math.min(ai.wps.length - 1, nearest + 1);
            const next = ai.wps[nextIndex];
            const recoveryY = Number.isFinite(at.y)
              ? at.y
              : groundHeightAt(at.x, 6, at.z);
            ai.pos.set(at.x, recoveryY, at.z);
            ai.heading = Math.atan2(next.x - at.x, next.z - at.z);
            ai.idx = nextIndex;
            ai.v = Math.min(ai.v, ai.base * 0.55);
            const recovered = Number(document.body.dataset.car2CpuRecoveries || 0) + 1;
            document.body.dataset.car2CpuRecoveries = String(recovered);
            if (ai.sequenceTraffic) {
              const recoveryKey = ai.sequenceTraffic === 'oncoming'
                ? 'seaCpuRecoveriesOncoming'
                : 'seaCpuRecoveriesSame';
              document.body.dataset[recoveryKey] = String(
                Number(document.body.dataset[recoveryKey] || 0) + 1
              );
            }
          }
        }
      }
      let aiBankPitch = 0;
      let aiBankRoll = 0;
      let aiBankAligned = false;
      if (mapRoot) {
        const bankSurface = ai.indyBanked
          ? getRoadSurfaceAt(ai.pos.x, ai.pos.z, ai.pos.y)
          : null;
        if (ai.indyBanked && bankSurface?.face && ai.tilt) {
          aiRoadNormal.copy(bankSurface.face.normal)
            .transformDirection(bankSurface.object.matrixWorld)
            .normalize();
          if (aiRoadNormal.y < 0) aiRoadNormal.negate();
          const forwardX = Math.sin(ai.heading);
          const forwardZ = Math.cos(ai.heading);
          const rightX = forwardZ;
          const rightZ = -forwardX;
          const centerY = bankSurface.point.y;
          const sampleWheelY = (forward, right) => {
            const dx = forwardX * forward + rightX * right;
            const dz = forwardZ * forward + rightZ * right;
            const expectedY = centerY
              - (aiRoadNormal.x * dx + aiRoadNormal.z * dz)
                / Math.max(0.02, aiRoadNormal.y);
            const surface = getRoadSurfaceAt(
              ai.pos.x + dx,
              ai.pos.z + dz,
              expectedY
            );
            if (!surface) return expectedY;
            return Math.abs(surface.point.y - expectedY) < playerVehicleHeight * 10
              ? surface.point.y
              : expectedY;
          };
          const frontLeftY = sampleWheelY(PLAYER_AXLE_HALF, -PLAYER_TRACK_HALF);
          const frontRightY = sampleWheelY(PLAYER_AXLE_HALF, PLAYER_TRACK_HALF);
          const rearLeftY = sampleWheelY(-PLAYER_AXLE_HALF, -PLAYER_TRACK_HALF);
          const rearRightY = sampleWheelY(-PLAYER_AXLE_HALF, PLAYER_TRACK_HALF);
          const frontY = (frontLeftY + frontRightY) * 0.5;
          const rearY = (rearLeftY + rearRightY) * 0.5;
          const leftY = (frontLeftY + rearLeftY) * 0.5;
          const rightY = (frontRightY + rearRightY) * 0.5;
          aiBankPitch = -Math.atan2(
            frontY - rearY,
            PLAYER_AXLE_HALF * 2
          );
          aiBankRoll = Math.atan2(
            rightY - leftY,
            PLAYER_TRACK_HALF * 2
          );
          const forwardSlope = (frontY - rearY) / (PLAYER_AXLE_HALF * 2);
          const rightSlope = (rightY - leftY) / (PLAYER_TRACK_HALF * 2);
          ai.pos.y = Math.max(
            centerY,
            frontLeftY - forwardSlope * PLAYER_AXLE_HALF
              + rightSlope * PLAYER_TRACK_HALF,
            frontRightY - forwardSlope * PLAYER_AXLE_HALF
              - rightSlope * PLAYER_TRACK_HALF,
            rearLeftY + forwardSlope * PLAYER_AXLE_HALF
              + rightSlope * PLAYER_TRACK_HALF,
            rearRightY + forwardSlope * PLAYER_AXLE_HALF
              - rightSlope * PLAYER_TRACK_HALF
          );
          aiBankAligned = true;
          indyCpuBankAlignedNow++;
          const bankTiltDeg = THREE.MathUtils.radToDeg(
            Math.max(Math.abs(aiBankPitch), Math.abs(aiBankRoll))
          );
          document.body.dataset.indyCpuBankPitchDeg =
            THREE.MathUtils.radToDeg(aiBankPitch).toFixed(2);
          document.body.dataset.indyCpuBankRollDeg =
            THREE.MathUtils.radToDeg(aiBankRoll).toFixed(2);
          document.body.dataset.indyCpuMaxBankTiltDeg = Math.max(
            Number(document.body.dataset.indyCpuMaxBankTiltDeg || 0),
            bankTiltDeg
          ).toFixed(2);
        } else if (ai.indyBanked) {
          // 三角形の極小隙間では経路自身の高さを使う。位置・速度を戻さない。
          ai.pos.y = Number.isFinite(ai.routeSupportY)
            ? ai.routeSupportY
            : ai.pos.y;
          indyCpuBankSurfaceMissesNow++;
        } else {
          const gy = groundHeightAt(ai.pos.x, ai.pos.y, ai.pos.z);
          ai.pos.y += (gy - ai.pos.y) * Math.min(1, dt * 9);
        }
      } else {
        const gy = courseHeightAt(ai.pos.x, ai.pos.z);   // 街の坂に乗る
        ai.pos.y += (gy - ai.pos.y) * Math.min(1, dt * 9);
      }

      ai.group.position.copy(ai.pos);
      ai.group.position.z = updateLoopDrawZ(ai);
      ai.group.rotation.y = ai.heading;
      // 夜間のテールランプ残像(遠くからも視認できるよう320m以内で出す)。
      // 近く・並走時は長い残像が不自然なため、距離に応じて残る時間を縮める:
      // 30m以内=半分(0.375秒) 〜 120m以上=フル(0.75秒) を線形補間。
      if (nightMode) {
        const tpx = ai.pos.x - player.pos.x, tpz = ai.drawRelZ ?? (ai.pos.z - player.pos.z);
        const distSq = tpx * tpx + tpz * tpz;
        if (distSq < 320 * 320) {
          const dist = Math.sqrt(distSq);
          const lifeScale = 0.5 + 0.5 * clamp((dist - 30) / 90, 0, 1);
          emitTailTrail(ai, ai.kabu, 0.75 * lifeScale);
        }
      }
      // 外側へロール(car2 はドリフトの横滑り分も傾きに足す)
      const aiSlip = ai.car2Loop ? (ai.slip || 0) : 0;
      if (ai.indyBanked) {
        indyCpuMinSpeedNow = Math.min(indyCpuMinSpeedNow, ai.v * 3.6);
        indyCpuMaxSlipNow = Math.max(indyCpuMaxSlipNow, Math.abs(aiSlip));
      }
      const driftRoll = clamp(diff * ai.v * 0.006 + aiSlip * 0.18, -0.1, 0.1);
      if (ai.indyBanked && aiBankAligned) {
        // バンクの4輪傾斜を保持したまま、ドリフトの荷重移動だけを加える。
        ai.tilt.rotation.set(
          aiBankPitch,
          0,
          clamp(aiBankRoll + driftRoll, -1.45, 1.45)
        );
      } else if (OSAKA_COURSE && gunmaCourse?.bank) {
        // 大阪: カーブの傾いた路面に合わせて車体を傾ける(左右 0.8m の路面の高さの差)
        const rx = Math.cos(ai.heading) * 0.8, rz = -Math.sin(ai.heading) * 0.8;
        const yr = gunmaCourse.groundHeightAt(ai.pos.x + rx, ai.pos.z + rz), yl = gunmaCourse.groundHeightAt(ai.pos.x - rx, ai.pos.z - rz);
        const bankRoll = Math.abs(yr - yl) < 1 ? Math.atan2(yr - yl, 1.6) : 0;
        ai.tilt.rotation.z = driftRoll + bankRoll;
      } else {
        ai.tilt.rotation.z = driftRoll;
      }

      // インディアナポリスのCPUも、左右後輪の直下へ独立してタイヤ痕を貼る。
      // 上側タイヤの痕もバンク面へ追従させ、ユーザー車と演出を統一する。
      if (COURSE_KEY === 'indy' && Math.abs(aiSlip) > 0.15 && skidPool.length) {
        const rearX = ai.pos.x - Math.sin(ai.heading) * 1.5;
        const rearZ = ai.pos.z - Math.cos(ai.heading) * 1.5;
        const lastCpuSkid = ai.lastSkid ?? { x: 1e9, z: 1e9 };
        const skidDx = rearX - lastCpuSkid.x;
        const skidDz = rearZ - lastCpuSkid.z;
        if (skidDx * skidDx + skidDz * skidDz > 0.5 * 0.5) {
          ai.lastSkid = { x: rearX, z: rearZ };
          const forwardX = Math.sin(ai.heading);
          const forwardZ = Math.cos(ai.heading);
          const rightX = forwardZ;
          const rightZ = -forwardX;
          for (const side of [-0.75, 0.75]) {
            const mark = skidPool[skidIdx];
            skidIdx = (skidIdx + 1) % SKID_MAX;
            const markX = rearX + rightX * side;
            const markZ = rearZ + rightZ * side;
            const surface = getRoadSurfaceAt(markX, markZ, ai.pos.y);
            let markY = ai.pos.y + 0.11;
            skidSurfaceNormal.set(0, 1, 0);
            if (surface) {
              markY = surface.point.y + 0.028;
              if (surface.face) {
                skidSurfaceNormal.copy(surface.face.normal)
                  .transformDirection(surface.object.matrixWorld)
                  .normalize();
                if (skidSurfaceNormal.y < 0) skidSurfaceNormal.negate();
              }
            }
            skidForward.set(forwardX, 0, forwardZ)
              .addScaledVector(
                skidSurfaceNormal,
                -skidForward.dot(skidSurfaceNormal)
              )
              .normalize();
            if (skidForward.lengthSq() < 0.01) {
              skidForward.set(forwardX, 0, forwardZ);
            }
            skidAcross.crossVectors(skidForward, skidSurfaceNormal).normalize();
            skidBasis.makeBasis(skidAcross, skidForward, skidSurfaceNormal);
            mark.quaternion.setFromRotationMatrix(skidBasis);
            mark.position.set(
              markX,
              markY + (skidIdx % 8) * 0.0012,
              markZ
            );
            mark.material.opacity = 0.5;
            mark.visible = true;
            const key = side < 0
              ? 'indyCpuSkidMarksRight'
              : 'indyCpuSkidMarksLeft';
            document.body.dataset[key] = String(
              Number(document.body.dataset[key] || 0) + 1
            );
          }
        }
      }

      // ドリフト中はリアからタイヤスモーク(近くの車だけ・プールを共用)。
      // インディアナポリスでもタイヤ痕と同時に発生させる。
      if (ai.car2Loop && Math.abs(aiSlip) > 0.15 && smokePool.length) {
        ai.smokeIn = (ai.smokeIn ?? 0) - dt;
        const dpx = ai.pos.x - player.pos.x, dpz = ai.pos.z - player.pos.z;
        if (ai.smokeIn <= 0 && dpx * dpx + dpz * dpz < 130 * 130) {
          ai.smokeIn = 0.09;
          const s = smokePool[smokeIdx];
          smokeIdx = (smokeIdx + 1) % SMOKE_MAX;
          const rearX = ai.pos.x - Math.sin(ai.heading) * 1.5;
          const rearZ = ai.pos.z - Math.cos(ai.heading) * 1.5;
          s.position.set(
            rearX + (Math.random() - 0.5) * 0.6,
            ai.pos.y + 0.25,
            rearZ + (Math.random() - 0.5) * 0.6
          );
          s.scale.setScalar(0.6);
          const d = s.userData;
          d.life = 0; d.max = 0.6 + Math.random() * 0.3;
          d.vx = (Math.random() - 0.5) * 1.2; d.vy = 1.0 + Math.random(); d.vz = (Math.random() - 0.5) * 1.2;
          s.visible = true;
          if (COURSE_KEY === 'indy') {
            document.body.dataset.indyCpuSmokePuffs = String(
              Number(document.body.dataset.indyCpuSmokePuffs || 0) + 1
            );
          }
        }
      }
    }
    if (CAR2_MODE) {
      // 首都高速CPUの走行状態。震え・固まりは最小移動距離が伸びないことで分かる。
      const tokyoCpus = aiCars.filter((ai) => ai.driftOnSharpCurve && ai.active);
      // ユーザー車の走行距離（ループ地点の座標ジャンプは数えない）。
      if (car2PlayerTravelFromX !== undefined) {
        const step = Math.hypot(
          player.pos.x - car2PlayerTravelFromX, player.pos.z - car2PlayerTravelFromZ
        );
        if (step < 80) car2PlayerTravelMeters += step;
      }
      car2PlayerTravelFromX = player.pos.x;
      car2PlayerTravelFromZ = player.pos.z;
      document.body.dataset.tokyoCpuEncounters = String(car2CpuEncounterTotal);
      document.body.dataset.tokyoCpuAppearances = String(car2CpuAppearTotal);
      document.body.dataset.tokyoCpuActiveNow = String(tokyoCpus.length);
      document.body.dataset.tokyoCpuActiveRanks = tokyoCpus.map((ai) => ai.rank).join(',');
      // 各車が今どのレーンにいるか（中心線からの横位置）。
      document.body.dataset.tokyoCpuLaneShifts =
        tokyoCpus.map((ai) => (ai.laneShift ?? 0).toFixed(1)).join(',');
      document.body.dataset.tokyoCpuActiveKmh =
        tokyoCpus.map((ai) => (ai.v * 3.6).toFixed(0)).join(',');
      // ユーザー車から見た前後距離（＋が前方）。
      if (car2CpuRoute) {
        const anchor = nearestRouteIndexTo(car2CpuRoute, player.pos.x, player.pos.z);
        document.body.dataset.tokyoCpuAlongM =
          tokyoCpus.map((ai) => car2AlongFromPlayer(ai.idx, anchor).toFixed(0)).join(',');
      }
      document.body.dataset.tokyoCpuNextAppearIn = car2CpuAppearIn.toFixed(1);
      document.body.dataset.tokyoPlayerAvgSpeedKmh = car2PlayerAvgSpeedKmh.toFixed(0);
      document.body.dataset.tokyoCpuAppearScale = car2AppearSpeedScale().toFixed(2);
      document.body.dataset.cpuMaxJumpMeters = cpuWorstJumpMeters.toFixed(1);
      // 検証用: 各車の現在速度（カーブで上限へ落ち、直線で最高速へ戻るのが正しい）。
      document.body.dataset.tokyoCpuCurrentSpeedsKmh = tokyoCpus
        .map((ai) => (ai.v * 3.6).toFixed(0)).join(',');
      document.body.dataset.tokyoCpuOvertakesStarted = String(cpuOvertakeStartTotal);
      document.body.dataset.tokyoCpuOvertakingNow = String(cpuOvertakingNow);
      // 数珠つなぎ・重なりの検出。車体が重なると4mを大きく下回る。
      let minPairGap = Infinity;
      for (let i = 0; i < tokyoCpus.length; i++) {
        for (let j = i + 1; j < tokyoCpus.length; j++) {
          const gap = Math.hypot(
            tokyoCpus[i].pos.x - tokyoCpus[j].pos.x,
            tokyoCpus[i].pos.z - tokyoCpus[j].pos.z
          );
          if (gap < minPairGap) minPairGap = gap;
        }
      }
      if (Number.isFinite(minPairGap)) {
        const previous = Number(document.body.dataset.tokyoCpuMinPairGapMeters);
        document.body.dataset.tokyoCpuMinPairGapMeters =
          (Number.isFinite(previous) ? Math.min(previous, minPairGap) : minPairGap).toFixed(1);
      }
      document.body.dataset.tokyoPlayerTravelMeters = car2PlayerTravelMeters.toFixed(0);
      if (car2PlayerTravelMeters > 1 && car2RouteLengthMeters > 1) {
        // 「ユーザー車が一周する間に何台とすれ違うか」。調整の目安にする。
        document.body.dataset.tokyoCpuEncountersPerLap = (
          car2CpuEncounterTotal / (car2PlayerTravelMeters / car2RouteLengthMeters)
        ).toFixed(1);
      }
      document.body.dataset.tokyoCpuDriftingNow = String(tokyoCpuDriftingNow);
      document.body.dataset.tokyoCpuMaxDriftingSimultaneously = String(Math.max(
        Number(document.body.dataset.tokyoCpuMaxDriftingSimultaneously || 0),
        tokyoCpuDriftingNow
      ));
      if (Number.isFinite(tokyoCpuMinSpeedNow)) {
        document.body.dataset.tokyoCpuMinSpeedKmh = (tokyoCpuMinSpeedNow * 3.6).toFixed(1);
      }
      // 観測された最大加速度。ユーザー車の加速カーブを超えたら違反。
      document.body.dataset.tokyoCpuMaxAccel = tokyoCpuMaxAccelNow.toFixed(1);
      document.body.dataset.playerMaxAccelLimit = playerLikeMaxAccel(0).toFixed(1);
      // 走行ラインへの引き戻しで落ちた速度。1フレームで大きく落ちると急失速に見える。
      document.body.dataset.tokyoCpuLinePullbacks = String(tokyoCpuLinePullbacks);
      document.body.dataset.tokyoCpuMaxPullbackDropKmh =
        tokyoCpuMaxPullbackDropKmh.toFixed(1);
      if (tokyoCpus.length) {
        document.body.dataset.tokyoCpuTravelMeters = tokyoCpus
          .map((ai) => (ai.travelMeters || 0).toFixed(0)).join(',');
      }
    }
    if (COURSE_KEY === 'indy') {
      document.body.dataset.indyCpuOvertakesStarted = String(cpuOvertakeStartTotal);
      document.body.dataset.indyCpuOvertakingNow = String(cpuOvertakingNow);
      // 検証用: 各車の現在速度（コーナーで落ちて直線で戻るのが正しい）とワープ最大値。
      document.body.dataset.indyCpuCurrentSpeedsKmh = aiCars
        .filter((ai) => ai.indyBanked)
        .map((ai) => (ai.v * 3.6).toFixed(0)).join(',');
      document.body.dataset.cpuMaxJumpMeters = cpuWorstJumpMeters.toFixed(1);
      // 「ドリフト中に観測された最高速度」。152を大きく超えたら上限が破れている。
      // しきい値0.15はスモークが出る=見た目にドリフトと分かる横滑り角。
      // グリップ走行の車もコーナーでは6度前後の姿勢角(slip≈0.1)が付くので、
      // それを「ドリフト」と数えないための値。
      const indyDriftSpeeds = aiCars
        .filter((ai) => ai.indyBanked && Math.abs(ai.slip ?? 0) > 0.15)
        .map((ai) => ai.v * 3.6);
      if (indyDriftSpeeds.length) {
        document.body.dataset.indyCpuMaxDriftSpeedKmh = Math.max(
          Number(document.body.dataset.indyCpuMaxDriftSpeedKmh || 0),
          ...indyDriftSpeeds
        ).toFixed(0);
      }
      // 観測された最大加速度。ユーザー車の上限(21m/s^2)を超えたら違反。
      document.body.dataset.indyCpuMaxAccel = indyCpuMaxAccelNow.toFixed(1);
      document.body.dataset.playerMaxAccelLimit =
        playerLikeMaxAccel(0).toFixed(1);
      document.body.dataset.indyCpuDriftingNow = String(indyCpuDriftingNow);
      document.body.dataset.indyCpuBankAlignedNow = String(indyCpuBankAlignedNow);
      document.body.dataset.indyCpuBankSurfaceMissesNow =
        String(indyCpuBankSurfaceMissesNow);
      document.body.dataset.indyCpuBankFallbackFrames = String(
        Number(document.body.dataset.indyCpuBankFallbackFrames || 0)
          + indyCpuBankSurfaceMissesNow
      );
      const minSpeedKmh = Number.isFinite(indyCpuMinSpeedNow) ? indyCpuMinSpeedNow : 0;
      const previousMinimumSpeedKmh =
        Number(document.body.dataset.indyCpuMinimumObservedSpeedKmh);
      const minimumObservedSpeedKmh = Number.isFinite(previousMinimumSpeedKmh)
        ? Math.min(previousMinimumSpeedKmh, minSpeedKmh)
        : minSpeedKmh;
      const maxSlipDeg = THREE.MathUtils.radToDeg(indyCpuMaxSlipNow);
      document.body.dataset.indyCpuMinActualSpeedKmh = minSpeedKmh.toFixed(1);
      document.body.dataset.indyCpuMinimumObservedSpeedKmh =
        minimumObservedSpeedKmh.toFixed(1);
      document.body.dataset.indyCpuMaxSlipDeg = Math.max(
        Number(document.body.dataset.indyCpuMaxSlipDeg || 0),
        maxSlipDeg
      ).toFixed(2);
      document.body.dataset.indyCpuMaxDriftingSimultaneously = String(Math.max(
        Number(document.body.dataset.indyCpuMaxDriftingSimultaneously || 0),
        indyCpuDriftingNow
      ));
      document.body.dataset.indyCpuRecoveries =
        document.body.dataset.car2CpuRecoveries || '0';
    }
  }

  // 地図表示用のマーカー(塗り丸＋白縁。常に最前面に描く)。
  function makeMapMarker(color) {
    const group = new THREE.Group();
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(1, 28),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.95,
        depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false,
      })
    );
    const outline = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1.14, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.98,
        depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false,
      })
    );
    fill.rotation.x = outline.rotation.x = -Math.PI / 2;
    fill.renderOrder = outline.renderOrder = 999;
    group.add(fill, outline);
    group.visible = false;
    return group;
  }

  // ボンネットカメラ時は映画のレターボックス(上下の黒帯)を表示する。
  // 車体のピッチで画面最下部に路面が見えてしまう隙間もこの帯で隠れる。
  let bonnetBarsEl = null;
  function updateBonnetCover() {
    if (!bonnetBarsEl) {
      bonnetBarsEl = document.createElement('div');
      bonnetBarsEl.style.cssText = 'position:fixed;inset:0;z-index:3;pointer-events:none;display:none;';
      const barTop = document.createElement('div');
      barTop.style.cssText = 'position:absolute;top:0;left:0;right:0;height:9vh;background:#000;';
      const barBottom = document.createElement('div');
      barBottom.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:9vh;background:#000;';
      bonnetBarsEl.appendChild(barTop);
      bonnetBarsEl.appendChild(barBottom);
      document.body.appendChild(bonnetBarsEl);
    }
    bonnetBarsEl.style.display = bonnetView === 1 ? 'block' : 'none';
    document.body.dataset.bonnetView = String(bonnetView);
    if (gunmaCourse?.moon) { gunmaCourse.moon.visible = nightMode && bonnetView !== 1; gunmaCourse.moon.setChase?.(bonnetView === 0); }   // 榛名湖: ボンネット視点では月を出さない
    document.body.dataset.camYaw = cam.yaw.toFixed(3);
  }

  let selfHiddenInView = false;   // 視点のみモードで自車をレイヤー1へ移しているか
  let __debugFreezeCam = false;   // 一時デバッグ: trueの間はupdateCameraが視点を上書きしない
  // 砂漠(砂煙の出る地表)を走ると、画面を縦に小刻みに揺らす。
  // 元ゲームと同じ1秒に9回の上下。速いほど大きく揺れる。
  let desertShakePhase = 0;
  let desertShakeAmount = 0;
  function applyDesertShake(dt) {
    if (!MAP_CONFIG.desertShake || topView) return;
    const kmh = player.vel.length() * 3.6;
    const target = playerOnSand ? THREE.MathUtils.clamp((kmh - 5) / 75, 0, 1) : 0;
    desertShakeAmount += (target - desertShakeAmount) * Math.min(1, dt * 8);
    if (desertShakeAmount < 0.001) { desertShakePhase = 0; return; }
    desertShakePhase = (desertShakePhase + dt * 9) % 1;
    camera.position.y += Math.sin(desertShakePhase * Math.PI * 2) * 0.035 * desertShakeAmount;
    document.body.dataset.desertShake = desertShakeAmount.toFixed(2);
  }
  // ---- Q の地図 ----
  // 真上から地図全体を1回だけ描いて画像にしておき、その上に自車(二等辺三角形・鋭い角が車の向き)を重ねる。
  const miniMap = { mode: 0, el: null, cv: null, img: null, frame: null, osmReady: false };
  function miniMapFrame() {
    const ob = tokyoEkiCity?.bounds?.();
    if (ob) return { x0: ob[0], z0: ob[1], x1: ob[2], z1: ob[3] };
    if (mapBounds && !mapBounds.isEmpty()) return { x0: mapBounds.min.x, z0: mapBounds.min.z, x1: mapBounds.max.x, z1: mapBounds.max.z };
    return { x0: BOUND_X_MIN, z0: -BOUND_Z, x1: BOUND_X_MAX, z1: BOUND_Z };
  }
  function buildMiniMapImage(long = 2048) {   // long: 長い方の辺の細かさ。拡大表示では 4096
    const f = miniMapFrame(), w = f.x1 - f.x0, h = f.z1 - f.z0;
    const maxPx = Math.min(long, renderer.capabilities.maxTextureSize || 2048);
    const W = Math.max(64, Math.round(w >= h ? maxPx : maxPx * w / h)), H = Math.max(64, Math.round(h > w ? maxPx : maxPx * h / w));
    if ((WAKKANAI_COURSE || COURSE_KEY === 'nihonbashi' || COURSE_KEY === 'shonan') && tokyoEkiCity?.drawOverview) {
      const img = tokyoEkiCity.drawOverview(f,W,H);
      if (img) { miniMap.img = img; miniMap.frame = f; return; }
    }
    const cam = new THREE.OrthographicCamera(f.x0, f.x1, -f.z0, -f.z1, 1, 3000);
    // 真上から北を上に: カメラの上方向を -z(北)にすると、画面の左右・上下が x・z と揃う
    cam.position.set(0, 1500, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    cam.left = f.x0; cam.right = f.x1; cam.top = -f.z0; cam.bottom = -f.z1; cam.updateProjectionMatrix();
    const rt = new THREE.WebGLRenderTarget(W, H);
    const hidden = [];
    const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    hide(player.group); for (const ai of aiCars) hide(ai.group);
    const fog = scene.fog; scene.fog = null;
    const sh = sun.castShadow; sun.castShadow = false;
    // 地図は夜でも昼の明るさで描く(一度描いた絵を使い回すので、夜に描くと真っ暗な地図のままになる)
    const lit = [hemi.intensity, hemi.color.clone(), hemi.groundColor.clone(), sun.intensity, sun.color.clone()];
    hemi.intensity = 0.55; hemi.color.copy(DAY_HEMI_SKY); hemi.groundColor.copy(DAY_HEMI_GROUND); sun.intensity = 0.85; sun.color.copy(DAY_SUN);
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
    [hemi.intensity] = lit; hemi.color.copy(lit[1]); hemi.groundColor.copy(lit[2]); sun.intensity = lit[3]; sun.color.copy(lit[4]);
    const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    rt.dispose(); scene.fog = fog; sun.castShadow = sh; hidden.forEach((o) => { o.visible = true; });
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), id = g.createImageData(W, H);
    for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // 上下を戻す
    g.putImageData(id, 0, 0);
    miniMap.img = c; miniMap.frame = f;
  }
  // 地図の枠: 左端(と左下の角)をつまむと大きさ、そのほかの所をつまむと場所を変えられる。どちらも覚えておき、Q で切りかえても同じ枠を使う
  function miniMapHandles(el) {
    el.style.pointerEvents = 'auto'; el.style.cursor = 'move'; el.style.touchAction = 'none';
    for (const e of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'dblclick']) el.addEventListener(e, (ev) => ev.stopPropagation());   // 地図の上ではカメラを動かさない
    const edge = document.createElement('div'), corner = document.createElement('div');
    edge.title = corner.title = 'ドラッグで大きさを変える';
    edge.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:12px;cursor:ew-resize;background:linear-gradient(90deg,rgba(42,44,42,.55),transparent);';
    corner.style.cssText = 'position:absolute;left:0;bottom:0;width:22px;height:22px;cursor:nesw-resize;background:linear-gradient(45deg,#2a2c2a 0 50%,transparent 50%);';
    el.append(edge, corner);
    const clampTo = (v, a, b) => Math.max(a, Math.min(b, v)), px = (v) => Math.round(v) + 'px';
    const place = (left, top) => { Object.assign(el.style, { left: px(left), top: px(top), right: 'auto' }); miniMap.userPos = [el.style.left, el.style.top]; };
    for (const grip of [edge, corner]) {
      let d = null;
      grip.addEventListener('pointerdown', (ev) => { ev.preventDefault(); grip.setPointerCapture(ev.pointerId); const b = el.getBoundingClientRect(); d = { x: ev.clientX, y: ev.clientY, w: b.width, h: b.height, right: b.right, top: b.top }; });
      grip.addEventListener('pointermove', (ev) => {
        if (!d) return; let w = clampTo(d.w + d.x - ev.clientX, 120, d.right), h;
        if (grip === edge) { const k = clampTo(w / d.w, 60 / d.h, (window.innerHeight - d.top) / d.h); w = d.w * k; h = d.h * k; }   // 左端: 形はそのままで大きさだけ
        else h = clampTo(d.h + ev.clientY - d.y, 60, window.innerHeight - d.top);
        el.style.width = px(w); el.style.height = px(h); miniMap.userSize = [el.style.width, el.style.height]; place(d.right - Math.round(w), d.top);
      });
      for (const e of ['pointerup', 'pointercancel']) grip.addEventListener(e, () => { d = null; });
    }
    let mv = null;
    el.addEventListener('pointerdown', (ev) => { if (ev.target === edge || ev.target === corner) return; ev.preventDefault(); el.setPointerCapture(ev.pointerId); const b = el.getBoundingClientRect(); mv = { x: ev.clientX - b.left, y: ev.clientY - b.top }; });
    el.addEventListener('pointermove', (ev) => { if (mv) place(clampTo(ev.clientX - mv.x, 0, window.innerWidth - el.offsetWidth), clampTo(ev.clientY - mv.y, 0, window.innerHeight - el.offsetHeight)); });
    for (const e of ['pointerup', 'pointercancel']) el.addEventListener(e, () => { mv = null; });
  }
  function cycleMiniMap() {
    if (miniMapKind() === 'none') { miniMapBeep(); return; }
    miniMap.mode = OSAKA_COURSE || COURSE_KEY === 'harunako' || miniMapKind() === 'photo' ? (miniMap.mode + 1) % 3 : miniMap.mode ? 0 : 1;   // Q: 出す ⇔ 消す(大阪・秋名湖は 2 回目で全体図、街の地図は 2 回目で自車のまわりの拡大。3 回目で消す)
    if (!miniMap.el) {
      const el = document.createElement('div'); el.id = 'mini-map';
      el.style.cssText = 'position:fixed;z-index:40;pointer-events:none;border:2px solid rgba(255,255,255,0.7);border-radius:6px;overflow:hidden;box-sizing:border-box;';
      const cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block;';
      el.appendChild(cv); document.body.appendChild(el); miniMap.el = el; miniMap.cv = cv; miniMapHandles(el);
    }

    const kind = miniMapKind();
    if (kind !== 'photo') { layoutRoadMap(kind); return; }
    const osmNow = !!tokyoEkiCity?.bounds?.();
    if (miniMap.mode && osmNow && !miniMap.osmReady) { miniMap.img = miniMap.big = null; miniMap.osmReady = true; }
    if (miniMap.mode && !miniMap.img) buildMiniMapImage();
    if (miniMap.mode === 2 && !miniMap.big) { const img = miniMap.img; buildMiniMapImage(4096); miniMap.big = miniMap.img; miniMap.img = img; }
    // 地図の縦横比に合わせた枠にする(余白の黒い部分を作らない)
    const s = miniMap.el.style, ar = miniMap.img ? miniMap.img.width / miniMap.img.height : 1;
    const fit = (maxW, maxH) => { let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; } return [Math.round(w), Math.round(h)]; };
    if (miniMap.mode) {   // 全体も拡大も同じ枠(利用者の指示)
      const [w, h] = WAKKANAI_COURSE ? fit(Math.min(360,window.innerWidth*.30),window.innerHeight*.30) : fit(window.innerWidth * 0.5, window.innerHeight * 0.5), u = miniMap.userSize;
      Object.assign(s, { display: 'block', width: u ? u[0] : w + 'px', height: u ? u[1] : h + 'px' }, miniMap.userPos ? { left: miniMap.userPos[0], top: miniMap.userPos[1], right: 'auto' } : { top: '8px', right: '8px', left: 'auto' });
    } else s.display = 'none';
    document.body.dataset.miniMap = String(miniMap.mode);
  }
  // ---- 道路だけの地図(模式図): クリーム色の地に、道路を濃いグレーの太い線で。自車は赤い二等辺三角形 ----
  // follow: 自車を横の中央・上から 2/3 に固定し、進む向きが上になるよう地図を回す(前 200m・後ろ 100m)。fuji: コース全体を写真の向きで
  const MINIMAP_FOLLOW = new Set(['akagi', 'haruna', 'harunaRetro', 'harunako', 'tokyo', 'gunma', 'fuji', 'osaka']);
  const MINIMAP_BG = '#050c09', MINIMAP_ROAD = '#3df0b4';   // 古いモニター風: 黒い画面に、緑の発光色だけ(道路も自車も同じ色)
  const MINIMAP_NONE = new Set(['forest', 'sea', 'neoOriginal', 'route66', 'route66Original', 'moor']);   // 地図なし(Q はビープ音だけ)
  function miniMapKind() { return MINIMAP_FOLLOW.has(COURSE_KEY) ? 'follow' : COURSE_KEY === 'indy' ? 'fuji' : MINIMAP_NONE.has(COURSE_KEY) ? 'none' : 'photo'; }
  let beepCtx = null;
  function miniMapBeep() {   // 地図のないマップで Q: 短いビープ音
    try { beepCtx ||= new (window.AudioContext || window.webkitAudioContext)(); const t = beepCtx.currentTime, o = beepCtx.createOscillator(), g = beepCtx.createGain(); o.type = 'square'; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.setValueAtTime(0.12, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g).connect(beepCtx.destination); o.start(t); o.stop(t + 0.18); } catch { }
    document.body.dataset.miniMapBeep = String(Date.now());
  }
  // 道路の線(世界座標)。峠: コースの中心線だけ(脇道は描かない)。首都高速: 路面の三角形
  function roadMapShapes() {
    const lines = [], tris = [];
    if (COURSE_KEY === 'indy') {   // インディ: バンクのまん中の線(CPU 車が走る線)を 1 本線で
      const lane = buildIndyCpuLane(buildIndyBankedRoute(), INDY_CPU_CENTER_OFFSET);
      if (lane.length > 2) { const pts = lane.map((p) => [p.x, p.z]); pts.push(pts[0]); lines.push({ pts, w: 9 }); return { lines, tris }; }
    }
    if (MAP_CONFIG.miniMapOval) {   // インディ: 路面の外形を offset m ずらした楕円の 1 本線
      const { material, offset } = MAP_CONFIG.miniMapOval, v = new THREE.Vector3(), P = [];
      scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !(Array.isArray(o.material) ? o.material : [o.material]).some((q) => q?.name === material)) return; const pos = o.geometry.getAttribute('position'); for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); P.push([v.x, v.z]); } });
      P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
      for (const p of P) { while (lo.length > 1 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
      for (const p of [...P].reverse()) { while (up.length > 1 && cr(up.at(-2), up.at(-1), p) <= 0) up.pop(); up.push(p); }
      const hull = lo.slice(0, -1).concat(up.slice(0, -1)), cx = hull.reduce((a, p) => a + p[0], 0) / hull.length, cz = hull.reduce((a, p) => a + p[1], 0) / hull.length;
      // 外形を細かく区切って、それぞれ外向き(となりの点どうしの向きに直角)に offset m ずらす
      const fine = []; for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 0; k < n; k++) fine.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
      const out = fine.map((p, i) => { const a = fine[(i - 1 + fine.length) % fine.length], b = fine[(i + 1) % fine.length]; let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * (p[0] - cx) + nz * (p[1] - cz) < 0) { nx = -nx; nz = -nz; } return [p[0] + nx * offset, p[1] + nz * offset]; });
      out.push(out[0]); lines.push({ pts: out, w: 9 });
      return { lines, tris };
    }
    if (gunmaCourse?.route?.length) {
      lines.push({ pts: gunmaCourse.route.map((p) => [p.x, p.z]), w: OSAKA_COURSE ? 16 : FUJI_COURSE ? 14 : 9, main: true });   // 富士はサーキットなので道が広い。大阪は本コースを太線で
      if (OSAKA_COURSE) {   // 大阪: 本コースにつながる分岐・出口・入口だけを細線で、つながる所から 200m まで(ほかの路線の立体部分は描かない。利用者の指示)
        const R = gunmaCourse.route;
        const onLoop = (p) => { let bd = Infinity, by = 0; for (let i = 0; i < R.length; i += 2) { const d = (R[i].x - p.x) ** 2 + (R[i].z - p.z) ** 2; if (d < bd) { bd = d; by = R[i].y; } } return Math.sqrt(bd) < 10 && Math.abs(by - p.y) < 3; };
        for (const sp of gunmaCourse.spurs || []) for (const end of [0, 1]) {
          const P0 = end ? sp.slice().reverse() : sp; if (P0.length < 2 || !onLoop(P0[0])) continue;
          // 本コースの太い線の中に入っている所(本コースに沿って重なっている所)は描かない: 本コースからはみ出し始める所から描く
          const inMain = (p) => { let bd = Infinity; for (let i = 0; i < R.length; i += 2) { const d = (R[i].x - p.x) ** 2 + (R[i].z - p.z) ** 2; if (d < bd) bd = d; } return Math.sqrt(bd) + 4.5 <= 8 + 0.5; };
          let k0 = 0; while (k0 < P0.length - 2 && inMain(P0[k0 + 1])) k0++;
          const P = P0.slice(k0);
          // 200m の所で切る。切り口は閉じない(利用者の指示): 少し先(215m)まで描いてから、200m より先を消す
          const cutAt = (len) => { const pts = [[P[0].x, P[0].z]]; let d = 0;
            for (let k = 1; k < P.length && d < len; k++) { const st = Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z); if (d + st > len) { const t = (len - d) / st; pts.push([P[k - 1].x + (P[k].x - P[k - 1].x) * t, P[k - 1].z + (P[k].z - P[k - 1].z) * t]); d = len; break; } d += st; pts.push([P[k].x, P[k].z]); }
            return { pts, d }; };
          const a = cutAt(200), b = cutAt(215);
          let cut = a.d >= 199.9 ? b.pts.slice(a.pts.length - 1).map((p, k) => (k === 0 ? a.pts[a.pts.length - 1] : p)) : null;
          if (cut && cut.length > 1) { const e = cut[cut.length - 1], f = cut[cut.length - 2], l = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1; cut.push([e[0] + (e[0] - f[0]) / l * 12, e[1] + (e[1] - f[1]) / l * 12]); }   // 先の丸いふちまで消す
          const pts = b.pts;
          if (!cut && a.pts.length > 1) {   // 200m より短い道
            const e = a.pts[a.pts.length - 1], f = a.pts[a.pts.length - 2], l = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1, ux = (e[0] - f[0]) / l, uz = (e[1] - f[1]) / l;
            cut = [e, [e[0] + ux * 15, e[1] + uz * 15]];   // 端は開ける
          }
          lines.push({ pts, w: 9, open: true, cut, keep: a.pts });
        }
      } else for (const sp of gunmaCourse.spurs || []) lines.push({ pts: sp.map((p) => [p.x, p.z]), w: 6, open: true });
    } else {
      // 首都高速: 高速の路面の材質(M06_Steel_Smoke)の三角形。前後のコピー(ループ用)も含める
      const v = new THREE.Vector3(), name = MAP_CONFIG.miniMapRoadMaterial, src = [];
      if (name) scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && (Array.isArray(o.material) ? o.material : [o.material]).some((q) => q?.name === name)) src.push(o); });
      for (const m of (name ? src : roadMeshes)) {
        m.updateMatrixWorld(true);
        const pos = m.geometry.getAttribute('position'), idx = m.geometry.index;
        const n = idx ? idx.count : pos.count, at = (k) => { v.fromBufferAttribute(pos, idx ? idx.getX(k) : k).applyMatrix4(m.matrixWorld); return [v.x, v.z]; };
        for (let k = 0; k + 2 < n; k += 3) tris.push([at(k), at(k + 1), at(k + 2)]);
      }
    }
    return { lines, tris };
  }
  // 道路の絵を 1 度だけ作る。rot: 地図を回す角度(富士の全体図)
  function buildRoadMapImage(rot = 0) {
    const { lines, tris } = roadMapShapes(), c = Math.cos(rot), sn = Math.sin(rot), tr = ([x, z]) => [x * c - z * sn, x * sn + z * c];
    const L = lines.map((l) => ({ w: l.w, pts: l.pts.map(tr), cut: l.cut?.map(tr), keep: l.keep?.map(tr), main: l.main })), T = tris.map((t) => t.map(tr));
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of L.flatMap((l) => l.pts).concat(T.flat())) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    if (!isFinite(x0)) return null;
    const pad = 40; x0 -= pad; z0 -= pad; x1 += pad; z1 += pad;
    const ppm = Math.min(2, 4096 / Math.max(x1 - x0, z1 - z0)), W = Math.ceil((x1 - x0) * ppm), H = Math.ceil((z1 - z0) * ppm);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    // 地は透明(光のにじみが道だけにかかるように)
    g.fillStyle = MINIMAP_ROAD; g.strokeStyle = MINIMAP_ROAD; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const t of T) { g.beginPath(); t.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, (x - x0) * ppm, (z - z0) * ppm)); g.closePath(); g.fill(); g.lineWidth = Math.max(1, 3 * ppm); g.stroke(); }   // ふちを 3m 太らせる(細い所も見えるように)
    for (const l of L) { g.lineWidth = Math.max(2, l.w * ppm); g.beginPath(); l.pts.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, (x - x0) * ppm, (z - z0) * ppm)); g.stroke(); }
    // 道は細い線 2 本(道のふち)で描く: 塗った形から、内側へ t 画素縮めた形を抜く
    if (rot === 0) {   // 大阪は太線 2 本で囲む(利用者の指示)
      // 線の太さはおよそ 1.4m(大阪は 2.6m)
      const t = Math.max(1, Math.round((OSAKA_COURSE ? 2.6 : 1.4) * ppm)), er = document.createElement('canvas'); er.width = W; er.height = H; const e = er.getContext('2d');
      e.drawImage(cv, 0, 0); e.globalCompositeOperation = 'destination-in';
      for (const [dx, dy] of [[t, 0], [-t, 0], [0, t], [0, -t], [t, t], [t, -t], [-t, t], [-t, -t]]) e.drawImage(cv, dx, dy);
      g.globalCompositeOperation = 'destination-out'; g.drawImage(er, 0, 0);
      // 脇道の切り口は閉じない: 200m より先(ふちの線が回りこむ所)を消す。
      // 消した所では、本コースだけのふちの線を描き直す(脇道が本コースに沿って重なる所で、本コースのふちが途切れないように)
      const cm = document.createElement('canvas'); cm.width = W; cm.height = H; const q = cm.getContext('2d'); q.lineJoin = 'round';
      q.lineCap = 'butt'; q.strokeStyle = '#fff';
      let anyCut = false;
      for (const l of L) if (l.cut?.length > 1) { anyCut = true; q.lineWidth = (l.w + 6) * ppm; q.beginPath(); l.cut.forEach(([x, z], i) => (i ? q.lineTo : q.moveTo).call(q, (x - x0) * ppm, (z - z0) * ppm)); q.stroke(); }
      if (anyCut) g.drawImage(cm, 0, 0);   // 消す(destination-out のまま)
      // 本コースのふちの線は、残した脇道(200m まで)が重なる所(分かれ口)のほかは必ず描く(途切れないように)
      const mo = document.createElement('canvas'); mo.width = W; mo.height = H; const m = mo.getContext('2d');
      m.strokeStyle = MINIMAP_ROAD; m.lineJoin = 'round'; m.lineCap = 'round';
      for (const l of L) if (l.main) { m.lineWidth = Math.max(2, l.w * ppm); m.beginPath(); l.pts.forEach(([x, z], i) => (i ? m.lineTo : m.moveTo).call(m, (x - x0) * ppm, (z - z0) * ppm)); m.stroke(); }
      const me = document.createElement('canvas'); me.width = W; me.height = H; const n2 = me.getContext('2d');
      n2.drawImage(mo, 0, 0); n2.globalCompositeOperation = 'destination-in';
      for (const [dx, dy] of [[t, 0], [-t, 0], [0, t], [0, -t], [t, t], [t, -t], [-t, t], [-t, -t]]) n2.drawImage(mo, dx, dy);
      m.globalCompositeOperation = 'destination-out'; m.drawImage(me, 0, 0);
      m.lineCap = 'butt';
      for (const l of L) if (l.keep?.length > 1) { m.lineWidth = l.w * ppm - 2 * t; m.beginPath(); l.keep.forEach(([x, z], i) => (i ? m.lineTo : m.moveTo).call(m, (x - x0) * ppm, (z - z0) * ppm)); m.stroke(); }   // 脇道の中(分かれ口)は開ける
      g.globalCompositeOperation = 'source-over'; g.drawImage(mo, 0, 0);
      g.globalCompositeOperation = 'source-over';
    }
    document.body.dataset.miniMapRoad = `${L.length} lines, ${T.length} tris, ${W}x${H}, ${x0.toFixed(0)},${z0.toFixed(0)},${x1.toFixed(0)},${z1.toFixed(0)}`;
    return { img: cv, x0, z0, ppm, rot, lines: L };
  }
  function layoutRoadMap(kind) {
    if (miniMap.mode && !miniMap.road) {
      miniMap.road = buildRoadMapImage(kind === 'fuji' ? 1e-9 : 0);   // 全体図(rot ≠ 0)は 1 本線
      const el = miniMap.el; el.style.background = MINIMAP_BG;
      el.style.border = '6px solid #2a2c2a'; el.style.borderRadius = '10px'; el.style.boxShadow = 'inset 0 0 22px rgba(61,240,180,0.18)';
    }
    const ar0 = 2 / 3;   // 大阪の全体図も、最初の地図と同じ枠(利用者の指示)
    const s = miniMap.el.style, r = miniMap.road, ar = kind === 'fuji' && r ? r.img.width / r.img.height : ar0;
    if (miniMap.mode === 1 || miniMap.mode === 2) {
      // 大きさはマウスで変えた後はそのまま(右下の角をドラッグ)。最初は 右上に小さく / 2 回目は大きく
      const k = miniMap.mode === 1 || OSAKA_COURSE || COURSE_KEY === 'harunako' ? 0.42 : 0.85,   /* 大阪・秋名湖の全体図もふつうの大きさ(利用者の指示) */ mh = window.innerHeight * k, mw = window.innerWidth * k;
      let w = mw, h = w / ar; if (h > mh) { h = mh; w = h * ar; }
      if (miniMap.lastMode !== miniMap.mode) { const u = miniMap.userSize; Object.assign(s, u ? { width: u[0], height: u[1] } : { width: Math.round(w) + 'px', height: Math.round(h) + 'px' }); }
      Object.assign(s, { display: 'block' }, miniMap.userPos ? { left: miniMap.userPos[0], top: miniMap.userPos[1], right: 'auto' } : { top: '8px', right: '8px', left: 'auto' });
    } else s.display = 'none';
    miniMap.lastMode = miniMap.mode;
    document.body.dataset.miniMap = String(miniMap.mode);
  }
  function drawCarMark(g, x, y, fx, fz, size) {   // 赤い二等辺三角形(とがった方が進む向き)
    const sx = -fz, sz = fx;
    g.beginPath();
    g.moveTo(x + fx * size * 1.3, y + fz * size * 1.3);
    g.lineTo(x - fx * size * 0.7 + sx * size * 0.55, y - fz * size * 0.7 + sz * size * 0.55);
    g.lineTo(x - fx * size * 0.7 - sx * size * 0.55, y - fz * size * 0.7 - sz * size * 0.55);
    g.closePath();
    g.fillStyle = MINIMAP_ROAD; g.shadowColor = MINIMAP_ROAD; g.shadowBlur = size * 0.8; g.fill(); g.shadowBlur = 0; g.lineWidth = Math.max(1.5, size * 0.14); g.strokeStyle = MINIMAP_BG; g.stroke();
  }
  function drawRoadMap() {
    const r = miniMap.road; if (!r) return;
    const cv = miniMap.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = MINIMAP_BG; g.fillRect(0, 0, W, H);
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    if (miniMapKind() === 'fuji') {   // 全体図
      const sc = Math.min(W / r.img.width, H / r.img.height), ox = (W - r.img.width * sc) / 2, oy = (H - r.img.height * sc) / 2;
      // 全体図は縮むので、道は絵ではなく線で描く(枠の大きさによらず太さ一定)
      const q = r.ppm * sc; g.strokeStyle = MINIMAP_ROAD; g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = Math.max(1.5, Math.min(W, H) * 0.012);   // ふつうの細さの 1 本線
      g.shadowColor = MINIMAP_ROAD; g.shadowBlur = 8;
      for (const l of r.lines) { g.beginPath(); l.pts.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, ox + (x - r.x0) * q, oy + (z - r.z0) * q)); g.stroke(); }
      const c = Math.cos(r.rot), sn = Math.sin(r.rot), px = player.pos.x * c - player.pos.z * sn, pz = player.pos.x * sn + player.pos.z * c;
      drawCarMark(g, ox + (px - r.x0) * r.ppm * sc, oy + (pz - r.z0) * r.ppm * sc, fx * c - fz * sn, fx * sn + fz * c, Math.max(7, Math.min(W, H) * 0.035));
      return;
    }
    if ((OSAKA_COURSE || COURSE_KEY === 'harunako') && miniMap.mode === 2 && gunmaCourse?.route) {   // 大阪・秋名湖の全体図: 北が上、回さない。環状線と自車だけ(利用者の指示)
      const R = gunmaCourse.route; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of R) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
      const bar = gunmaCourse.sectionAt ? Math.max(12, Math.min(W * 0.085, H * 0.06)) * 1.7 : 0, H2 = H - bar;   // 上に区間の名前の帯
      const m = 80, sc = Math.min(W / (b - a + 2 * m), H2 / (d - c + 2 * m)), ox = (W - (b - a) * sc) / 2 - a * sc, oy = bar + (H2 - (d - c) * sc) / 2 - c * sc;
      g.strokeStyle = MINIMAP_ROAD; g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = Math.max(2.5, Math.min(W, H) * 0.014); g.shadowColor = MINIMAP_ROAD; g.shadowBlur = 8;
      g.beginPath(); R.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ox + p.x * sc, oy + p.z * sc)); g.closePath(); g.stroke(); g.shadowBlur = 0;
      drawCarMark(g, ox + player.pos.x * sc, oy + player.pos.z * sc, fx, fz, Math.max(8, Math.min(W, H) * 0.035) * (COURSE_KEY === 'harunako' ? 4 / 3 : 1));   // 榛名湖: 自車の印は 4 倍のさらに 1/3(利用者の指示)
      if (bar) drawSectionBar(g, W, H);
      return;
    }
    // 自車を中心に、進む向きが上になるよう回す。縦 300m(前 200m・後ろ 100m)が枠の高さ
    const topBar = OSAKA_COURSE && gunmaCourse?.sectionAt ? Math.max(12, Math.min(W * 0.085, H * 0.06)) * 1.7 : 0;   // 大阪: 上に区間の名前の帯
    const s = (H - topBar) / (FUJI_COURSE && !OSAKA_COURSE ? 600 : 300), cx = W / 2, cy = topBar + (H - topBar) * 2 / 3;   // 富士は前 400m・後ろ 200m(ほかは前 200m・後ろ 100m)
    g.save(); g.translate(cx, cy); g.rotate(-Math.PI / 2 - Math.atan2(fz, fx)); g.scale(s / r.ppm, s / r.ppm);
    g.imageSmoothingEnabled = true; g.shadowColor = MINIMAP_ROAD; g.shadowBlur = 10; g.drawImage(r.img, -(player.pos.x - r.x0) * r.ppm, -(player.pos.z - r.z0) * r.ppm); g.shadowBlur = 0;
    g.restore();
    drawCarMark(g, cx, cy, 0, -1, Math.max(8, H * 0.04));
    if (OSAKA_COURSE && gunmaCourse?.sectionAt) drawSectionBar(g, W, H);   // 地図の上: 今いる区間の名前(近くの出口・JCT。利用者の指示)
  }
  function drawSectionBar(g, W, H) {
    const t = gunmaCourse.sectionAt(player.pos.x, player.pos.z), fs = Math.max(12, Math.min(W * 0.085, H * 0.06)), bh = fs * 1.7;
    g.fillStyle = 'rgba(5,12,9,0.92)'; g.fillRect(0, 0, W, bh); g.fillStyle = 'rgba(61,240,180,0.35)'; g.fillRect(0, bh - 1, W, 1);
    g.font = `bold ${fs}px "Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e8fff6';
    g.fillText(t, W / 2, bh / 2, W * 0.94);
  }
  function drawMiniMap() {
    if (miniMap.mode && miniMap.road) { drawRoadMap(); return; }
    if (!miniMap.mode || !miniMap.img) return;
    const cv = miniMap.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'), img = miniMap.img, f = miniMap.frame;
    g.clearRect(0, 0, W, H);
    let sc = Math.min(W / img.width, H / img.height), dw = img.width * sc, dh = img.height * sc, ox = (W - dw) / 2, oy = (H - dh) / 2;
    if (miniMap.mode === 2 && miniMap.big) {   // 拡大: 枠に入るのは全体の約 1/10 の広さ。自車がいつも中心、北が上
      const big = miniMap.big, mpp = Math.sqrt((f.x1 - f.x0) * (f.z1 - f.z0) / 10 / (W * H)), side = mpp * W;   // mpp: 1 ドットが何 m か
      dw = (f.x1 - f.x0) / mpp; dh = (f.z1 - f.z0) / mpp; ox = W / 2 - (player.pos.x - f.x0) / (f.x1 - f.x0) * dw; oy = H / 2 - (player.pos.z - f.z0) / (f.z1 - f.z0) * dh;
      g.fillStyle = '#efece6'; g.fillRect(0, 0, W, H); g.drawImage(big, ox, oy, dw, dh);
      const bar = side > 3000 ? 1000 : side > 1300 ? 500 : side > 600 ? 200 : 100, L = bar / side * W, u = Math.max(10, Math.min(W, H * 1.4) * .034), m = u * .8;   // 距離の目盛り
      g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(m * .5, H - m * .5 - u * 1.75, L + m, u * 1.75); g.fillStyle = '#222'; g.fillRect(m, H - m * 1.1, L, Math.max(2, u * .16)); g.font = `bold ${u}px sans-serif`; g.textAlign = 'center'; g.fillText(bar >= 1000 ? bar / 1000 + 'km' : bar + 'm', m + L / 2, H - m * 1.1 - u * .25);
    } else g.drawImage(img, ox, oy, dw, dh);
    // 自車: 正面が鋭い角の二等辺三角形
    const x = ox + (player.pos.x - f.x0) / (f.x1 - f.x0) * dw, y = oy + (player.pos.z - f.z0) / (f.z1 - f.z0) * dh;
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading), size = Math.max(9, Math.min(W, H) * 0.022) * (miniMap.mode === 2 ? 1.5 : 1);
    const sx = -fz, sz = fx;   // 横向き
    g.beginPath();
    g.moveTo(x + fx * size * 1.3, y + fz * size * 1.3);
    g.lineTo(x - fx * size * 0.7 + sx * size * 0.55, y - fz * size * 0.7 + sz * size * 0.55);
    g.lineTo(x - fx * size * 0.7 - sx * size * 0.55, y - fz * size * 0.7 - sz * size * 0.55);
    g.closePath();
    g.fillStyle = '#ff2a2a'; g.fill(); g.lineWidth = Math.max(2, size * 0.18); g.strokeStyle = '#ffffff'; g.stroke();
  }

  function updateCamera(dt) {
    if (__debugFreezeCam) return;
    // 視点のみモード(V 2回目)では自車(影・ランプ含む)を一切映さない。
    // 車体ごと非表示にするとヘッドライトも消えるので、ライト以外を
    // カメラが描かないレイヤー1へ移す。ライトは路面を照らし続ける。
    if (player.group) {
      player.group.visible = true;
      const hideSelf = bonnetView === 2;
      if (hideSelf || selfHiddenInView) {
        player.group.traverse((object) => {
          if (object.isLight) return;
          object.layers.set(hideSelf ? 1 : 0);
        });
        selfHiddenInView = hideSelf;
      }
    }
    updateBonnetCover();
    if (!crimMarker) { crimMarker = makeMapMarker(0xff2020); scene.add(crimMarker); }
    if (!selfMarker) { selfMarker = makeMapMarker(0x00d9ff); scene.add(selfMarker); }
    crimMarker.visible = false;
    selfMarker.visible = false;
    for (const visualCopy of car2VisualWraps) visualCopy.visible = !topView;

    if (topView) {
      if (!topViewFrame) {
        if (mapRoot) {
          const box = new THREE.Box3().setFromObject(mapRoot);
          topViewFrame = {
            center: box.getCenter(new THREE.Vector3()),
            size: box.getSize(new THREE.Vector3())
          };
        } else {
          topViewFrame = {
            center: new THREE.Vector3((BOUND_X_MIN + BOUND_X_MAX) * 0.5, 0, 0),
            size: new THREE.Vector3(BOUND_X_MAX - BOUND_X_MIN, 0, BOUND_Z * 2)
          };
        }
      }
      const center = topViewFrame.center;
      const size = topViewFrame.size;
      const span = Math.max(size.z, size.x / camera.aspect);
      const height = span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) * 1.12;
      if (camera.far < height * 1.5) {
        camera.far = height * 1.5;
        camera.updateProjectionMatrix();
      }
      camera.up.set(0, 0, -1);
      camera.position.set(center.x, center.y + height, center.z);
      camera.lookAt(center);
      sun.position.copy(center).addScaledVector(SUN_DIR, 120);
      sun.target.position.copy(center);
      sun.castShadow = false;

      // 道路幅より少し大きい固定直径: 鈴鹿14m、その他16m。
      const mScale = CAR2_MODE ? 16 : (SUZUKA_MODE ? 7 : 8);
      selfMarker.position.set(player.pos.x, 60, player.pos.z);
      selfMarker.scale.setScalar(mScale);
      selfMarker.visible = true;
      if (mission.active) {
        crimMarker.position.set(mission.active.pos.x, 60, mission.active.pos.z);
        crimMarker.scale.setScalar(mScale);
        crimMarker.visible = true;
      }
      document.body.dataset.playerMapMarkerVisible = 'true';
      document.body.dataset.criminalMapMarkerVisible = String(crimMarker.visible);
      return;
    }
    sun.castShadow = MAP_CONFIG.renderShadows !== false;
    document.body.dataset.playerMapMarkerVisible = 'false';
    document.body.dataset.criminalMapMarkerVisible = 'false';
    camera.up.set(0, 1, 0);
    if (demoActive && bonnetView === 0) {
      // スワイプ(ドラッグ)中とその直後はユーザーのカメラ操作を優先する
      const t = performance.now();
      if (DEMO_SEQUENCE_ACTIVE && (cam.dragging || cam.lastDrag > 0)) {
        // デモ画面: ユーザーがドラッグで動かしたアングルはそのまま保持する。
        // 主観視点を挟んで第三者視点へ戻ると(switchBonnetView で lastDrag=0)、真後ろから切り替えを始め直す。
      } else if (!DEMO_SEQUENCE_ACTIVE && (cam.dragging || t - cam.lastDrag < 2500)) {
        // 何もしない(ユーザーの視点を保持)。実際にドラッグされた時だけ印を付ける
        // (lastDrag=0 の起動直後を「今ドラッグした」と数えないため)。
        demoCamUserHeld = cam.lastDrag > 0;
      } else if (!DEMO_SEQUENCE_ACTIVE && demoCamUserHeld) {
        demoCamUserHeld = false;
      } else if (DEMO_SEQUENCE_ACTIVE) {
        // デモ画面の第三者視点: 15秒ごとにアングルを切り替える。
        // 真後ろ → 斜め前 → 斜め横 → 横 → 遠い斜め後ろ → 真後ろ … (yaw 0=真後ろ / π=真正面)
        const shot = DEMO_CAM_SHOTS[Math.floor((t - demoCamCycleAt) / 15000) % DEMO_CAM_SHOTS.length];
        document.body.dataset.demoCamShot = shot.name;
        // 次のアングルへはパッと切り替える(カメラを動かして移らない)
        cam.yaw = shot.yaw;
        cam.pitch = shot.pitch;
        cam.dist = shot.dist;
      } else {
        if (t > demoCam.nextChange) {
          demoCam.until = t + 5000;
          demoCam.nextChange = t + 20000;
          demoCam.yaw = (Math.random() * 2 - 1) * Math.PI;
          demoCam.pitch = 0.14 + Math.random() * 0.85;
          demoCam.dist = 8 + Math.random() * 15;
        }
        const g = Math.min(1, dt * 2.5);
        if (t < demoCam.until) {
          cam.yaw += (demoCam.yaw - cam.yaw) * g;
          cam.pitch += (demoCam.pitch - cam.pitch) * g;
          cam.dist += (demoCam.dist - cam.dist) * g;
        } else {                       // 通常時は後方追従
          cam.yaw += (0 - cam.yaw) * Math.min(1, dt * 1.5);
          cam.pitch += (0.34 - cam.pitch) * Math.min(1, dt * 1.5);
          cam.dist += (11 - cam.dist) * Math.min(1, dt * 1.5);
        }
      }
    } else if (bonnetView === 1) {
      // V(1回目): ボンネットカメラ。ボンネット先端付近から進行方向を見る一人称視点。
      // カメラも車体と一緒に傾ける(前後と左右。利用者の指示)。カメラから見たボンネットの位置がいつも同じになり、
      // 坂やカーブでボンネットの下(車の中)が見えなくなる。平らでまっすぐの時は前と同じ見え方
      player.tilt.updateWorldMatrix(true, false);
      const tm = player.tilt.matrixWorld;
      camera.position.set(0, 1.18, 1.2).applyMatrix4(tm);
      camera.up.set(0, 1, 0).transformDirection(tm);
      camera.lookAt(new THREE.Vector3(0, 0.9, 50).applyMatrix4(tm));
      sun.position.copy(player.pos).addScaledVector(SUN_DIR, 120);
      sun.target.position.copy(player.pos);
      return;
    } else if (bonnetView === 2) {
      // V(2回目): 視点のみ。車体は映さず、マウスドラッグで視点を自由に動かす。
      // ドラッグの角度系は追従カメラと同じ cam.yaw / cam.pitch を使う
      // (cam.pitch=0.34 を正面として上下に振る)。
      const lookYaw = player.heading + cam.yaw;
      const lookPitch = CAM_LOOK_BASE_PITCH - cam.pitch;   // 上ドラッグで上を向く
      const cp = Math.cos(lookPitch);
      camera.position.set(player.pos.x, player.pos.y + 1.2, player.pos.z);
      camera.lookAt(
        player.pos.x + Math.sin(lookYaw) * cp * 50,
        player.pos.y + 1.2 + Math.sin(lookPitch) * 50,
        player.pos.z + Math.cos(lookYaw) * cp * 50
      );
      sun.position.copy(player.pos).addScaledVector(SUN_DIR, 120);
      sun.target.position.copy(player.pos);
      return;
    }
    // ドラッグで振ったカメラは、そのままの向きで置いておく。
    // 車の背後へ戻すのは視点切替(V)のときだけ。
    const target = new THREE.Vector3(player.pos.x + cam.panX, player.pos.y + 1.4, player.pos.z + cam.panZ);
    const a = player.heading + Math.PI + cam.yaw;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    camera.position.set(
      target.x + Math.sin(a) * cp * cam.dist,
      Math.max(target.y - 0.7, target.y + sp * cam.dist),   // 地面(車の下)より下へ潜らない
      target.z + Math.cos(a) * cp * cam.dist
    );
    camera.lookAt(target);
    if (WAKKANAI_COURSE) {
      const far = Math.max(3200, cam.dist * 3 + 800, cam.dist > 80 ? 18000 : 0);
      if (Math.abs(camera.far - far) > 1) { camera.far = far; camera.updateProjectionMatrix(); }
    }
    if (COURSE_KEY === 'tokyo' || COURSE_KEY === 'gunma') {   // 首都高速・ぐんまー: 引いたぶんだけ遠くまで描き、霞も遠ざける(全体が見えるように)
      const far = Math.max(COURSE_KEY === 'gunma' ? 2200 : 1200, cam.dist * 3 + 800);
      if (Math.abs(camera.far - far) > 1) { camera.far = far; camera.updateProjectionMatrix(); }
      if (scene.fog?.isFog) { const e = Math.max(0, cam.dist - 12); scene.fog.near = 130 + e * 2; scene.fog.far = 480 + e * 4; }
    }

    // keep the shadow camera centered on the player
    sun.position.copy(player.pos).addScaledVector(SUN_DIR, 120);
    sun.target.position.copy(player.pos);
  }

  // F: 画面上部のバックミラー。メイン描画の後に後方視点を小窓へ描く。
  const mirrorCam = new THREE.PerspectiveCamera(55, 3.4, 0.5, DESERT_COURSE ? 9000 : TOUGE_COURSE ? 2200 : 1200);
  // Wakkanai: recycle snow in world space. The two ranges share one
  // point buffer, so the nearby flakes stay distinct even when stopped.
  function powderSnow(){
    const count=7200, positions=new Float32Array(count*3),seeds=new Float32Array(count*4);
    let seed=1222;
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(let i=0;i<count;i++){
      for(let k=0;k<3;k++)positions[3*i+k]=random()-.5;
      seeds.set([random(),random(),random(),i<2000?10:30],4*i);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geometry.setAttribute('flake',new THREE.BufferAttribute(seeds,4));
    const uniforms={seconds:{value:0},pixels:{value:1},night:{value:0}};
    const material=new THREE.ShaderMaterial({
      uniforms,transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        attribute vec4 flake;
        uniform float seconds,pixels,night;
        varying float opacity;
        void main(){
          float t=seconds,phase=flake.x*6.283185;
          float sway=t*(.72+flake.y*.8)+phase;
          vec3 motion=vec3(.42*t+.23*sin(sway)+.48*sin(.53*t+phase),
                           -(.47+.54*flake.y)*t+.07*sin(1.37*sway),
                           .16*t+.28*cos(.83*sway+phase));
          float radius=flake.w;
          vec3 local=mod(position*(2.*radius)+motion-cameraPosition+radius,2.*radius)-radius;
          float d=length(local);
          float fade=smoothstep(1.1,2.1,d)*(1.-smoothstep(.72*radius,radius,d));
          opacity=fade*(.56+.39*flake.z)*mix(1.,.72,night);
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*local,1.);
          gl_PointSize=clamp((.8+14./(d+2.))*(.74+.64*flake.z)*pixels,1.,4.*pixels);
        }`,
      fragmentShader:`
        varying float opacity;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float coverage=1.-smoothstep(.14,.25,dot(p,p));
          gl_FragColor=vec4(.95,.98,1.,opacity*coverage);
        }`
    });
    const points=new THREE.Points(geometry,material);
    points.frustumCulled=false;
    points.renderOrder=1000;
    if(!sharpCar)scene.add(points);
    return {points,update(dt){
      if(!pauseMode&&!musicMode)uniforms.seconds.value+=dt;
      uniforms.pixels.value=Math.max(.8,renderer.domElement.height/720);
      uniforms.night.value=nightMode?1:0;
    }};
  }
  const powder=WAKKANAI_COURSE?powderSnow():null;

  // Optional Video8 look. Filter the finished, display-encoded image so the
  // sky and fog keep their colours. Only the low-resolution preset runs this pass.
  function createVideo8Filter() {
    // Keep ?hi8=sd as the original 432p preset. Reuse the car pass depth
    // rather than rendering a second copy of the city for nearby details.
    const nearDetail=sharpCar && !pageQuery.has('hi8');
    const pass = new THREE.Scene(), lens = new THREE.Camera();
    const origin = new THREE.Vector2();
    const world = sharpCar ? new THREE.WebGLRenderTarget(1,1,{
      depthTexture:new THREE.DepthTexture(1,1),samples:Math.min(4,renderer.capabilities.maxSamples),
    }) : null;
    const carPass = new THREE.Scene();
    if(world){
      // Three r152 display-target path: write screen-encoded colour to RGBA8,
      // including the custom sky, exactly as in the original framebuffer pass.
      world.isXRRenderTarget=true;
      world.texture.colorSpace=renderer.outputColorSpace;
      world.texture.internalFormat="RGBA8";
      carPass.matrixWorldAutoUpdate=false;
    }
    const uniforms = { viewParams:{value:new THREE.Vector4()}, worldDepth:{value:world?.depthTexture}, tick8: { value: 0 }, frame: { value: null }, pixel: { value: new THREE.Vector2() } };
    const material = new THREE.ShaderMaterial({
      uniforms, depthTest: sharpCar, depthWrite: sharpCar, depthFunc: THREE.AlwaysDepth,
      vertexShader: `varying vec2 st;
        void main(){ st = uv; gl_Position = vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 st;
        uniform sampler2D frame;
        uniform highp sampler2D worldDepth;
        uniform vec4 viewParams;
        uniform float tick8;
        uniform vec2 pixel;
        float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
        void main(){
          vec2 dx=vec2(pixel.x,0.);
          vec3 c=texture2D(frame,st).rgb;
          vec3 l=texture2D(frame,st-dx).rgb, r=texture2D(frame,st+dx).rgb;
          ${WAKKANAI_COURSE ? `
          ${nearDetail ? `
          float depth=texture2D(worldDepth,st).x;
          float viewZ=1./mix(viewParams.x,viewParams.y,depth);
          float metres=viewZ*length(vec3((st*2.-1.)*viewParams.zw,1.));
          float detail=1.-smoothstep(32.,60.,metres);
          vec2 dy=vec2(0.,pixel.y);
          vec3 vertical=texture2D(frame,st-dy).rgb+texture2D(frame,st+dy).rgb;
          float edge=luma(4.*c-l-r-vertical);
          float y=luma(c)+clamp(.09*luma(2.*c-l-r)+mix(-.048,.16,detail)*edge,-.062,.062);
          vec3 colour=mix(.73*c+.16*l+.11*r,c,.86*detail);
          ` : `
          float y=luma(c)+clamp(.09*luma(2.*c-l-r),-.035,.035);
          vec3 colour=.73*c+.16*l+.11*r;
          `}
          // Increase midtone contrast while preserving the night shadow floor.
          y+=.024*(1.-smoothstep(.04,.28,y))+.76*y*(1.-y)*(y-.48)*smoothstep(.08,.34,y);
          ` : `
          // Luminance retains detail. Colour spreads further to the right.
          float y=luma(.60*c+.20*(l+r));
          vec3 colour=.26*c+.23*l+.17*r
            +.17*texture2D(frame,st-2.6*dx).rgb
            +.11*texture2D(frame,st+2.6*dx).rgb
            +.06*texture2D(frame,st-4.5*dx).rgb;`}
          ${WAKKANAI_COURSE ? `
          vec3 h=fract(vec3(gl_FragCoord.xy,tick8)*.1031);
          h+=dot(h,h.yzx+33.33);
          y+=${nearDetail?'(.025-.015*detail)':'.031'}*(fract((h.x+h.y)*h.z)-.5)-.038*dot(st-.5,st-.5);` : ''}
          gl_FragColor=vec4(vec3(y)+colour-vec3(luma(colour)),1.);
          ${sharpCar ? `
          vec3 rgb=gl_FragColor.rgb;
          gl_FragColor.rgb=(rgb*1.02-.01)*1.04;
          gl_FragDepthEXT=${nearDetail?'depth':'texture2D(worldDepth,st).x'};` : ''}
        }`
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
    screen.frustumCulled = false;
    pass.add(screen);
    return () => {
      const {width,height} = renderer.domElement;
      if (!width || !height) return;
      if(world){
        const scale=nearDetail?Math.min(1,1366/width,768/height):tapeScale();
        const w=Math.max(1,Math.floor((nearDetail?width:innerWidth)*scale));
        const h=Math.max(1,Math.floor((nearDetail?height:innerHeight)*scale));
        if(nearDetail){
          const m=camera.projectionMatrix.elements;
          uniforms.viewParams.value.set(1/camera.near,1/camera.far,1/m[0],1/m[5]);
        }
        world.setSize(w,h);
        const tilt=player.tilt;
        const drawCar=tilt && player.group.visible && tilt.visible && !selfHiddenInView;
        // Keep the spotlights and ground shadow in the street pass. Render
        // only the body, signals and lamp sprites against its depth afterwards.
        // A one-pixel cable in the SD image becomes several pixels wide
        // when enlarged. Composite the spans at display resolution instead.
        const overhead=tokyoEkiCity?.overhead;
        const drawWires=overhead?.visible;
        if(drawWires)overhead.visible=false;
        const hidden=[];
        if(drawCar)tilt.traverse(o=>{
          if((o.isMesh||o.isSprite||o.isLine||o.isPoints)&&o.visible){hidden.push(o);o.visible=false}
        });
        try{
          renderer.setRenderTarget(world);
          renderer.render(scene,camera);
        }finally{
          renderer.setRenderTarget(null);
          if(drawWires)overhead.visible=true;
          for(const o of hidden)o.visible=true;
        }
        uniforms.frame.value=world.texture;
        uniforms.pixel.value.set(1/w,1/h);
        uniforms.tick8.value=Math.floor(performance.now()*.024)%256;
        renderer.render(pass,lens);
        if(drawCar||drawWires||powder){
          // Borrow the already updated world matrices without reparenting.
          if(drawCar)carPass.children.push(hemi,sun,tilt);
          if(drawWires)carPass.children.push(overhead);
          // Draw after the video filter, against the street and car depth.
          if(powder)carPass.children.push(powder.points);
          const clear=renderer.autoClear;
          try{renderer.autoClear=false;renderer.render(carPass,camera)}
          finally{renderer.autoClear=clear;carPass.children.length=0}
        }
        return;
      }
      let tex = uniforms.frame.value;
      if (!tex || tex.image.width !== width || tex.image.height !== height) {
        tex?.dispose();
        tex = new THREE.FramebufferTexture(width,height,THREE.RGBAFormat);
        tex.magFilter = tex.minFilter = THREE.LinearFilter;
        uniforms.frame.value = tex;
        uniforms.pixel.value.set(1/width,1/height);
      }
      uniforms.tick8.value = Math.floor(performance.now()*.024)%256;
      renderer.copyFramebufferToTexture(origin,tex);
      renderer.render(pass,lens);
    };
  }
  const filterVideo8 = video8 ? createVideo8Filter() : null;
  const realMovers = () => [player.group, ...aiCars.map((ai) => ai.group), ...(shonanTraffic?.cars || []).map((c) => c.group), ...(tokyoEkiCity?.traffic?.shadowBodies || [])].filter(Boolean);
  const plainCasters = realLook ? autoCasters(scene, realMovers) : null;   // 専用の一覧(shadowCasters)がないマップ用
  const renderReal = realLook ? realFilm({
    renderer, scene, camera, look: realLook, night: () => nightMode, dusk: weatherDuskLevel, tintedLights: !!MAP_CONFIG.tintedLights,
    lights: [hemi, sun], sky: () => ({ top: weatherSkyUniforms.topColor.value, horizon: weatherSkyUniforms.horizonColor.value }), body: () => (player.tilt && player.group.visible && player.tilt.visible && !selfHiddenInView ? player.tilt : null),   // 自分の車は画質を落とさない
    casters: (focus, radius) => tokyoEkiCity?.shadowCasters ? tokyoEkiCity.shadowCasters(focus, radius) : plainCasters(focus, radius),
    groundAt: (x, z) => summer ? 0 : tokyoEkiCity?.heightAt?.(x, z) ?? player.pos.y,
    roadHeight: () => player.pos.y,
    overlays: () => [tokyoEkiCity?.overhead, powder?.points, gunmaCourse?.moon, gunmaCourse?.wires], waterLevel: () => COURSE_KEY === 'harunako' ? gunmaCourse?.lakes?.[0]?.y ?? null : gunmaCourse?.riverY ?? null, stars: () => [weatherStarSystem, weatherSmallStarSystem], clouds: () => cloudDome,
    movers: realMovers,
  }) : null;

  // 上の黒帯(ボンネット視点)のうち、バックミラーの枠の中だけをくりぬく(帯で後ろの景色が隠れないように)
  let mirrorHole = null;
  function cutBarForMirror(on) {
    const bar = bonnetBarsEl?.firstChild; if (!bar || mirrorHole === on) return; mirrorHole = on;
    const L = 'calc(50% - 17vw)', R = 'calc(50% + 17vw)';
    bar.style.clipPath = on ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${L} 12px, ${L} 100%, ${R} 100%, ${R} 12px, ${L} 12px)` : 'none';
  }
  function renderMirror() {
    cutBarForMirror(mirrorView && !topView);
    if (!mirrorView || topView) return;
    const W = window.innerWidth, H = window.innerHeight;
    const w = Math.round(W * 0.34), h = Math.round(w * 0.26);
    const x = Math.round((W - w) / 2), y = H - h - 12;   // WebGLのYは下から
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    mirrorCam.aspect = w / h;
    mirrorCam.updateProjectionMatrix();
    mirrorCam.position.set(player.pos.x, player.pos.y + 1.35, player.pos.z);
    mirrorCam.lookAt(player.pos.x - fx * 60, player.pos.y + 1.0, player.pos.z - fz * 60);
    const playerVisible = player.group.visible;
    player.group.visible = false;    // 自車で後方視界が塞がらないように
    renderer.setScissorTest(true);
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, mirrorCam);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    player.group.visible = playerVisible;
  }

  // ------------------------------------------------------- gamepad (PC) ----
  // 左stick=ハンドル / RT=アクセル / LT=ブレーキ / A=ドリフト(サイドブレーキ)
  // Y=シフトダウン / B=シフトアップ / X=カメラ視点切替(V) / LB=自動運転(Y) / RB=夜間(N)
  const gamepadState = { steer: 0, throttle: false, brake: false, handbrake: false };
  const gpPrev = { y: false, b: false, x: false, lb: false, rb: false };
  function pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && (pads[0] || pads[1] || pads[2] || pads[3]);
    if (!gp) {
      gamepadState.steer = 0; gamepadState.throttle = false;
      gamepadState.brake = false; gamepadState.handbrake = false;
      return;
    }
    AUDIO.unlock();
    if (demoActive && DEMO_SEQUENCE_ACTIVE) {
      if (!IS_MOBILE && gp.buttons.some((button) => button?.pressed)) {
        exitDemoSequenceToTitle();
      }
      gamepadState.steer = 0;
      gamepadState.throttle = false;
      gamepadState.brake = false;
      gamepadState.handbrake = false;
      return;
    }
    const deadzone = (v) => (Math.abs(v) < 0.12 ? 0 : v);
    gamepadState.steer = -deadzone(gp.axes[0] || 0);       // 左に倒す=ArrowLeftと同じ+側
    const rt = gp.buttons[7] ? gp.buttons[7].value : 0;
    const lt = gp.buttons[6] ? gp.buttons[6].value : 0;
    gamepadState.throttle = rt > 0.12;
    gamepadState.brake = lt > 0.12;
    gamepadState.handbrake = !!(gp.buttons[0] && gp.buttons[0].pressed);   // A

    const yBtn = !!(gp.buttons[3] && gp.buttons[3].pressed);   // Y
    const bBtn = !!(gp.buttons[1] && gp.buttons[1].pressed);   // B
    const xBtn = !!(gp.buttons[2] && gp.buttons[2].pressed);   // X
    const lbBtn = !!(gp.buttons[4] && gp.buttons[4].pressed);  // LB
    const rbBtn = !!(gp.buttons[5] && gp.buttons[5].pressed);  // RB
    // メニュー表示中・一時停止中・car2デモ中はキーボードと同様にボタン操作を無効化
    if (!musicMode && !pauseMode && !(demoActive && CAR2_MODE)) {
      if (yBtn && !gpPrev.y) shiftDown = true;
      if (bBtn && !gpPrev.b) shiftUp = true;
      if (xBtn && !gpPrev.x) switchBonnetView();
      if (lbBtn && !gpPrev.lb && CAR2_MODE) {
        autoDrive = !autoDrive;
        autoIdx = -1; if (cityLoopRoute && autoDrive) car2AutoRoute = routeToLoop(tokyoEkiCity.roads(), cityLoopRoute, player.pos.x, player.pos.z, player.heading) || cityLoopRoute;
        document.body.dataset.autoDrive = String(autoDrive);
      }
      if (rbBtn && !gpPrev.rb) { nightMode = !nightMode; applyNight(); }
    }
    gpPrev.y = yBtn; gpPrev.b = bBtn; gpPrev.x = xBtn; gpPrev.lb = lbBtn; gpPrev.rb = rbBtn;
  }

  // --------------------------------------------------------------- loop ---
  let last = performance.now();
  function tick(now) {
    try {
      const dt = Math.min((now - last) / 1000, 0.05);
      const walkClock=Math.min(.25,(now-last)/1000);
      last = now;
      if(!pedestrian?.active)pollGamepad();
      const sigStates = updateSignals(now / 1000);
      updateDemoSequence(now);
      // car2デモ: 10秒ごとに昼夜をチェンジ
      if (demoActive && CAR2_MODE && !DEMO_SEQUENCE_ACTIVE && now >= demoDayNightAt) {
        nightMode = !nightMode;
        applyNight();
        demoDayNightAt = now + 10000;
      }
      if (musicMode || pauseMode) {
        // 音楽選択・一時停止中は運転(シミュレーション)を停止。音はアイドルへ。
        AUDIO.update(dt, {
          gear: 1, rpm: 0, throttle: false, slip: 0, drifting: false, brakeSkid: false,
          speed: 0, autoDrive: autoDrive || demoActive,
        });
        AUDIO.setRivals([]);   // 止めている間はライバルの音も消す
      } else {
        if(pedestrian?.active){
          if (akagiLoop.el) { akagiLoop.el.visible = false; akagiLoop.to = null; akagiLoop.clearAt = 0; }   // 降りている間は、道の端のループ(暗転して反対側へ)をしない
          AUDIO.update(dt,{gear:1,rpm:0,throttle:false,slip:0,drifting:false,brakeSkid:false,speed:0,autoDrive:false});
        }else updatePlayer(dt);
        updateAI(dt, sigStates);
        if (OSAKA_COURSE && gunmaCourse?.onLoop) {   // 本コースを外れたら、画面の中央に白い字で Out of course!(1 秒ごとに点滅。利用者の指示)
          let el = document.getElementById('osaka-out');
          if (!el) { el = document.createElement('div'); el.id = 'osaka-out'; el.textContent = 'Out of course';
            el.style.cssText = 'position:fixed;left:50%;top:42%;transform:translate(-50%,-50%);z-index:45;pointer-events:none;color:#fff;font:bold clamp(14px,3vw,36px)/1 sans-serif;letter-spacing:0.04em;text-shadow:0 0 6px rgba(0,0,0,0.9),0 2px 3px rgba(0,0,0,0.9);display:none;';
            document.body.appendChild(el); }
          const out = !gunmaCourse.onLoop(player.pos.x, player.pos.y, player.pos.z);
          el.style.display = out ? 'block' : 'none'; if (out) el.style.visibility = Math.floor(performance.now() / 1000) % 2 ? 'hidden' : 'visible';
          document.body.dataset.osakaOut = out ? '1' : '0';
        }
        if (OSAKA_COURSE) {   // ライバル車(vox)のエンジン音: 近い 3 台(60m 以内)。利用者の指示
          const rx = Math.cos(player.heading), rz = -Math.sin(player.heading), list = [];
          for (const ai of aiCars) { if (ai.osLat == null) continue; const dx = ai.pos.x - player.pos.x, dz = ai.pos.z - player.pos.z, d = Math.hypot(dx, dz);
            if (d < 60 && Math.abs(ai.pos.y - player.pos.y) < 6) list.push({ dist: d, pan: (dx * rx + dz * rz) / Math.max(d, 1), speed: Math.abs(ai.v || 0), accel: (ai.v || 0) > (ai.audioPrevV ?? 0) - 0.01 }); ai.audioPrevV = ai.v; }
          list.sort((a, b) => a.dist - b.dist); AUDIO.setRivals(list.slice(0, 3));
        }
        if (WAKKANAI_COURSE && player.group) tokyoEkiCity?.traffic.update(dt,player);
        if (COURSE_KEY === 'shonan') { updateShonanTraffic(dt); tokyoEkiCity?.updateEnoden?.(dt, player.pos.x, player.pos.z); }
        updateMission();
      }
      if (DEBUG_MAP && player.group) {
        document.body.dataset.debugPlayerX = player.pos.x.toFixed(3);
        document.body.dataset.debugPlayerY = player.pos.y.toFixed(3);
        document.body.dataset.debugPlayerZ = player.pos.z.toFixed(3);
        document.body.dataset.debugPlayerSpeedKmh = (player.vel.length() * 3.6).toFixed(1);
        document.body.dataset.debugPlayerPitchDeg =
          THREE.MathUtils.radToDeg(player.tilt.rotation.x).toFixed(3);
        document.body.dataset.debugPlayerRollDeg =
          THREE.MathUtils.radToDeg(player.tilt.rotation.z).toFixed(3);
        document.body.dataset.debugMapMotionSweepSteps = String(mapMotionSweepSteps);
      }
      updateFx(dt);
      updateTailTrails(dt);
      rivalTrail?.update(dt);
      updateTurnSignals(dt);
      updateTailLamps(dt);
      if(pedestrian?.active){
        if(selfHiddenInView){player.group.traverse(o=>{if(!o.isLight)o.layers.set(0)});selfHiddenInView=false}
        if(pauseMode||musicMode)pedestrian.clear();
        pedestrian.update(pauseMode||musicMode?0:dt,camera,pauseMode||musicMode?0:walkClock);
        if (COURSE_KEY === 'nihonbashi') { sun.position.copy(pedestrian.position).addScaledVector(SUN_DIR, 120); sun.target.position.copy(pedestrian.position); }   // 影は歩いている所のまわりに
      }else updateCamera(dt);
      applyDesertShake(dt);
      updateWeatherEffects(dt);
      route66Scenery?.update(camera, weatherHorizonColor, route66Dark(), topView, route66DesertShade(), ROUTE66_NIGHT_GROUND);   // 曲で空を暗くして車のライトがつく暗さも夜と同じ(山が白く光る・透けるのを防ぐ)
      // 街並み: 夜間モードのほか、地平線の色の明暗(パネルのメーター)が16%以下でも
      // 建物の窓・看板・街灯を点ける。
      const neoLampsOn = nightMode || horizonMeter() <= NEO_LAMPS_ON_METER;
      neoCity?.update(camera, topView, neoLampsOn, dt, weatherDuskLevel());
      tokyoEkiCity?.setNight(nightMode || horizonMeter() <= NEO_LAMPS_ON_METER);
      updateVisitors?.(camera.position, weatherDuskLevel() > 0);
      if (WAKKANAI_COURSE) tokyoEkiCity?.update(dt, camera, pedestrian?.active ? pedestrian.position : player.pos, mirrorView && !topView && !pedestrian?.active);
      else tokyoEkiCity?.update(dt, camera, mirrorView && !pedestrian?.active, topView);
      if (COURSE_KEY === 'nihonbashi') {   // 引いたぶんだけ手前を切って、遠くの道と水面の前後を見分ける
        const back = topView ? 0 : pedestrian?.active ? camera.position.distanceTo(pedestrian.position) : bonnetView === 0 ? cam.dist : 0, near = back > 40 ? back * .03 : .5; if (Math.abs(camera.near - near) > .01) { camera.near = near; camera.updateProjectionMatrix(); }
      }
      tokyoLife?.update(pauseMode || musicMode ? 0 : dt, player, camera, neoLampsOn, pedestrian?.active ? pedestrian.position : null);
      if (NEO_COURSE) {
        // 街並み: CPU車は見える範囲(約400m)の半分、カメラから200m以内だけ描く(真上表示は全部)。
        // 80mより遠い車は車体を隠し、同じ大きさ・平均の色の箱で代わりに描く(灯火はそのまま)。
        for (const ai of aiCars) {
          const dx = ai.group.position.x - camera.position.x;
          const dz = ai.group.position.z - camera.position.z;
          const d2 = dx * dx + dz * dz;
          ai.group.visible = topView || d2 < NEO_CPU_VIEW_DISTANCE ** 2;
          if (!ai.group.visible) continue;
          const proxy = ai.neoProxy || (ai.neoProxy = makeNeoCarProxy(ai));
          const far = !topView && d2 > NEO_CPU_DETAIL_DISTANCE ** 2;
          proxy.box.visible = far;
          proxy.body.visible = !far;
        }
      }
      route66Desert?.update(camera, topView);
      if (gunmaAtmosphere) {
        gunmaCourse.mistTime.value += dt;
        gunmaCanopy?.update(dt, weatherDuskLevel());
        gunmaAtmosphere.update(dt, camera, gunmaCourse.mistColor, topView || (COURSE_KEY === 'gunma' && cam.dist > 150));   // ぐんまー: 大きく引いたら雲海・モヤを消す(地図全体が見えるように)
        if (moorScenery) { moorScenery.visible = !topView; moorScenery.userData.update(camera.position.x, camera.position.z); moorGrass.update(dt, camera, topView, nightMode); }
        if (gunmaRoadsideForest) {
          gunmaRoadsideForest.visible = !topView;
          // Distant mountains move with the camera, so they do not jump at the seam.
          gunmaRoadsideForest.userData.farRing?.position.set(
            camera.position.x - gunmaRoadsideForest.userData.farCenter.x, 0,
            camera.position.z - gunmaRoadsideForest.userData.farCenter.z);
        }
      }
      moorFog?.update(dt, camera, gunmaCourse?.mistColor, topView);
      if (lakeLight) {
        const dusk = weatherDuskLevel();
        gunmaCanopy.update(dt, dusk);
        lakeLight(dusk);
      }
      tougeReal?.update(camera, nightMode); lakeForest?.update(camera, nightMode);
      gunmaCourse?.updateTufts?.(camera.position.x, camera.position.z, tougeReal && nightMode ? 80 : 130, tougeReal ? nightMode ? 110 : 160 : 260);   // 赤城山・榛名山: 草の株はカメラの近くだけ
      if (OSAKA_COURSE) for (const ai of aiCars) if (ai.group && !ai.group.userData.farProxyDone) { ai.group.userData.farProxyDone = 1; addFarProxy(ai.group); }   // 阪神高速のライバル車も、遠くは簡単な形(利用者の指示)
      if (farProxies.length) updateFarProxies();   // ライバル車: 遠くは簡単な形
      powder?.update(dt);
      if (renderReal && !topView) renderReal();
      else if (!sharpCar) renderer.render(scene, camera);
      if (!renderReal || topView) filterVideo8?.();
      if(!pedestrian?.active)renderMirror(); else cutBarForMirror(false);
      drawMiniMap();
    } catch (err) {
      // 1フレームの例外でrequestAnimationFrameの連鎖が止まって完全フリーズする
      // 事態を避けるため、ログに残しつつ次フレームへ継続する。
      console.error(err);
    }
    requestAnimationFrame(tick);
  }

  init().catch((err) => {
    const localHint = location.protocol === 'file:'
      ? '<br>ダウンロード版は <code>PLAY_VOX_DRIVE.bat</code> から起動してください。'
      : '';
    window.__loading.fail('読み込みに失敗しました。' + localHint + '<br><small>' + err.message + '</small>');
    console.error(err);
  });
})();
