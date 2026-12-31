import {bridgeRails} from './wakkanai-bridge-rails.js?v=1';
import {paintCrossings,trafficLights} from './wakkanai-crossings.js?v=20261229-round1';
import {curbs} from './wakkanai-curbs.js?v=21';
import { dropDeadEnds } from './wakkanai-deadends.js?v=1';
import { roundCorners, moveJoints } from './wakkanai-round.js?v=3';
import { cornerWalks, cornerLawns, onCornerWalk, cornerPaving, nearCorner, WALK_RISE, bendQuayRoad, bendOffset } from './wakkanai-corner-walks.js?v=11';
import { localTraffic } from './wakkanai-traffic.js?v=20261224-north';
import { ROOF, skyLighting } from './wakkanai-palette.js';
import { neighbourhoods, roadside, asphaltGrain, plainShops } from './wakkanai-streets.js?v=37';
import { parcelPainter, lotFinish, parkingFinish, plotWalls } from './wakkanai-lots.js?v=20261231-hedge1';
import { minato } from './wakkanai-minato.js?v=level4';
import { soyaLine, railCorridor } from './wakkanai-rail.js?v=20261224-minami1';
import { people } from './wakkanai-people.js?v=20261224-local1';
import { parkedCars } from './wakkanai-parking.js?v=11';
import { hillCarParks, hillBuildings, hillBrown, gradeHillSites, extendHillLanes, isHillLane } from './wakkanai-hill-sites.js?v=20261224-sbend1';
import { roadsideLandmarks, retailStrip, isShop, shopPaving, lotStrips, drawnHouses, ramenLot } from './wakkanai-shops.js?v=20261231-hedge1';
import { hospital, hospitalOutlines } from './wakkanai-hospital.js?v=5';
import { prepareStation, addStation, addStationRailings, stationOutlines } from './wakkanai-station.js?v=9';
import { concreteShore, quayConcrete } from './wakkanai-shore.js?v=1';
import { wakkanaiRange } from './wakkanai-range.js?v=3';
import { vendingMachine, vendingGrass, glowAt } from './wakkanai-vending.js?v=6';
import { grassTufts } from './wakkanai-tufts.js?v=1';
import { groves } from './wakkanai-groves.js?v=26';
import { loadArt } from './tree-art.js?v=5';
import { roadVerge } from './wakkanai-verge.js?v=3';
import { cornerLot, onCornerLot, onClosedCorner, nearCornerLot, outsideClosed, bendCemeteryRoad, linkCemeteryPath, pathJoints } from './wakkanai-cemetery-corner.js?v=1';
import { crematoriumActivity } from './wakkanai-crematorium.js?v=2';
import { oilDepot, depotPlot, depotPaving } from './wakkanai-tanks.js?v=3';
import { fixHarbour, port as fishingPort } from './wakkanai-port.js?v=3';
import { villa } from './wakkanai-villa.js?v=1';
import { mansion, gradeMansion, endMansionRoad, moveMansionHouses, mansionParking, mansionLawn, mansionPlace } from './wakkanai-mansion.js?v=7';
import { airport, airportHouses, airportPaving, airportSlab, airportPlaces } from './wakkanai-airport.js?v=4';
import { baseFence, gatePaving } from './wakkanai-fence.js?v=3';
import { hillRoads, gradeHillRoads, addHillRoads, hillRoadCells, isHillTrack, smoothSlopes } from './wakkanai-hillroads.js?v=1';
import { radarBase, radarRoads, radarHouses, radarPaving, radarGround, radarPlot } from './wakkanai-radar.js?v=1';
import { noshappu, noshappuPlot, noshappuHouses, noshappuPaving, noshappuPlaces, noshappuLots, drainPond } from './wakkanai-noshappu.js?v=4';
import { shrine, shrinePlace, shrinePlot, shrineClear } from './wakkanai-shrine.js?v=4';
import * as T from '../lib/three.module.js';

// Origin 141.73E, 45.4N. East = +x, south = +z. Stored coordinates in decimetres.
// 山際から reach m 以内か(木の種類は 20 m: 利用者の指示)。山 = 標高 20 m を超え、ひと続きで 0.5 平方 km 以上の所(町の中の小さな丘は数えない)
function hillsideOf(h) {
  const W = 1201, far = new Uint16Array(h.length).fill(65535), seen = new Uint8Array(h.length), stack = [];
  for (let s = 0; s < h.length; s++) {
    if (seen[s] || !(h[s] > 20)) continue; const list = [s]; seen[s] = 1; stack.push(s);
    while (stack.length) { const k = stack.pop(); for (const n of [k - 1, k + 1, k - W, k + W]) if (n >= 0 && n < h.length && !seen[n] && h[n] > 20) { seen[n] = 1; stack.push(n); list.push(n); } }
    if (list.length >= 2000) for (const k of list) far[k] = 0;
  }
  // ますごとの、山までの距離(1 ます = 10)
  for (const [from, to, d] of [[0, h.length, 1], [h.length - 1, -1, -1]]) for (let k = from; k !== to; k += d) for (const [n, c] of [[k - d, 10], [k - d * W, 10], [k - d * (W + 1), 14], [k - d * (W - 1), 14]]) if (n >= 0 && n < h.length && far[n] + c < far[k]) far[k] = far[n] + c;
  return (x, z, reach = 20) => far[Math.round(x / 16 + 600) + W * Math.round(z / 16 + 400)] * 1.6 < reach;
}
async function unpack(url) {
  const res = await fetch(url);
  if (!res.ok) throw Error(url + ' ' + res.status);
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
const hillAisle=[[1678.25,78.5],[1671.25,77.5],[1667.75,62],[1668,10],[1677.25,11.5],[1677.75,70]];   // 丘の駐車場の真ん中(舗装だけ。車は置かない)
const boundary = [
  [-9500, -6000],
  [6680, -6000],
  [6960, -2360],
  [8420, 620],
  [8050, 1570],
  [-350, 5230],
  [-9500, 4180],
];
function inside(x, z, polygon = boundary) {
  let ok = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i],
      [c, d] = polygon[j];
    if (b > z !== d > z && x < a + ((z - b) * (c - a)) / (d - b)) ok = !ok;
  }
  return ok;
}
// 道の下のますを、道(横に平ら)と土手に分ける。戻り値: ます → 三角形 [[ます内 x, z, 高さ] x3](slope: 土手)
function levelRoad(h){
  const at=(x,z)=>x/16+600+(z/16+400)*1201,W=-4432,E=-4416;
  // The survey grid averages the embankment into the short underpass.
  for(const [z,y] of [[-640,8.25],[-624,7.85]]){h[at(W,z)]=y;h[at(E,z)]=3.85;h[at(E+16,z)]=4.35}
  h[at(E,-608)]=7.4;
  const y=(x,z)=>h[at(x,z)],edge={[-640]:-4422.6,[-624]:-4422.8};   // edge: 土手の上のへり(歩道のすぐ外)
  const cells=new Map();
  for(const z of [-656,-640,-624]){
    const v=z+16,n=y(W,z),s=y(W,v),nw=[0,0,n],sw=[0,16,s],ne=[16,0,y(E,z)],se=[16,16,y(E,v)],a=edge[z]&&[edge[z]-W,0,n],b=edge[v]&&[edge[v]-W,16,s];
    const road=a&&b?[[nw,sw,b],[nw,b,a]]:b?[[nw,sw,b],[nw,b,ne]]:[[nw,sw,a],[sw,se,a]],bank=a&&b?[[a,b,se],[a,se,ne]]:b?[[ne,b,se]]:[[a,se,ne]];
    for(const f of bank)f.slope=true;
    for(const f of [...road,...bank])if((f[1][1]-f[0][1])*(f[2][0]-f[0][0])<(f[1][0]-f[0][0])*(f[2][1]-f[0][1]))f.reverse();   // 面を上向きに
    cells.set(at(W,z),[...road,...bank]);
  }
  return cells;
}
// Cut the former large building site down to the southern access road.
// Edit the DEM shared by the roads, visible ground and wheel contacts.
function gradeAccessLot(h,water){
  const ring=[[-3310,1069.5],[-3259,1142.25],[-3166.5,1095.25],
    [-3147.75,1065],[-3144.75,1062],[-3197,984.5]];
  const bankNodes=new Set();
  for(const [k] of water.banks){
    const x=(k%1201-600)*16,z=(Math.floor(k/1201)-400)*16;
    if(x<-3392||x>-3072||z<896||z>1232)continue;
    for(const delta of [0,1,1201,1202])bankNodes.add(k+delta);
  }
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  for(let z=912;z<=1216;z+=16)for(let x=-3376;x<=-3088;x+=16){
    const k=x/16+600+(z/16+400)*1201;
    if(bankNodes.has(k))continue;
    let distance=Infinity;
    for(let i=0;i<ring.length;i++){
      const [u,v]=ring[i],[a,b]=ring[(i+1)%ring.length];
      const dx=a-u,dz=b-v;
      const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)));
      distance=Math.min(distance,Math.hypot(x-u-t*dx,z-v-t*dz));
    }
    if(inside(x,z,ring))distance=0;
    // Blend the hillside beyond the last supporting grid row. Keep the
    // through street to the east and taper the connecting driveway into it.
    const approach=16+32*smooth((1056-z)/48);
    const weight=(1-smooth((distance-16)/44))*smooth((-3120-x)/approach);
    h[k]+=(5.1-h[k])*weight;
  }
}

const komadoriWings=[
  [[-3169.75,1011],[-3206.75,1032.25],[-3215.25,1018.75],[-3178.5,1000]],
  [[-3197.75,1034],[-3300,1087.5],[-3282,1121.5],[-3266.25,1112.75],
   [-3277.25,1090.25],[-3191.75,1045.75],[-3190.75,1045.25]],
  [[-3199.25,1054.75],[-3184.25,1081.75],[-3200.25,1090.25],
   [-3204,1080.5],[-3227,1091.75],[-3235.25,1075.5]]
];
const komadoriLot=[[-3193,1030],[-3196.25,1032.75],[-3185.75,1049],[-3185.75,1051.75],
  [-3187.75,1056],[-3188,1060.75],[-3180,1076.25],[-3176.25,1075.75],
  [-3170.25,1074.5],[-3139,1051.75],[-3167.25,1013.25]];

function komadoriRoads(roads){
  const loop=roads.find(r=>r[3]===-31241&&r[4]===10116&&r.at(-2)===-31237&&r.at(-1)===10296);
  if(loop){
    // Retain both approaches, stopping just inside the new parking perimeter.
    const exit=loop.indexOf(-31385.6,3),entry=loop.indexOf(-31676.5,3);
    if(entry>0&&exit>entry){
      const tail=[...loop.slice(0,3),-31418,10520,...loop.slice(exit)];
      loop.splice(entry+2,loop.length,-31688,10177);
      roads.push(tail);
    }
  }
  const north=roads.find(r=>r[3]===-31268&&r[4]===10746&&r.at(-2)===-31332&&r.at(-1)===12339);
  const south=roads.find(r=>r[3]===-31635&&r[4]===12950&&r.at(-2)===-31487&&r.at(-1)===12792);
  if(north&&south){
    north.push(-31341,12401,-31358,12488,-31385,12600,-31399,12643,
      -31419,12684,-31460,12759,-31487,12792,south[3],south[4]);
    roads.splice(roads.indexOf(south),1);
  }
}

function komadoriHospital(root,height){
  const base=height(-3234,1078),windows=[];
  const white=new T.MeshLambertMaterial({color:0xe4e4e0});
  const grey=new T.MeshLambertMaterial({color:0x777e82});
  const edges=[];
  for(const ring of komadoriWings){
    const points=ring.map(([x,z])=>new T.Vector2(x+3234,z-1078));
    const shape=new T.Shape(points);
    for(const [material,top,depth] of [[white,7.4,9],[grey,7.65,.26]]){
      const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
      const m=new T.Mesh(g,material);
      m.rotation.x=Math.PI/2;m.position.set(-3234,base+top,1078);
      root.add(m);
    }
    for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length],dx=u-x,dz=v-z;
      const len=Math.hypot(dx,dz),count=Math.floor(len/3.8);
      edges.push([x,z,dx,dz,len*len]);
      for(let j=0;j<count;j++)for(const y of [1.98,5.48]){
        const t=(j+.5)/count;
        windows.push([x+dx*t,base+y,z+dz*t,-Math.atan2(dz,dx)]);
      }
    }
  }
  const batch=new T.InstancedMesh(new T.BoxGeometry(2.32,1.52,.16),
    new T.MeshLambertMaterial({color:0x55626b}),windows.length);
  const obj=new T.Object3D();
  windows.forEach(([x,y,z,a],i)=>{
    obj.position.set(x,y,z);obj.rotation.y=a;obj.updateMatrix();
    batch.setMatrixAt(i,obj.matrix);
  });
  root.add(batch);
  return (x,z,r=0)=>{
    if(x<-3300-r||x>-3169+r||z<1000-r||z>1122+r)return false;
    return komadoriWings.some(ring=>inside(x,z,ring))||edges.some(([u,v,dx,dz,len2])=>{
      const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/len2));
      return (x-u-t*dx)**2+(z-v-t*dz)**2<=r*r;
    });
  };
}

export async function buildWakkanai(root, config, lights) {
  const lightSky = lights && skyLighting(lights);
  const start = performance.now();
  const [raw, [roads, houses], island, quay, tracks, water, cover, woodland, ford, parkArt, rowanArt, rowanArt2, newRoads] = await Promise.all([
    unpack(config.surfaceData),
    unpack(config.cityData + '?v=4'),
    unpack('map/wakkanai-rishiri.bin').catch((err) => {
      console.warn('Rishiri terrain unavailable', err);
      return null;
    }),
    unpack('map/wakkanai-quay.bin?v=2'),
    fetch('map/wakkanai-rail.json').then(res => res.json()),
    unpack('map/wakkanai-water.bin?v=4'),
    unpack('map/wakkanai-cover.bin'),
    unpack('map/wakkanai-trees.bin?v=1').catch(err => {
      console.warn('Tree survey unavailable', err);
      return [];
    }),
    shallows('map/wakkanai-ford.bin?v=1'),
    loadArt('picture/akagi/trees.webp?v=11'),
    loadArt('picture/wakkanai/rowans.webp?v=7'),
    loadArt('picture/wakkanai/rowans-b.webp?v=3'),
    hillRoads(),
  ]);
  const rishiri = island && distantIsland(root, ...island, cover.sea);
  fixHarbour(quay);   // 恵山泊漁港: 岸壁と堤防を衛星写真の位置に(公園のすみの埋め立ても含む)
  const h = Float32Array.from(raw, (x) => x / 10);
  drainPond(water,h);
  water.cells.forEach((k, i) => { h[k] = water.levels[i] / 10; });
  // 川ぎわの空き地(黄緑の塗り、2026-12-31): 範囲に食い込んでいた入り江を陸に
  for(const [x,y] of [[-1440,1.15],[-1424,1.15],[-1408,1.2],[-1392,1.25]])h[x/16+600+1201*(432/16+400)]=y;
  const cut = new Uint8Array(h.length);
  for (const k of quay.cells) cut[k] = 1;
  quay.edits.forEach((k, i) => {
    h[k] = quay.levels[i] / 10;
  });
  gradeHillSites(h);
  gradeMansion(h);
  gradeAccessLot(h,water);
  gradeHillRoads(h,newRoads);
  komadoriRoads(roads);
  // Replace the old block and its narrow outbuilding without reseeding neighbours.
  for(const house of houses)if((house[0]===-25387&&house[1]===10422)||
      (house[0]===-25259&&house[1]===9769))house[2]=0;
  for(const house of houses)if(house[0]===-25091&&house[1]===16366)house[2]=0;
  for(const house of houses)if(house[0]===-41171&&house[1]===4094)house[2]=0;
  // Clear the former single footprint, keeping its height RNG slot.
  for(const house of houses)if(house[0]===-8965&&house[1]===12288)house[2]=0;
  houses.push(...whiteBlocks,...dcmBlocks,...schoolBlocks);
  // Zero width also clears the parcel tint and collision, retaining the RNG slot.
  for(const house of houses)if(house[0]===-32347&&house[1]===10785)house[2]=0;
  for(const house of houses)if(house[0]===-17726&&house[1]===7414)house[2]=0;
  extendHillLanes(roads);
  endMansionRoad(roads);
  radarRoads(roads);   // 稚内分屯地の構内の道
  // 大河原侯爵別邸: もとの場所の駐車場をなくし、移った先の駐車場と小さい家 2 軒を置く
  moveMansionHouses(houses);
  {const i=cover.parking.findIndex(p=>p[0][0]===-4658.1&&p[0][1]===-1367.8);if(i>=0)cover.parking[i]=mansionParking;}
  // 丘の駐車場(1673,45): 中まで入っていた道は入口で終わりにして、赤い線の中は駐車場の舗装 1 枚にする
  {
    const road=roads.find(r=>r[0]===40&&r[3]===16910&&r[4]===1190&&r.at(-1)===165),lot=cover.parking.find(p=>p[0][0]===1686.4&&p[0][1]===77.8);
    if(road&&lot){road.length=5;road.push(16766.5,782);lot.splice(1,0,[1678.12,76.48],[1678.25,78.5],[1671.25,77.5],[1670.75,75.3]);}
  }
  cover.parking=noshappuLots(cover.parking);
  bendQuayRoad(roads);
  bendCemeteryRoad(roads);
  moveJoints(roads);
  dropDeadEnds(roads);
  addHillRoads(roads,newRoads);   // 丘を下る新しい道 2 本
  // Pull this corner building back from the pavement. The centre is chosen so
  // its brick colour, picked from the coordinates, stays the same.
  for(const house of houses)if(house[0]===-40986&&house[1]===-16641)house.splice(0,4,-41002,-16636,144,165);
  // Clear the three harbour work areas before deriving kerbs, routes and parking.
  const harbourPads=[
    [[-3590.5,-1746.75],[-3625.5,-1758],[-3635.5,-1754],[-3633.75,-1725.25],[-3591,-1719]],
    [[-3768.75,-1737.75],[-3768.75,-1675],[-3701.5,-1663.5],[-3640.75,-1652.75],
     [-3611.25,-1678.75],[-3607.5,-1713.75],[-3707.75,-1731]],
    [[-3764,-1784.75],[-3781,-1787.75],[-3786.25,-1797.25],[-3785.5,-1823.5],
     [-3755.25,-1819.75],[-3754.5,-1792.75]]
  ];
  const onPad=(x,z)=>x>=-3787&&x<=-3590&&z>=-1824&&z<=-1652&&harbourPads.some(p=>inside(x,z,p));
  // Identify complete service spurs by their surveyed endpoints in decimetres.
  const spurs=new Set(['-36999,-16592,-36570,-16521','-37121,-16615,-37098,-16753',
    '-37559,-17242,-37722,-17310','-37623,-18097,-37718,-17820','-36014,-17101,-36172,-17507']);
  for(let i=roads.length-1;i>=0;i--){
    const r=roads[i];
    if(!r[1]&&spurs.has([r[3],r[4],r.at(-2),r.at(-1)].join(',')))roads.splice(i,1);
  }
  const ferrySite=(x,z)=>x>=-3875&&x<=-3599&&z>=-1780&&z<=-1647&&
    (inside(x,z,siloYard)||inside(x,z,ferryLot)||inside(x,z,vacantQuay)||inside(x,z,shedLot));
  // Extend the existing decimetre centrelines, sharing their end cross-sections.
  for(const road of roads){
    if(road[3]===-39201&&road[4]===-18083)
      road.splice(3,2,-38065,-17874,-39174,-18069.8,-39190,-18072.5,-39205,-18045);
    if(road[3]===-36020&&road[4]===-17067)
      road.push(-35955,-17452.5,-35975,-17477.5,-36005,-17507.5,-37718,-17820);
  }
  for(const house of houses){
    const x=house[0]/10,z=house[1]/10;
    if(onPad(x,z)||ferrySite(x,z))house[2]=0;
  }
  cover.parking=cover.parking.filter(lot=>!lot.some(([x,z])=>onPad(x,z)||ferrySite(x,z)));
  // Clear only the surveyed parcel beside Route 40. Keep the paved lot.
  const openParcel=[[-398.25,3339.75],[-380.75,3315],[-342.25,3249],[-388.25,3147.5],[-552,3213.75],[-562,3247.5],[-474,3254.25],[-461.25,3264]];
  for(const house of houses){
    const x=house[0]/10,z=house[1]/10;
    if(x>=-562&&x<=-342&&z>=3147&&z<=3340&&inside(x,z,openParcel))house[2]=0;
  }
  for(let i=roads.length-1;i>=0;i--){
    const r=roads[i];
    if(r[0]!==60||r[1]!==0)continue;
    // The short outside stub lies within the mouth of the adjoining road.
    if(r[3]===-3938&&r[4]===33356&&r.at(-2)===-3949&&r.at(-1)===32912)roads.splice(i,1);
    // End at the new parking frontage, in decimetres.
    else if(r[3]===-4652&&r[4]===32557&&r.at(-2)===-4982&&r.at(-1)===33042){
      r[3]=-4682.5045;r[4]=32600.7693;
    }
  }
  cover.parking=cover.parking.filter(p=>p[0][0]!==-486.8||p[0][1]!==3241.4);
  // Two 5.5 m ways start at the same bend. Share the miter at the join.
  const bendArms=roads.filter(r=>r[0]===55&&r[1]===0&&r[3]===-29045&&r[4]===10279);
  const northArm=bendArms.find(r=>r[5]===-29115&&r[6]===9380);
  const southArm=bendArms.find(r=>r[5]===-29097.6&&r[6]===10374.4);
  if(northArm&&southArm){
    for(let i=5;i<northArm.length;i+=2)southArm.splice(3,0,northArm[i],northArm[i+1]);
    roads.splice(roads.indexOf(northArm),1);
  }
  for(const h of houses)if(h[0]===-36740&&h[1]===2003)h[2]=0;
  const paths=extractPaths(roads);
  linkCemeteryPath(paths);
  // Suppress the original tower footprint without shifting the town height RNG.
  for(const house of houses)if(house[0]===-52067&&house[1]===-18722)house[2]=0;
  // Drawn clearance south of the SAIJO store: no buildings inside.
  const cleared=[[-2981.75,376],[-2969.5,328.25],[-3038.5,304.75],[-3070.25,349]];
  for(const house of houses)if(house[0]>-30710&&house[0]<-29690&&house[1]>3040&&house[1]<3770&&
    inside(house[0]/10,house[1]/10,cleared))house[2]=0;
  // 声問の浜: 指定された囲みの中の家をなくす(敷地の舗装もいっしょに消える)。
  for(const house of houses)if(house[0]===12771&&house[1]===-13956)house[2]=0;
  // 国道沿いの給油所の裏の4階建てをなくす(利用者の指示)
  for(const house of houses)if(house[0]===-18871&&house[1]===14227)house[2]=0;
  // 川ぎわの空き地(黄緑の塗り、2026-12-31): 中の建物 4 つをなくし、ただの陸地に
  for(const house of houses)if([-14530,-14360,-14042,-13934].includes(house[0])&&[4679,4383,4524,4377].includes(house[1]))house[2]=0;
  // その向かい: 赤い線の長方形に赤茶の3階建て(wakkanai-shops.js の buildTwinTowerBlock)。範囲に入る小さい建物2つはなくす
  for(const house of houses){
    if(house[0]===-17926&&house[1]===14384)house.splice(0,4,-17920,14342,444,199);
    if((house[0]===-17873&&house[1]===14192)||(house[0]===-17839&&house[1]===14282))house[2]=0;
  }
  // 北洋ふ頭の油槽所: 四角い家で代用していたタンクと小屋をなくし、wakkanai-tanks.js で作る
  for(const house of houses)if(house[0]>-37370&&house[0]<-34880&&house[1]>-10490&&house[1]<-9480&&
    inside(house[0]/10,house[1]/10,depotPlot))house[2]=0;
  // 稚内空港: 四角い家で代用していた建物をなくし、wakkanai-airport.js で作る
  for(const house of houses)if(airportHouses.has(house[0]+','+house[1]))house[2]=0;
  // 稚内分屯地: 四角い家で代用していたドームと塔をなくし、wakkanai-radar.js で作る
  for(const house of houses)if(radarHouses.has(house[0]+','+house[1]))house[2]=0;
  // ノシャップ岬: 四角い家で代用していた店・食堂・トイレ・水族館などをなくし、wakkanai-noshappu.js で作る
  for(const house of houses)if(noshappuHouses.has(house[0]+','+house[1]))house[2]=0;
  // 坂ノ下神社: 四角い家で代用していた社殿をなくし、wakkanai-shrine.js で作る
  for(const house of houses)if(house[0]===-57725&&house[1]===26262)house[2]=0;
  // Drawn clearance on the eastern hills: one long building.
  const hillPlot=[[-942,1839.75],[-851.5,1817],[-735.5,1848.5],[-739.75,1934.5],[-886,2000.5],[-991,1979.25],[-1003.75,1882.25],[-968.25,1833.5]];
  for(const house of houses)if(house[0]>-10040&&house[0]<-7350&&house[1]>18170&&house[1]<20010&&
    inside(house[0]/10,house[1]/10,hillPlot))house[2]=0;
  houses.push(...hillBuildings);
  prepareStation(roads, h);
  let seed = 23452;
  const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
  // 水色の指定の道: 立体交差の下の低い地面へ傾いていた道を、横に平らにする。歩道の外から低い地面までは土手
  const levelled=levelRoad(h);hillRoadCells(levelled,newRoads);
  // Same diagonal as the terrain index buffer. Vertical suspension rays are O(1).
  function heightAt(x, z, normal) {
    const u = Math.min(1199.999, Math.max(0, x / 16 + 600)),
      v = Math.min(799.999, Math.max(0, z / 16 + 400));
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = i + j * 1201;
    const bank = levelled.get(k);
    if (bank) for (const f of bank) {
      const [[ax,az,ay],[bx,bz,by],[cx,cz,cy]] = f, px = a*16-ax, pz = b*16-az, det = (bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      const p = (px*(cz-az)-pz*(cx-ax))/det, q = (pz*(bx-ax)-px*(bz-az))/det;
      if (p < -1e-6 || q < -1e-6 || p+q > 1.000001) continue;
      if (normal) normal.set(((bz-az)*(cy-ay)-(by-ay)*(cz-az))/det, 1, ((by-ay)*(cx-ax)-(bx-ax)*(cy-ay))/det).normalize();
      return ay+p*(by-ay)+q*(cy-ay);
    }
    const upper = a + b > 1,
      y = upper ? h[k + 1202] : h[k];
    const dx = upper ? y - h[k + 1201] : h[k + 1] - y,
      dz = upper ? y - h[k + 1] : h[k + 1201] - y;
    if (normal) normal.set(-dx, 16, -dz).normalize();
    return upper ? y + (a - 1) * dx + (b - 1) * dz : y + a * dx + b * dz;
  }
  heightAt.folds = poly => {
    let x=0,z=0;for(const p of poly){x+=p[0]/poly.length;z+=p[1]/poly.length}
    const i=Math.floor(x/16),j=Math.floor(z/16),list=levelled.get(i+600+(j+400)*1201);
    return list&&list.map(f=>{
      let part=poly;
      for(let e=0;e<3&&part.length;e++){
        const [a,b]=f[e],[c,d]=f[(e+1)%3],[u,v]=f[(e+2)%3],s=Math.sign((c-a)*(v-b)-(d-b)*(u-a)),side=([p,q])=>s*((c-a)*(q-j*16-b)-(d-b)*(p-i*16-a)),next=[];
        part.forEach((p,n)=>{const q=part[(n+1)%part.length],m=side(p),o=side(q);if(m>=-1e-6)next.push(p);if(m*o<0&&Math.abs(m)>1e-6&&Math.abs(o)>1e-6){const t=m/(m-o);next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])}});
        part=next;
      }
      return part;
    }).filter(p=>p.length>2);
  };
  // At a bank the wheel rays use the same triangles as the visible slope.
  // Roads, bridges and buildings retain the survey grid as their reference.
  trimRiverMouth(water);
  const banks = new Map(water.banks.map(([k, xyz, faces]) => [k, { xyz, faces }]));
  for (const [k, list] of levelled) banks.set(k, { xyz: list.flatMap(f => f.flatMap(([u,v]) => [u*100, v*100, null])), faces: list.flatMap((_, i) => [i*3, i*3+1, i*3+2]), slope: list.map(f => f.slope) });
  function bankHeight(x, z, normal) {
    const i = Math.floor(x / 16), j = Math.floor(z / 16);
    const cell = banks.get(i + 600 + (j + 400) * 1201);
    if (cell?.slope) return heightAt(x, z, normal);
    if (cell?.faces) {
      const { xyz, faces } = cell;
      const u = x - i * 16, v = z - j * 16;
      for (let t = 0; t < faces.length; t += 3) {
        const a = 3 * faces[t], b = 3 * faces[t+1], c = 3 * faces[t+2];
        const bx = xyz[b]-xyz[a], bz = xyz[b+1]-xyz[a+1];
        const cx = xyz[c]-xyz[a], cz = xyz[c+1]-xyz[a+1];
        const dx = u-xyz[a], dz = v-xyz[a+1];
        const det = bx*cz-bz*cx;
        const p = (dx*cz-dz*cx)/det, q = (dz*bx-dx*bz)/det;
        if (p < -1e-7 || q < -1e-7 || p+q > 1.0000001) continue;
        const by = xyz[b+2]-xyz[a+2], cy = xyz[c+2]-xyz[a+2];
        if (normal) normal.set((bz*cy-by*cz)/det, 1, (by*cx-bx*cy)/det).normalize();
        return xyz[a+2]+p*by+q*cy;
      }
    }
    if (cell) {
      const level = wet(x, z, true);
      if (level !== false) {
        if (normal) normal.set(0,1,0);
        return level;
      }
    }
    return heightAt(x, z, normal);
  }
  const floor = new T.Mesh(
    new T.BoxGeometry(19200, 220, 12800).translate(0, 106, 0),
    new T.MeshBasicMaterial({ visible: false, name: 'M06_Steel_Smoke' }),
  );
  floor.raycast = ({ ray, near, far }, hits) => {
    if (ray.direction.y > -0.99999) return;
    const { x, y, z } = ray.origin,
      normal = new T.Vector3(),
      level = driveHeight(x, z, normal) + 0.025;
    if (y - level >= near && y - level <= far)
      hits.push({ distance: y - level, point: new T.Vector3(x, level, z), face: { normal }, object: floor });
  };
  root.add(floor);
  function mesh(geo, mat, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(geo, mat);
    obj.position.set(x, y, z);
    root.add(obj);
    return obj;
  }
  const terrainTiles=[],boundMeshes=[];
  const view=new T.Frustum(),projection=new T.Matrix4();
  const bridge = minato(mesh,roads,h,bankHeight,asphaltGrain());
  const ground = new T.MeshLambertMaterial({ vertexColors: true });
  const woods=lights?.tapeTown ? hillCover(hillRelief(h)) : null;
  woods?.shade(ground);
  const shore=concreteShore(inside);
  let shoreGround;
  const shadeHouses = houses.filter(house => !hillBuildings.includes(house)).filter(([x,z,w]) => w && !isShop(x,z) &&
    !(x === -41500 && z === -18892) && !(x === -44298 && z === -14656) &&
    !(x === -44496 && z === -15014) && !(x === -40947 && z === -18694));
  const yardMaterial=parcelPainter(shadeHouses,roads);
  // The coarse inferred pavement mask also picks up bare soil and
  // shadows. Only draw roads, surveyed lots and oriented building plots.
  const urban = new Uint8Array(h.length);
  for (const [x, z, w] of houses) {
    if (!w) continue;
    const k = Math.round(x / 160 + 600) + 1201 * Math.round(z / 160 + 400);
    for (let j = -1; j <= 1; j++) urban.fill(1, k + j * 1201 - 1, k + j * 1201 + 2);
  }
  const paved = new Uint8Array(h.length);
  for (const k of quay.paved) paved[k] = 1;
  // Harbour yards use the existing quay colour on the 16 m terrain grid.
  // Keep the original paved mask for traffic, parking and scenery placement.
  const apronNodes=new Set();
  const aprons=[vacantQuay,shedLot,...harbourPads,
    [[-3384,-474.5],[-3029,-477.75],[-3033,-739.5],[-3286,-738.75]],
    // Follow the frontage once, omitting the retraced closing stroke.
    [[-2799.5,-479],[-2748.5,-477],[-2623.25,-472.25],[-2574,-471.75],[-2606,-579],[-2780.5,-573]],
    [[-2330.5,-305],[-2228,-304.5],[-2228,-440.5],[-2144.5,-440.25],[-2144.75,-589.5],[-2333.75,-585.5]],
    [[-3936.5,-1602.75],[-3769.75,-1576],[-3746.5,-1614.75],[-3638.75,-1576.5],[-3623.25,-1590.75],
     [-3493.25,-1576.5],[-3459.25,-1715.5],[-3590.75,-1740],[-3592,-1760],[-3740.5,-1781.75],
     [-3759.5,-1831.25],[-3913.75,-1839.5],[-3935.5,-1702.25],[-3975,-1685],[-3973.25,-1622.5],[-3931.5,-1625]]
  ];
  for(const ring of aprons){
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    for(let j=Math.ceil(Math.min(...zs)/16);j<=Math.max(...zs)/16;j++)
      for(let i=Math.ceil(Math.min(...xs)/16);i<=Math.max(...xs)/16;i++){
        const k=i+600+(j+400)*1201;
        if(h[k]>0 && inside(i*16,j*16,ring))apronNodes.add(k);
      }
  }
  // Low four bits encode canopy density. Flags mark river margins and natural beaches.
  const bankColor = new T.Color(0x50763e).toArray();
  const forest = new T.Color(0x254e39), canopy = new T.Color(0x123726);
  const color = new T.Color();
  const developed=k=>urban[k]&&(cover.ground[k]&15)/15<.48&&!(cover.ground[k]&16);
  function surfaceColor(k, x, z) {
    const mask = cover.ground[k], density = (mask & 15) / 15;
    if (paved[k]) return color.set(0x75797b);
    if (developed(k)) return color.set(0x858880);
    const bank = mask & 16;
    color.set(bank ? 0x62844c : mask & 32 ? 0xb7ad8d : 0x799357);
    color.lerp(forest, Math.min(1, density * 1.6));
    color.lerp(canopy, Math.max(0, (density - 0.58) / 0.42));
    return color.multiplyScalar(0.94 + 0.042 * Math.sin(x*0.027 + z*0.021) + 0.08*rand());
  }
  for (let row = 0; row < 800; row += 100)
    for (let col = 0; col < 1200; col += 100) {
      const pos = [],
        rgb = [],
        idx = [];
      const patches = [];
      let dry = false;
      for (let j = 0; j <= 100; j++)
        for (let i = 0; i <= 100; i++) {
          const k = col + i + (row + j) * 1201,
            y = h[k],
            x = (col + i - 600) * 16,
            z = (row + j - 400) * 16;
          dry ||= y > 0;
          pos.push(x, y, z);
          surfaceColor(k, x, z);
          if(apronNodes.has(k))color.set(0x75797b);
          rgb.push(color.r, color.g, color.b);
          const a = i + j * 101;
          if (i < 100 && j < 100 && !cut[k]) {
            const patch = banks.get(k);
            if (patch) {
              if (patch.faces) patches.push([x, z, a, patch]);
              continue;
            }
            // Omit submerged triangles while retaining the original shoreline diagonal.
            const edgeAbove = h[k + 1] > 0 || h[k + 1201] > 0;
            if (edgeAbove || y > 0) idx.push(a, a + 101, a + 1);
            if (edgeAbove || h[k + 1202] > 0) idx.push(a + 1, a + 101, a + 102);
          }
        }
      // Original grid vertices come first so the bank rims can interpolate
      // their colours from the same DEM diagonal without turning fields green.
      for (const [x,z,a,{xyz,faces,slope}] of patches) {
        const base = pos.length / 3;
        for (let t = 0; t < xyz.length; t += 3) {
          const u = xyz[t] / 100, v = xyz[t+1] / 100;
          xyz[t] = u;
          xyz[t+1] = v;
          const top = heightAt(x+u,z+v);
          const y = xyz[t+2] === null ? top : xyz[t+2]/100;
          xyz[t+2] = y;
          pos.push(x+u,y,z+v);
          const upper = u+v > 16;
          const p = upper ? 1-v/16 : u/16, q = upper ? 1-u/16 : v/16;
          const blend = slope ? (slope[t/9|0] ? 1 : 0) : Math.min(1, Math.max(0, (top-y)*1.25));
          for (let n = 0; n < 3; n++) {
            const offset = 3*a+n;
            const old = rgb[offset+(upper ? 306 : 0)]*(1-p-q) +
              rgb[offset+3]*p + rgb[offset+303]*q;
            rgb.push(old*(1-blend)+bankColor[n]*blend);
          }
        }
        for (const f of faces) idx.push(base+f);
      }
      if (!dry) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      smoothSlopes(geo,newRoads);
      const hasPlots = yardMaterial.tiles.has(col / 100 + row / 100 * 12);
      if(hasPlots){
        const built=new Uint8Array(2*pos.length/3);
        for(let j=0;j<=100;j++)for(let i=0;i<=100;i++){
          const k=col+i+(row+j)*1201,idx=2*(i+j*101);
          if(paved[k]||apronNodes.has(k))built[idx+1]=1;
          else if(developed(k))built[idx]=1;
        }
        geo.setAttribute('built',new T.BufferAttribute(built,2));
      }
      const land=mesh(geo, hasPlots ? yardMaterial(col, row) : ground);
      if(hasPlots)woods?.shade(land.material);
      land.renderOrder=.5;   // 建物のあとに描く(建物の裏に隠れた地面の計算をしないで済む)
      if(shore.touches(pos[0],pos[2],1600)){
        if(!hasPlots&&!shoreGround){
          shoreGround=new T.MeshLambertMaterial({ vertexColors: true });
          woods?.shade(shoreGround);
          shore.shade(shoreGround);
        }
        land.material=hasPlots?shore.shade(land.material):shoreGround;
      }
      geo.computeBoundingBox();
      boundMeshes.push(land);
      terrainTiles.push({mesh:land,geo,originX:pos[0],originZ:pos[2],full:geo.index,low:coarseLand(idx)});
    }
  if (!rishiri)
    mesh(
      new T.PlaneGeometry(42000, 42000).rotateX(-Math.PI / 2),
      new T.MeshPhongMaterial({ color: 0x337f98, shininess: 36 }),
    );
  // 96 m broadside parallel to the offshore survey line. The opaque hull
  // spans x=29..2010 and ends at row 872 in the 2048 x 1152 WebP.
  const ferryMap=new T.TextureLoader().load(new URL('../picture/wakkanai-fune.webp?v=1',import.meta.url).href);
  ferryMap.colorSpace=T.SRGBColorSpace;
  ferryMap.offset.set(29/2048,(1152-873)/1152);
  ferryMap.repeat.set(1982/2048,(873-312)/1152);
  const ferryHeight=96*(873-312)/1982;
  const ship=mesh(new T.PlaneGeometry(96,ferryHeight),
    new T.MeshLambertMaterial({map:ferryMap,side:T.DoubleSide,alphaTest:.45}),
    -3173,ferryHeight/2-1.2,-1661.25);
  ship.rotation.y=-Math.atan2(-1530.75+1782.25,-3141.75+3203.5);
  ship.name='Wakkanai offshore ferry';
  const inHarbour = buildQuay(mesh, quay, heightAt);
  const wet = inlandWater((geometry,material)=>{
    const part=mesh(geometry,material);
    geometry.computeBoundingBox();
    boundMeshes.push(part);
    return part;
  }, water, ford);
  // Preserve the existing generated building heights after removing the tree meshes.
  seed = 2369580060;
  const railDistance=railCorridor(tracks);
  const streets = buildRoads(mesh, bridge.surface, heightAt, cover.parking.filter(lot=>lot[0][0]!==-969.6||lot[0][1]!==1869.1),root,yardMaterial.tiles,railDistance,paths,shore);
  function streetHeight(x,z,normal){return bridge.height(x,z,normal)+streets.curb.lift(x,z)}
  // 浅瀬: 車は水面より少し下を走る。小川は 14 cm、湖は岸から離れるほど深く(最大 28 cm)
  const fordable=(x,z)=>ford(x,z)>=42&&wet(x,z);
  function driveHeight(x,z,normal){
    const y=streetHeight(x,z,normal),v=ford(x,z);
    if(v<42||!wet(x,z)||y>wet(x,z,true)+.4)return y;   // 水の上を渡る橋はそのまま
    return y-(v>250?.14:Math.min(.28,.03+.30*(1-v/255)));
  }
  const railway = soyaLine(root, tracks, heightAt, streets.clear,railDistance);
  const {blocked,updateHomes,namedBuildings} = buildTown(root, houses, heightAt, rand, roads);
  const {blocked:atStore,update:updateShops,places} = retailStrip(root, heightAt);
  const facilityStart=root.children.length;
  const atHospital = hospital(root, heightAt, inside);
  const inStation = addStation(root, inside), atRailing = addStationRailings(root, streetHeight);
  const atStation = (x, z, r) => inStation(x, z, r) || atRailing(x, z, r);
  const facilities=root.children.slice(facilityStart);
  landmarks(mesh, heightAt);
  const poles=new Set();
  const poleKey=(x,z)=>Math.round(x)*32768+Math.round(z);
  function recordPole(x,z){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)poles.add(poleKey(x+i,z+j));
  }
  const atWorks=wakkanaiCrematorium(mesh,heightAt);
  const cremate=crematoriumActivity(root,atWorks.flue,inside,lights?.audio);
  const windFarm=waterworksWindFarm(root,heightAt);
  const atShed=portShed(mesh,heightAt);
  const atFerry=ferryBuildings(root,heightAt);
  const atMinami=minamiStation(root,heightAt);
  const atKomadori=komadoriHospital(root,heightAt);
  const atHall=daikokuHall(mesh,heightAt);
  const atDepot=oilDepot(root,heightAt);
  const manor=mansion(root,heightAt);
  const port=airport(root,heightAt);
  const atShrine=shrine(root,heightAt);
  const cape=noshappu(root,heightAt),fence=villa(root,heightAt),boats=fishingPort(root,heightAt);
  const atDomes=radarBase(root,heightAt),atFence=baseFence(root,heightAt,roads),atRadar=(x,z,r)=>atDomes(x,z,r)||atFence(x,z,r);
  const occupied=(x,z,r) => noshappuPlot(x,z) || cape.blocked(x,z,r) || fence.blocked(x,z,r) || atDepot(x,z,r) || manor.blocked(x,z,r) || port.blocked(x,z,r) || atShrine(x,z,r) || atRadar(x,z,r) || atKomadori(x,z,r) || atMinami(x,z,r) || windFarm.blocked(x,z,r) || atWorks(x,z,r) || ferrySite(x,z) || onPad(x,z) ||
    (x>-3072&&x<-2968&&z>303&&z<378&&inside(x,z,cleared)) ||
    towerBase(x,z,r) || cemetery(x,z) || bridge.near(x,z) || blocked(x,z,r) || wet(x,z) || atStore(x,z,r) || atStation(x,z,r) ||
    atHospital(x,z,r) || railway.blocked(x,z,r) || inHarbour(x,z,r);
  const night={on:false};
  const vending=vendingMachine(root,heightAt);
  const updateTufts=grassTufts(root,heightAt,vendingGrass(),glowAt);
  streets.houses=houses;
  const updateStreets = roadside(root, streets.marked, streets.clear, bankHeight, occupied, recordPole, streets);
  for(const {mesh:land} of terrainTiles)streets.lit(land.material);   // 街灯の光は、道のまわりの地面にも
  const walls=plotWalls(root,yardMaterial.tiles,bankHeight,streets,occupied);
  function unavailable(x,z,r){
    if(!inside(x,z)||walls.blocked(x,z,r)||occupied(x,z,r)||poles.has(poleKey(x,z)))return true;
    if(railway.clear.has(Math.round(x/16+600)+1201*Math.round(z/16+400))){
      for(const {path} of tracks)for(let i=1;i<path.length;i++){
        const [a,b]=path[i-1],[u,v]=path[i],dx=u-a,dz=v-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
        if((a+dx*t-x)**2+(b+dz*t-z)**2<(2+r)**2)return true;
      }
    }
    return false;
  }
  const {blocked:atCar,update:updateParking}=parkedCars(root,bankHeight,(x,z)=>streets.clear(x,z,true)&&!unavailable(x,z,.22)&&!(x>1665&&x<1681&&z>7&&z<81&&inside(x,z,hillAisle)),cover.parking,inside,paved);
  // 木: 公園や川べりの林と、街路樹。taken: 街路樹を植えない所(建物・電柱・店の前・止めた車)
  const fronts=[...places,...namedBuildings];
  const taken=(x,z)=>{
    if(unavailable(x,z,1.1)||atCar(x,z,1.2))return true;
    for(let a=0;a<8;a++)if(poles.has(poleKey(x+Math.cos(a*.785)*2.6,z+Math.sin(a*.785)*2.6)))return true;
    return fronts.some(([,a,b,w,d,c,s])=>{   // 名前のある店や施設の前 7 m はあける
      const u=x-a,v=z-b;return Math.abs(u*c-v*s)<w+7&&Math.abs(u*s+v*c)<d+7||Math.abs(u*c+v*s)<w+7&&Math.abs(v*c-u*s)<d+7;
    });
  };
  taken.ground=streetHeight;taken.hillside=hillsideOf(h);
  // 建物がすぐ近く(4.5 m 以内)にあるか: 街路樹を小さくする
  taken.tight=(x,z)=>[1.6,2.4,3.2,4,4.5].some(r=>occupied(x,z,r));
  // 下草を生やせる所: 舗装・町の地面・砂浜・水の中でない、自然の地面
  const landNode=(x,z)=>Math.round(x/16+600)+1201*Math.round(z/16+400),pond=new Set(water.cells);
  const wild=(x,z)=>{
    if(x>-6410&&x<-6195&&z<-4310&&z>-4506&&inside(x,z,radarGround))return false;   // 分屯地の構内は刈った芝
    const k=landNode(x,z);if(!(h[k]>0)||paved[k]||apronNodes.has(k)||developed(k)||cover.ground[k]&32||yardMaterial.lawn(x,z)!==undefined||yardMaterial.site(x,z))return false;
    return ![[0,0],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]].some(([a,b])=>wet(x+a,z+b));   // 水の中と水ぎわは除く
  };
  const riverside={cells:[],has:(x,z)=>!!(cover.ground[landNode(x,z)]&16)};
  for(let k=0;k<h.length;k++)if(cover.ground[k]&16&&h[k]>0){   // 川から 40 m ほどまで
    let by=false;for(let j=-2;j<=2&&!by;j++)for(let i=-2;i<=2;i++)if(pond.has(k+i+j*1201)){by=true;break}
    const x=(k%1201-600)*16,z=(Math.floor(k/1201)-400)*16;if(by&&inside(x,z))riverside.cells.push([x,z])}
  const updateGroves=groves(root,bankHeight,inside,woodland,(x,z,r)=>blocked(x,z,r)||noshappuPlot(x,z)||fence.blocked(x,z,r+1.5)||nearCornerLot(x,z,3)||(x>-6510&&x<-5980&&z<-3988&&z>-4626&&inside(x,z,radarPlot)),{parkArt,rowanArt,rowanArt2,sun:new T.Vector3(.42,.52,.74).normalize(),streets,taken,wild,hard:(x,z)=>{const k=landNode(x,z);return !!paved[k]||apronNodes.has(k)||developed(k)},sasa:[{plot:shrinePlot,clear:shrineClear}],banks:riverside,hillside:taken.hillside,
    town:(x,z)=>[-3,0,3].some(i=>[-3,0,3].some(j=>urban[Math.round(x/16+600)+i+1201*(Math.round(z/16+400)+j)]))});
  // 道と草地のさかい目の草
  const nodeAt=(x,z)=>Math.round(x/16+600)+1201*Math.round(z/16+400);
  const lots=[...cover.parking,...depotPaving.map(p=>p[1]),...airportPaving.map(p=>p[1]),...airportSlab.map(p=>p[1]),...radarPaving.map(p=>p[1]),...gatePaving.map(p=>p[1]),...lotStrips.map(p=>p.map(([x,z],i)=>[x-(i===1||i===2?1.5:0),z]))].map(p=>[Math.min(...p.map(q=>q[0])),Math.max(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[1])),p]);
  const grassy=(x,z)=>{
    const lawn=yardMaterial.lawn(x,z);if(lawn!==undefined)return lawn;
    const k=nodeAt(x,z);if(!(h[k]>0)||paved[k]||apronNodes.has(k)||developed(k)||cover.ground[k]&32||(cover.ground[k]&15)>9)return false;
    if(yardMaterial.site(x,z)||x>-4215&&x<-4130&&z>-2002&&z<-1840)return false;
    return !lots.some(([a,b,c,d,p])=>x>=a&&x<=b&&z>=c&&z<=d&&inside(x,z,p));
  };
  const updateVerge=roadVerge(root,streets,streetHeight,(x,z)=>!onCornerWalk(x,z,.8)&&!streets.round.at(x,z)&&grassy(x,z),(x,z)=>!unavailable(x,z,.15));
  const updatePeople=people(root,streets.all.filter(r=>!isHillLane(r)),streets.clear,streetHeight,
    (x,z,r)=>atCar(x,z,r)||unavailable(x,z,r),{urban,paved,businesses:roadsideLandmarks});
  const credit = document.createElement('div');
  credit.style.cssText =
    'position:fixed;right:5px;bottom:3px;font:10px sans-serif;color:white;text-shadow:0 1px 3px black;z-index:3';
  credit.innerHTML =
    '<a style="color:inherit" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · 国土地理院 標高タイルを加工';
  document.body.append(credit);
  document.body.dataset.osmLoadMs = Math.round(performance.now() - start);
  const range=wakkanaiRange(root,{h,lake:new Set(water.cells),land:terrainTiles.map(t=>t.mesh),seas:rishiri?.userData.seas??[]});
  return {
    shadowCasters: range.casters,
    roadAxes: streets.all,
    overhead: streets.overhead,
    heightAt: driveHeight,
    fordNear: (x,z) => [[0,0],[6,0],[-6,0],[0,6],[0,-6]].some(([a,b])=>fordable(x+a,z+b)),
    nearbyPlace: placeLookup([...places,...namedBuildings]),
    traffic: localTraffic(root,bridge.routes,bankHeight,bridge.deck,bridge.links),
    setBlockFrom: bridge.setBlockFrom,
    // Independent of driving frustum, daylight and animated ocean.
    drawOverview(f,W,H) {
      const c=document.createElement('canvas');
      c.width=W;c.height=H;
      const ctx=c.getContext('2d'), img=ctx.createImageData(W,H);
      const dx=(f.x1-f.x0)/W,dz=(f.z1-f.z0)/H;
      const lake=new Uint8Array(h.length);
      for(const k of water.cells)lake[k]=1;
      for(let j=0,p=0;j<H;j++){
        const row=Math.round((f.z0+(j+.5)*dz)/16+400)*1201;
        for(let i=0;i<W;i++){
          const k=row+Math.round((f.x0+(i+.5)*dx)/16+600);
          const land=h[k]>0&&!lake[k], town=urban[k]||paved[k];
          const shade=Math.min(32,(cover.ground[k]&15)*2);
          img.data[p++]=land?(town?117:89-shade):28;
          img.data[p++]=land?(town?124:135-shade):84;
          img.data[p++]=land?(town?118:93-shade):115;
          img.data[p++]=255;
        }
      }
      ctx.putImageData(img,0,0);
      ctx.lineJoin=ctx.lineCap='round';
      for(const major of [false,true]){
        ctx.beginPath();
        for(const road of roads){
          if((road[0]>=90)!==major||road.length<7)continue;
          for(let i=3;i+1<road.length;i+=2){
            const x=(road[i]/10-f.x0)/dx,y=(road[i+1]/10-f.z0)/dz;
            if(i===3)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
        }
        ctx.strokeStyle=major?'#ffdc87':'#e2e4da';
        ctx.lineWidth=major?3:1.15;
        ctx.stroke();
      }
      return c;
    },
    bounds: () => [-9500, -6000, 8420, 5230],
    onTerrain: (fn) => fn([floor]),
    isBlocked: (x, z, r = 0) =>
      vending.blocked(x,z,r) || cape.blocked(x,z,r) || fence.blocked(x,z,r) || atDepot(x,z,r) || manor.blocked(x,z,r) || port.blocked(x,z,r) || atShrine(x,z,r) || atRadar(x,z,r) || atKomadori(x,z,r) || atMinami(x,z,r) || windFarm.blocked(x,z,r) || atWorks(x,z,r) || atShed(x,z,r) || atFerry(x,z,r) || atHall(x,z,r) || towerBase(x,z,r) || walls.blocked(x,z,r) || atCar(x,z,r) || bridge.blocked(x,z,r) || !inside(x, z) ||
      (heightAt(x, z) < 0.35 || wet(x, z)) && !fordable(x, z) ||
      inHarbour(x, z, r) ||
      atStore(x, z, r) ||
      railway.blocked(x, z, r) ||
      atHospital(x, z, r) ||
      atStation(x, z, r) ||
      blocked(x, z, r),
    update(dt, camera, playerPosition = camera.position, mirror=false) {
      // Above the local peaks, move the near plane out to resolve quays and
      // shallow slopes at kilometre distances. Restore 0.5 m for driving.
      const near = Math.max(0.5, Math.min(128, (camera.position.y - 300) * 0.2));
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      lightSky?.();
      if(woods)woods.update(lights.dusk());
      const eye=camera.position;
      const aerial=eye.y-heightAt(eye.x,eye.z)>180;
      // Mirror rendering needs both directions. Keep Three's normal culling for it.
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const visible=mirror?null:view;
      for(const obj of boundMeshes)obj.visible=mirror||view.intersectsBox(obj.geometry.boundingBox);
      for(const obj of facilities)obj.visible=aerial||obj.position.distanceToSquared(eye)<1500**2;
      // Only rebuild the nearby grid when the camera crosses a 128 m cell.
      const cx=Math.round(eye.x/128)*128,cz=Math.round(eye.z/128)*128;
      for(const tile of terrainTiles){
        const {geo,low,full,originX,originZ}=tile;
        if(geo.boundingBox.distanceToPoint(eye)>900){
          if(geo.index!==low)geo.setIndex(low);
          geo.setDrawRange(0,Infinity);
          continue;
        }
        if(tile.cx!==cx||tile.cz!==cz){
          const index=coarseLand(full.array,cx-originX,cz-originZ);
          tile.dynamic??=new T.BufferAttribute(new full.array.constructor(full.count),1).setUsage(T.DynamicDrawUsage);
          tile.dynamic.array.set(index.array);
          tile.dynamic.needsUpdate=true;
          tile.length=index.count;
          tile.cx=cx;tile.cz=cz;
        }
        if(geo.index!==tile.dynamic)geo.setIndex(tile.dynamic);
        geo.setDrawRange(0,tile.length);
      }
      windFarm.update(dt);
      updateShops(camera,aerial);
      railway.update(camera,aerial);
      streets.curb.update(eye);
      streets.update(camera,aerial,visible);
      streets.signals(dt,camera);
      updateStreets(camera,night.on);
      updateHomes(camera,aerial,visible,night.on);
      walls.update(eye);
      updatePeople(playerPosition,night.on);
      updateParking(playerPosition);
      updateGroves(playerPosition,night.on);
      updateVerge(camera.position,night.on);
      vending.update(camera,night.on);
      manor.update(night.on);
      cape.update(night.on);fence.update(night.on);boats.update();
      port.update(night.on);
      updateTufts(camera.position,night.on);
      cremate(dt,camera,playerPosition,night.on);
      range.update(camera,mirror,aerial,night.on);
      if (!rishiri) return;
      rishiri.visible = camera.position.y < 1200;
      const ocean = rishiri.children[0];
      ocean.material.uniforms.waveTime.value = performance.now() * .001;
      ocean.position.set(camera.position.x, 0, camera.position.z);
    },
    setNight(on) {
      night.on=on;
      if (!rishiri) return;
      for (const obj of [rishiri, rishiri.children[0]]) obj.material.uniforms.shade.value = on ? 0.035 : 1;
    },
  };
}

// Water triangles are clipped to the same 16 m terrain grid and diagonal as heightAt.
// Coordinates in each tile are centimetres relative to its north-west corner.
// End this river at the two shoreline vertices (-1686.25,406.25)
// and (-1672.75,408.75). Trim the shared render and water-query data.
function trimRiverMouth(water){
  const tile=water.tiles.find(([x,z])=>x===-1792&&z===256);
  if(!tile)return;
  const [x,z,xy,indices]=tile;
  const offshore=new Set();
  for(let i=0;i<xy.length;i+=2){
    const u=x+xy[i]/100,v=z+xy[i+1]/100;
    if(u<-1690||u>-1669||v<386||v>406)continue;
    if(u===-1680&&v===400)xy[i+1]=15141; // z=407.41 on the mouth line
    else offshore.add(i/2);
  }
  const kept=[];
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(!offshore.has(a)&&!offshore.has(b)&&!offshore.has(c))kept.push(a,b,c);
  }
  tile[3]=kept;
  // Submerge the old rounded bank rim using the existing seabed heights.
  for(const [k,xyz] of water.banks){
    if(!xyz)continue;
    const u=(k%1201-600)*16,v=(Math.floor(k/1201)-400)*16;
    if((u!==-1696&&u!==-1680)||(v!==384&&v!==400))continue;
    for(let i=0;i<xyz.length;i+=3)
      if(v+xyz[i+1]/100<=400&&xyz[i+2]===0)xyz[i+2]=null;
  }
}

// 走れる浅瀬の地図(8 m ごと 1 バイト、tools/wakkanai/make_ford.py)。255 = 岸・小川、42 = 湖の岸から約 10 m、0 = 深い
async function shallows(url){
  const res=await fetch(url);
  if(!res.ok)throw Error(url+' '+res.status);
  const data=new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const read=(x,z)=>{
    const u=(x+9600)/8-.5,v=(z+6400)/8-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    if(i<0||j<0||i>2398||j>1598)return 0;
    const k=i+2400*j;
    return (data[k]*(1-a)+data[k+1]*a)*(1-b)+(data[k+2400]*(1-a)+data[k+2401]*a)*b;
  };
  const map=read.map=new T.DataTexture(data,2400,1600,T.RedFormat);
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return read;
}

// 水面のむらの絵(海と川で共用)
let chopTex = null;
function chopMap() {
  if (chopTex) return chopTex;
  const grain = new Uint8Array(65536); for (let i = 0, q = 47; i < grain.length; i++) grain[i] = (q = Math.imul(q, 1664525) + 1013904223 | 0) >>> 24;
  chopTex = new T.DataTexture(grain, 256, 256, T.RedFormat); chopTex.wrapS = chopTex.wrapT = T.RepeatWrapping; chopTex.minFilter = T.LinearMipmapLinearFilter; chopTex.magFilter = T.LinearFilter; chopTex.generateMipmaps = true; chopTex.needsUpdate = true;
  return chopTex;
}
function inlandWater(mesh, data, ford) {
  const chunks = new Map(), cells = new Map();
  for (const [x, z, xy, indices, levels] of data.tiles) {
    const key = Math.floor(x / 1024) + 64 * Math.floor(z / 1024);
    if (!chunks.has(key)) chunks.set(key, { vertices: [], faces: [] });
    const { vertices, faces } = chunks.get(key);
    const base = vertices.length / 3;
    for (let i = 0; i < xy.length; i += 2) {
      const u = x + xy[i] / 100, v = z + xy[i + 1] / 100;
      vertices.push(u, levels[i/2] / 100, v);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] + base, b = indices[i+1] + base, c = indices[i+2] + base;
      const ax = vertices[a*3], az = vertices[a*3+2];
      const bx = vertices[b*3], bz = vertices[b*3+2];
      const cx = vertices[c*3], cz = vertices[c*3+2];
      const area = (bx-ax)*(cz-az) - (bz-az)*(cx-ax);
      if (Math.abs(area) < 0.00001) continue;
      if (area < 0) faces.push(a,b,c);
      else faces.push(a,c,b);
      const id = Math.floor((ax+bx+cx)/48) + 2048 * Math.floor((az+bz+cz)/48);
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id).push(ax,az,bx,bz,cx,cz,vertices[a*3+1],vertices[b*3+1],vertices[c*3+1]);
    }
  }
  // Short retaining faces where a road interrupts the sloping bank.
  const walls = [];
  for (let i = 0; i < data.walls.length; i += 8) {
    const [x,z,a,b,u,v,c,d] = data.walls.slice(i,i+8).map(n => n/100);
    walls.push(x,a,z, x,b,z, u,c,v, u,c,v, x,b,z, u,d,v);
  }
  if (walls.length) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(walls,3));
    g.computeVertexNormals();
    mesh(g,new T.MeshLambertMaterial({color: 0x686b60, side: T.DoubleSide}));
  }
  const material = new T.MeshLambertMaterial({
    color: 0x375e6b, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  // 浅瀬は底が透けて、明るくにごった色に
  material.onBeforeCompile = shader => {
    shader.uniforms.ford = {value: ford.map}; shader.uniforms.chop = {value: chopMap()};
    shader.vertexShader = 'varying vec2 pond;\n' + shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n pond = position.xz;');
    shader.fragmentShader = 'varying vec2 pond; uniform sampler2D ford, chop;\n' + shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float shallow = texture2D(ford, (pond + vec2(9600.,6400.)) / vec2(19200.,12800.)).r;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.070,.225,.235), smoothstep(.02,.75,shallow) * .80);
      // のっぺりした一色にならないように、大小のむらを足し、少し灰色に寄せる
      float ripple = (texture2D(chop, vec2(pond.x*.8+pond.y*.6, pond.y*.8-pond.x*.6)*vec2(.006,.015)).r-.5)*.8+(texture2D(chop, pond*vec2(.0009,.0013)).r-.5)*.9;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055,.105,.120), .45) * (1. + ripple * .38);`);
  };
  for (const {vertices,faces} of chunks.values()) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const surface = mesh(geo,material);
    surface.name = 'Wakkanai inland water';
    surface.raycast = () => {};
  }
  // Use exactly the rendered footprint. Road decks and islands have already been cut out.
  return (x,z,level = false) => {
    const list = cells.get(Math.floor(x/16) + 2048*Math.floor(z/16));
    if (!list) return false;
    for (let i = 0; i < list.length; i += 9) {
      const ax = list[i]-x, az = list[i+1]-z, bx = list[i+2]-x, bz = list[i+3]-z;
      const cx = list[i+4]-x, cz = list[i+5]-z;
      const a = ax*bz-az*bx, b = bx*cz-bz*cx, c = cx*az-cz*ax;
      if (Math.min(a,b,c) >= -1e-7 || Math.max(a,b,c) <= 1e-7) {
        return level ? (b*list[i+6]+c*list[i+7]+a*list[i+8])/(a+b+c) : true;
      }
    }
    return false;
  };
}

// Index the actual pavement, including unmarked side streets. Work in map metres
// before draping so the two ends of a cut stay together on sloping ground.
function markingMask() {
  const cells = new Map();
  const marked = [], all = [];
  let chain = 0, previous;
  const nodes = new Map();
  function endpoint(x, z, kind) {
    const id = x + ',' + z;
    if (!nodes.has(id)) nodes.set(id, {degree:0, unmarked:0});
    const node = nodes.get(id);
    node.degree++;
    if (!kind) node.unmarked++;
    return node;
  }
  function visit(quad, fn) {
    const xs = quad.map(p => p[0]), zs = quad.map(p => p[1]);
    const i1 = Math.floor((Math.max(...xs) + 0.3) / 32);
    const j1 = Math.floor((Math.max(...zs) + 0.3) / 32);
    for (let i = Math.floor((Math.min(...xs) - 0.3) / 32); i <= i1; i++)
      for (let j = Math.floor((Math.min(...zs) - 0.3) / 32); j <= j1; j++)
        fn(i * 2048 + j);
  }
  function add(a, b, w, kind) {
    const quad = [a(-w), a(w), b(w), b(-w)];
    const [x,z] = a(0), [u,v] = b(0);
    const length = Math.hypot(u-x,v-z);
    if (length < 0.01) return;
    const road = {a,b,w,kind,quad,x,z,u,v,dx:(u-x)/length,dz:(v-z)/length};
    road.start = endpoint(x, z, kind);
    road.end = endpoint(u, v, kind);
    visit(quad, key => {
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(road);
    });
    if (previous !== a) chain = 0;
    road.chain = chain;
    chain += length;
    previous = b;
    all.push(road);
    if (kind) marked.push(road);
    return road;
  }
  // Clip the marking axis against each pavement triangle. A small margin
  // covers the width of the stripe and handles coincident T-junction ends.
  function clip(p, dx, dz, a, b, c, cuts) {
    const area = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
    if (Math.abs(area) < 1e-6) return;
    const sign = Math.sign(area);
    let lo = 0, hi = 1;
    for (const end of [b,c,a]) {
      const ex = (end[0]-a[0])*sign, ez = (end[1]-a[1])*sign;
      const d = ex*(p[1]-a[1])-ez*(p[0]-a[0]) + 0.1*Math.hypot(ex,ez);
      const rate = ex*dz-ez*dx;
      if (rate > 1e-8) lo = Math.max(lo,-d/rate);
      else if (rate < -1e-8) hi = Math.min(hi,-d/rate);
      else if (d < 0) return;
      if (lo >= hi) return;
      a = end;
    }
    cuts.push([lo,hi]);
  }
  const ramps=[];
  function draw(drape, paint) {
    const arms=paintCrossings(marked,ramps,drape,paint);
    // Clip the real stripe, including its mitres at bends, to each zebra.
    for(const {mask} of arms)visit(mask,key=>{
      for(const road of cells.get(key)||[])if(road.kind)(road.zebras??=new Set()).add(mask);
    });
    // Keep short pieces on curves if they connect to the next stripe.
    const ends = new Map(), pieces = [];
    const keyOf = ([x,z]) => Math.round(x*100) + ',' + Math.round(z*100);
    for (const r of marked) {
      const others = new Set();
      visit(r.quad, key => {
        for (const q of cells.get(key)) {
          if (r === q || r.a === q.b || r.b === q.a) continue;
          // Adjacent OSM ways can be split or reversed at a bend.
          const dot = r.dx*q.dx + r.dz*q.dz;
          if (dot > 0.9 && ((r.x === q.u && r.z === q.v) || (r.u === q.x && r.v === q.z))) continue;
          if (dot < -0.9 && ((r.x === q.x && r.z === q.z) || (r.u === q.u && r.v === q.v))) continue;
          others.add(q);
        }
      });
      function stripe(offset, dashed = false) {
        const p = r.a(offset), end = r.b(offset);
        const dx = end[0]-p[0], dz = end[1]-p[1];
        const length = Math.hypot(dx,dz);
        if (dx*r.dx + dz*r.dz <= 0) return;
        const cuts=[];
        if(r.zebras)for(const [a,b,c,d] of r.zebras){
          clip(p,dx,dz,a,b,c,cuts);
          clip(p,dx,dz,a,c,d,cuts);
        }
        const gaps=cuts.length?cuts.slice():null;
        for (const q of others) {
          // An unmarked side street ending on the centreline opens only
          // the near edge. Keep the main road centreline through that T.
          if (!offset && !q.kind && Math.abs(r.dx*q.dx+r.dz*q.dz) < 0.8) {
            const junction = r.start === q.start || r.start === q.end ? r.start :
              r.end === q.start || r.end === q.end ? r.end : null;
            if (junction?.degree === 3 && junction.unmarked === 1) continue;
          }
          const [a,b,c,d] = q.quad;
          clip(p,dx,dz,a,b,c,cuts);
          clip(p,dx,dz,a,c,d,cuts);
        }
        const left = r.a(offset-0.075), right = r.a(offset+0.075);
        const farLeft = r.b(offset-0.075), farRight = r.b(offset+0.075);
        const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        function piece(lo,hi) {
          if (hi <= lo) return;
          const from = keyOf(mix(p,end,lo)), to = keyOf(mix(p,end,hi));
          ends.set(from, (ends.get(from) || 0) + 1);
          ends.set(to, (ends.get(to) || 0) + 1);
          // Only pavement cuts on solid edges can form a corner.
          const edge=offset!==0&&!dashed;
          const joinStart=edge&&lo>0&&!gaps?.some(g=>g[1]===lo);
          const joinEnd=edge&&hi<1&&!gaps?.some(g=>g[0]===hi);
          pieces.push({edge,dashed,from,to,joinStart,joinEnd,length:(hi-lo)*length,quad:[
            mix(left,farLeft,lo),mix(right,farRight,lo),
            mix(right,farRight,hi),mix(left,farLeft,hi)]});
        }
        function emit(lo,hi) {
          if (!dashed) return piece(lo,hi);
          // Measure on the centreline so short curved segments do not restart a dash.
          const span = Math.hypot(r.u-r.x,r.v-r.z);
          for (let s = Math.floor((r.chain+lo*span)/10)*10-r.chain; s<hi*span; s+=10)
            piece(Math.max(lo,s/span),Math.min(hi,(s+5)/span));
        }
        let cursor = 0;
        for (const [lo,hi] of cuts.sort((a,b) => a[0]-b[0])) {
          emit(cursor,lo);
          cursor = Math.max(cursor,hi);
        }
        emit(cursor,1);
      }
      stripe(0.395-r.w);
      stripe(r.w-0.395);
      if (r.kind === 2) stripe(0);
      if (r.kind === 2 && r.w >= 6.8 && r.w < 12) {
        stripe((r.w-.395)/2,true);
        stripe((.395-r.w)/2,true);
      }
    }
    // The pavement mask stops each edge 0.395 + 0.1 m short of
    // the other stripe. Match nearby facing ends, then mitre both caps.
    const tips=new Map();
    function join(quad,i,j,k,l){
      const x=(quad[i][0]+quad[j][0])/2,z=(quad[i][1]+quad[j][1])/2;
      const dx=x-(quad[k][0]+quad[l][0])/2,dz=z-(quad[k][1]+quad[l][1])/2;
      const len=Math.hypot(dx,dz),u=dx/len,v=dz/len;
      const cell=Math.floor(x)*32768+Math.floor(z);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        for(const t of tips.get(cell+a*32768+b)||[]){
          if(t.used||t.quad===quad)continue;
          const X=t.x-x,Z=t.z-z,cross=u*t.v-v*t.u;
          if(Math.abs(cross)<.1||X*X+Z*Z>1)continue;
          const d=(X*t.v-Z*t.u)/cross,e=(X*v-Z*u)/cross;
          if(d<=0||e<=0||Math.max(d,e)>4.9)continue;
          // Both rays must be clipped by the opposite road boundary.
          if(Math.abs(d*Math.abs(cross)-.495)>.13||Math.abs(e*Math.abs(cross)-.495)>.13)continue;
          const scale=.075/(1-u*t.u-v*t.v);
          const mx=(v-t.v)*scale,mz=(t.u-u)*scale;
          const cx=x+d*u,cz=z+d*v;
          quad[i]=t.quad[t.j]=[cx+mx,cz+mz];
          quad[j]=t.quad[t.i]=[cx-mx,cz-mz];
          t.used=true;
          return;
        }
      }
      if(!tips.has(cell))tips.set(cell,[]);
      tips.get(cell).push({x,z,u,v,quad,i,j});
    }
    const visible=pieces.filter(p=>p.length>=3||ends.get(p.from)>1||ends.get(p.to)>1);
    for(const p of visible){
      if(p.joinStart&&ends.get(p.from)===1)join(p.quad,0,1,2,3);
      if(p.joinEnd&&ends.get(p.to)===1)join(p.quad,2,3,0,1);
    }
    markings.edges=[];markings.dashes=[];
    for(const p of visible)if(p.edge)markings.edges.push(p.quad);else if(p.dashed)markings.dashes.push(p.quad);else drape(p.quad,paint);
    return arms;
  }
  function clear(x,z,parking=false) {
    let ok = true;
    visit([[x-3,z-3],[x+3,z+3]], key => {
      for (const r of cells.get(key) || []) {
        const t = Math.max(0, Math.min(Math.hypot(r.u-r.x,r.v-r.z),
          (x-r.x)*r.dx+(z-r.z)*r.dz));
        if (Math.hypot(x-r.x-t*r.dx,z-r.z-t*r.dz) < r.w+(parking ? (r.walkSide&&((x-r.x)*r.dz-(z-r.z)*r.dx)*r.walkSide<0?0:r.walk)+.12 : .88)) ok = false;
      }
    });
    return ok;
  }
  const markings={add,draw,clear,marked,all,ramps};
  return markings;
}

const countryWalks=[
  [
    [5882.75,247.25],[5911.5,258.5],[6137,524.5],[6547.75,519.5],[6675.5,301.25],
    [6694.5,298.75],[6778.5,317.25],[6870.25,352.75],[7210.75,891.5],[7861.5,-113.25],
    [8049.5,-267.5],[8338,-6.5],[8537.75,646.25],[8079,1926],[6929.5,2441],
    [6122,2166.75],[4577.5,1409.75],[4823,3090],[4727.5,3037],[4536.25,2587.75],
    [4098.75,1496.5],[3783.75,758],[3635.5,407.5],[3566.25,350],[3337.75,216.25],
    [3314.75,102.5],[3332.5,90.25],[3329.25,66.25],[3681.25,-33],[4024.25,-36.5],
    [4051.25,-11.5],[4308.5,263.5],[4723.25,604.75],[5163.5,876.5],[5186.5,846.5],
    [5265.25,586.75],
  ],
  [
    [3121.5,149.25],[3092.75,101.5],[3010.5,95],[2872.75,96.25],[2519.5,99],
    [2444,99.75],[2337.5,101.25],[2057.25,105.25],[1541.5,294.25],[1401.75,472.75],
    [1185.5,439.5],[930.25,616.25],[887,676.75],[674,962],[49.25,1774.25],
    [52.25,1796.5],[87.25,1863.25],[122.75,2123.75],[500.75,2317],[1003,2224],
    [1633.5,1177.75],[3422.5,1280.5],[4620.5,3234.25],[4714,3180.25],[4317.5,2283.5],
    [3741,878.5],
  ],
  [
    [-4710.5,-2582],[-4686.75,-2505.75],[-4614.25,-2307.75],[-4608,-2152.5],[-4536.5,-1313.25],
    [-4553,-996.75],[-5334.5,-364],[-6364.75,-352.25],[-7342.25,-945.5],[-7349.5,-1080.75],
    [-7373.75,-1425.75],[-7374.5,-1476.25],[-7334,-1586.5],[-7293.25,-1680.75],[-7244.75,-1815.75],
    [-7214.25,-1953.25],[-7213.75,-2048.25],[-7223.75,-2110.5],[-7260.75,-2216.5],[-7268,-2442.5],
    [-7283.5,-2688.75],[-7212.75,-2896.5],[-7153.75,-2990],[-7179.5,-3196.25],[-7115.25,-3439.25],
    [-7064.5,-3532],[-7042.25,-3634],[-6987,-3961.25],[-6973,-3997.25],[-6806.75,-4275.75],
    [-6612.5,-4579.75],[-6613,-4616.75],[-6538.5,-4810.75],[-6207,-4928.5],[-6118,-4838.75],
    [-6097.5,-4815.25],[-5884.5,-4554],[-5803.75,-4447.5],[-5975.25,-4281.5],[-6037,-4136.75],
    [-5485.25,-3171.5],
  ],
];

// Cut long survey links at the three boundaries, preserving the original axis.
function splitWalks(pts){
  const out=[pts[0]];
  for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z;
    const cuts=[];
    for(const ring of countryWalks){
      let [a,b]=ring.at(-1);
      for(const [c,d] of ring){
        const ux=c-a,uz=d-b,det=dx*uz-dz*ux;
        if(Math.abs(det)>1e-8){
          const t=((a-x)*uz-(b-z)*ux)/det,u=((a-x)*dz-(b-z)*dx)/det;
          if(t>0&&t<1&&u>=0&&u<1)cuts.push(t);
        }
        a=c;b=d;
      }
    }
    const len=Math.hypot(dx,dz);
    let last=0;
    for(const t of cuts.sort((a,b)=>a-b)){
      if((t-last)*len<.1||(1-t)*len<.1)continue;
      out.push([x+dx*t,z+dz*t]);last=t;
    }
    out.push(pts[i]);
  }
  return out;
}

// Metres outside the carriageway. Leave only a narrow verge on service lanes.
function sidewalkWidth(w,kind){
  if(kind || w>=3.5)return w>=5 ? 2.9 : 2.45;
  return w>=2.75 ? 1.7 : .72;
}

// Split every strip at grid edges and diagonals so paint follows the exact surface.
const laneCorner=[[-4564,-2261],[-4563.5,-2264.75],[-4562,-2266],[-4560,-2267.5],[-4561.25,-2272.5],
  [-4564.25,-2272],[-4566.5,-2270.25],[-4567.25,-2268],[-4568,-2262.75],[-4567.75,-2260]];
const shrineGround=[[-6347,-5178.25],[-6357.5,-5169.25],[-6378.5,-5194],[-6357.25,-5211.75],[-6337,-5188.25]];

function buildRoads(mesh, roads, height, parking,root,tiles,railDistance,paths,shore) {
  parking=parking.map(p=>p[0][0]===-3169.6&&p[0][1]===1069.3?komadoriLot:p);
  const yards = [], finishes=[];
  let currentLot=null;
  const asphalt = [],
    paint = [],
    gravel = [],
    sidewalks = [];
  // Wakkanai station forecourt. Keep the surveyed bends and the three islands.
  const forecourt=[],walkExtension=[],islands=[];
  const entrance=[[-4196,-1917.25],[-4194,-1917.25],[-4188.5,-1917.75],[-4185.5,-1919.25],[-4180.75,-1923],[-4179.75,-1911.5],[-4183.25,-1910.75],[-4194.5,-1910.75]];
  const roadMouth=[[-4195.5,-1917.75],[-4193.75,-1910.5],[-4195.25,-1910],[-4195.75,-1912.25],[-4198.75,-1911.75],[-4198.5,-1917.5],[-4196.25,-1919.25]];
  // Two lawns and the pavement around the station blocks stand 15 cm above
  // the carriageway, edged with kerb stones.
  const LAWN_RISE=.15,kerbs=[],cornerTops=[],cornerFaces=[];
  const raisedLawns=[
    [[-4169.75,-1928.75],[-4170.25,-1933.25],[-4171.25,-1938],[-4172.25,-1942],[-4172,-1946],[-4171.5,-1949.25],[-4169.75,-1952.75],[-4166.25,-1954.25],[-4160.5,-1956],[-4157,-1956.75],[-4160.75,-1958.75],[-4165,-1959.25],[-4170.75,-1959],[-4174.75,-1957],[-4177.5,-1951.25],[-4177.25,-1942.5],[-4175.5,-1934.25],[-4175.5,-1932.5],[-4175,-1928.5]],
    [[-4159.5,-1928.25],[-4160.25,-1933],[-4161.25,-1939.75],[-4161.75,-1944],[-4161,-1946.75],[-4154.75,-1948.5],[-4152,-1949],[-4151,-1941.5],[-4151.75,-1935.75],[-4153.75,-1933.25],[-4157.25,-1929.75]],
    [[-4200.63,-1928.31],[-4194.77,-1917.25],[-4194,-1917.25],[-4188.5,-1917.75],[-4186.7,-1918.65],[-4186.07,-1919.07],[-4185.46,-1919.55],[-4184.9,-1920.1],[-4184.37,-1920.79],[-4183.9,-1921.56],[-4183.5,-1922.4],[-4183.14,-1923.41],[-4182.85,-1924.49],[-4182.36,-1926.79],[-4182,-1929.25],[-4181.88,-1930.5],[-4181.76,-1933],[-4181.81,-1935.4],[-4181.98,-1937.85],[-4182.75,-1945],[-4194.75,-1974.25],[-4163.5,-1974.75],[-4155,-1974.75],[-4151.97,-1972.65],[-4151,-1972.75],[-4151.66,-1977.69],[-4154.61,-1977.7],[-4154.61,-1991.26],[-4203.92,-1990.55],[-4202.1,-1958.5]],
  ];
  const raisedBounds=raisedLawns.map(poly=>[Math.min(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[0])),
    Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[1]))]);
  // The kerb drops to 2 cm at the two zebras: [x,z, inward x,z, half width].
  const DROP=1.4,FLARE=.9,dropped=[[-4191.8,-1917.45,0,-1,1.7],[-4200.77,-1931.1,1,0,1.9]];
  function riseAt(x,z){
    let y=LAWN_RISE;
    for(const [a,b,nx,nz,w] of dropped){
      const v=(x-a)*nx+(z-b)*nz,t=Math.abs((x-a)*nz-(z-b)*nx);
      if(v>DROP||t>w+FLARE)continue;
      y=Math.min(y,.02+(LAWN_RISE-.02)*Math.max(0,v/DROP,(t-w)/FLARE));
    }
    return y;
  }
  const isRaised=(x,z)=>raisedLawns.some((poly,i)=>{
    const [a,b,c,d]=raisedBounds[i];
    return x>=a&&x<=b&&z>=c&&z<=d&&inside(x,z,poly);
  });
  const lawnRise=(x,z)=>isRaised(x,z)?riseAt(x,z):
    nearCorner(x,z)&&cornerWalks.some(w=>inside(x,z,w.poly))?WALK_RISE:0;
  // Cut a piece along the folds of the dropped kerbs so its height stays exact.
  function foldPieces(poly){
    let pieces=[poly];
    for(const [a,b,nx,nz,w] of dropped){
      if(!poly.some(([x,z])=>Math.hypot(x-a,z-b)<40))continue;
      const v=([x,z])=>(x-a)*nx+(z-b)*nz,t=([x,z])=>(x-a)*nz-(z-b)*nx;
      for(const fold of [p=>v(p)-DROP,p=>t(p)-w-FLARE,p=>-t(p)-w-FLARE,
        p=>(t(p)-w)/FLARE-v(p)/DROP,p=>(-t(p)-w)/FLARE-v(p)/DROP]){
        const next=[];
        for(const piece of pieces){
          const low=[],high=[];
          let p=piece.at(-1),d=fold(p);
          for(const q of piece){
            const e=fold(q);
            if(d*e<0){
              const k=d/(d-e),m=[p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1])];
              low.push(m);high.push(m);
            }
            if(e<=0)low.push(q);
            if(e>=0)high.push(q);
            p=q;d=e;
          }
          if(low.length>2)next.push(low);
          if(high.length>2)next.push(high);
        }
        pieces=next;
      }
    }
    return pieces;
  }
  const terminalPaving=[],terminalLawns=[];
  const patches=[
    [terminalPaving,ferryLot],...ferryGrass.map(poly=>[terminalLawns,poly]),
    [asphalt,roadMouth],
    [forecourt,entrance],
    [islands,raisedLawns[0]],
    [islands,raisedLawns[1]],
    // Outer edge of the paved rotary.
    // Its west side runs under the pavement and lawn, so no soil shows between.
    [forecourt,[[-4197.4,-1916.6],[-4190.75,-1921.75],[-4184.5,-1933.75],
      [-4184.5,-1945],[-4195.75,-1974.25],[-4163.5,-1974.75],[-4155,-1974.75],
      [-4148.5,-1970.25],[-4140.75,-1959.25],[-4140.5,-1954.75],[-4148.25,-1931.25],
      [-4150,-1930],[-4158.75,-1925.25],[-4166.75,-1921.5],[-4174.75,-1917.5],[-4183,-1913.75],[-4189.75,-1913.25],[-4197.4,-1912.05]]],
    // Pavement and lawn share one flowing edge against the forecourt.
    [islands,[[-4190,-1916],[-4190.25,-1921.75],[-4189.5,-1923.25],[-4188,-1926.75],[-4181.76,-1933.45],[-4181.76,-1933],[-4181.8,-1931.75],[-4181.88,-1930.5],[-4182,-1929.25],[-4182.16,-1928.02],[-4182.36,-1926.79],[-4182.6,-1925.6],[-4182.85,-1924.49],[-4183.14,-1923.41],[-4183.5,-1922.4],[-4183.9,-1921.56],[-4184.37,-1920.79],[-4184.9,-1920.1],[-4185.46,-1919.55],[-4186.07,-1919.07],[-4186.7,-1918.65],[-4187.29,-1918.32],[-4187.9,-1918.03],[-4188.5,-1917.75]]],
    [walkExtension,raisedLawns[2]],

  ];
  const inPatch=(x,z)=>x>=-4203&&x<=-4140&&z>=-1992&&z<=-1910&&patches.some(([,poly])=>inside(x,z,poly));
  const axes = [(p) => p[0], (p) => p[1], (p) => p[0] + p[1]];
  function drape(poly, out, axis = 0, clipped=false) {
    if(!axis && !clipped && (out===asphalt||out===sidewalks)){
      const rest=outsideClosed(poly);
      if(rest){
        for(const p of rest)drape(p,out,0,true);
        return;
      }
    }
    if(out===yards && !clipped){
      currentLot=lotFinish(poly,false);
    }
    for (; axis < 3; axis++) {
      const coord = axes[axis],
        vals = poly.map(coord);
      const cut = 16 * Math.round((Math.min(...vals) + Math.max(...vals)) / 32);
      const low = 16 * Math.ceil((Math.min(...vals) + 0.00001) / 16);
      const edge = Math.max(low, cut);
      if (edge >= Math.max(...vals) - 0.00001) continue;
      const left = [],
        right = [];
      let a = poly.at(-1),
        u = coord(a) - edge;
      for (const b of poly) {
        const v = coord(b) - edge;
        if (u * v < 0) {
          const t = u / (u - v),
            p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
          left.push(p);
          right.push(p);
        }
        if (v <= 0) left.push(b);
        if (v >= 0) right.push(b);
        a = b;
        u = v;
      }
      drape(left, out, axis, true);
      drape(right, out, axis, true);
      return;
    }
    // 土手のあるますでは、土手の折れ目でも切る
    const folds=height.folds?.(poly);
    if(folds)for(const part of folds)lay(part,out);else lay(poly,out);
  }
  function lay(poly,out){
    if(out===yards)for(let i=2;i<poly.length;i++)finishes.push(currentLot);
    const dy = out===cornerTops ? .025+WALK_RISE : (out===islands||out===walkExtension||out===forecourt) ? .031 :
      out === paint ? 0.043 : out === asphalt ? 0.025 : (out===terminalPaving||out===terminalLawns) ? .013 : out === yards ? 0.016 : 0.021;
    let pieces=[poly],up=false;
    if(out===islands||out===walkExtension){
      let x=0,z=0;
      for(const p of poly){x+=p[0]/poly.length;z+=p[1]/poly.length}
      up=isRaised(x,z);
      if(up)pieces=foldPieces(poly);
    }
    for(const piece of pieces)for (let i = 2; i < piece.length; i++)
      for (const [x, z] of [piece[0], piece[i - 1], piece[i]]) out.push(x, height(x, z) + dy + (up ? riseAt(x,z) : 0), z);
  }
  // Split the station surface at corners and edge intersections. Each
  // trapezoid belongs to exactly one finish, all at the same elevation.
  const edges=[],levels=new Set();
  for(const [,poly] of patches)for(let i=0;i<poly.length;i++){
    const [x,z]=poly[i],[u,v]=poly[(i+1)%poly.length];
    levels.add(z);
    if(z===v)continue;
    const slope=(u-x)/(v-z);
    edges.push({lo:Math.min(z,v),hi:Math.max(z,v),slope,at:h=>x+(h-z)*slope});
  }
  for(let i=0;i<edges.length;i++)for(let j=0;j<i;j++){
    const a=edges[i],b=edges[j],lo=Math.max(a.lo,b.lo),hi=Math.min(a.hi,b.hi);
    if(lo>=hi||a.slope===b.slope)continue;
    const z=lo+(b.at(lo)-a.at(lo))/(a.slope-b.slope);
    if(z>lo&&z<hi)levels.add(z);
  }
  const rows=[...levels].sort((a,b)=>a-b);
  const priority=[terminalLawns,terminalPaving,islands,walkExtension,forecourt];
  for(let i=1;i<rows.length;i++){
    const lo=rows[i-1],hi=rows[i],z=(lo+hi)/2;
    if(hi-lo<1e-6)continue;
    const active=edges.filter(e=>e.lo<z&&z<e.hi).sort((a,b)=>a.at(z)-b.at(z));
    for(let j=1;j<active.length;j++){
      const a=active[j-1],b=active[j],x=(a.at(z)+b.at(z))/2;
      if(b.at(z)-a.at(z)<1e-6)continue;
      const surface=inside(x,z,roadMouth)?asphalt:inside(x,z,entrance)?forecourt:priority.find(s=>patches.some(([t,p])=>s===t&&inside(x,z,p)));
      if(surface)drape([[a.at(lo),lo],[a.at(hi),hi],[b.at(hi),hi],[b.at(lo),lo]],surface);
    }
  }
  // Same asphalt under the seam at the entrance, so no soil shows through it.
  drape([[-4197.5,-1916.9],[-4190.6,-1916.9],[-4190.6,-1911.3],[-4197.5,-1911.3]],asphalt);
  // Zebra between the two pavements at the station entrance, inside the drawn quadrilateral.
  for(let i=0;i<7;i++){
    const z=-1911.5-.9*i,left=v=>-4193-.25*(-1910.25-v)/7.25,right=v=>-4190-.5*(-1910-v)/8.5;
    drape([[left(z-.22),z-.22],[right(z-.22),z-.22],[right(z+.22),z+.22],[left(z+.22),z+.22]],paint);
  }
  // Kerb stones: an 18 cm top inside the drawn outline and the vertical face.
  for(const poly of raisedLawns){
    const n=poly.length;
    let area=0;
    for(let i=0;i<n;i++){const [a,b]=poly[i],[c,d]=poly[(i+1)%n];area+=a*d-c*b}
    const turn=Math.sign(area);
    const normals=poly.map(([a,b],i)=>{
      const [c,d]=poly[(i+1)%n],len=Math.hypot(c-a,d-b);
      return [-(d-b)/len*turn,(c-a)/len*turn];
    });
    const inner=poly.map(([x,z],i)=>{
      const a=normals[(i+n-1)%n],b=normals[i],d=Math.max(.5,1+a[0]*b[0]+a[1]*b[1]);
      return [x+.18*(a[0]+b[0])/d,z+.18*(a[1]+b[1])/d];
    });
    const point=([x,z],y)=>[x,height(x,z)+y,z];
    const quad=(a,b,c,d)=>kerbs.push(...a,...b,...c,...a,...c,...d);
    for(let i=0;i<n;i++){
      const k=(i+1)%n,a=poly[i],b=poly[k],c=inner[k],d=inner[i];
      const span=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const low=dropped.some(([x,z])=>{
        const t=Math.max(0,Math.min(1,((x-a[0])*(b[0]-a[0])+(z-a[1])*(b[1]-a[1]))/span**2));
        return Math.hypot(a[0]+t*(b[0]-a[0])-x,a[1]+t*(b[1]-a[1])-z)<3;
      });
      const parts=Math.ceil(span/(low?.1:2.5));
      const mix=(u,v,t)=>[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t];
      for(let j=0;j<parts;j++){
        const p=mix(a,b,j/parts),q=mix(a,b,(j+1)/parts),r=mix(d,c,(j+1)/parts),s=mix(d,c,j/parts),top=p=>.04+riseAt(...p);
        quad(point(p,top(p)),point(q,top(q)),point(r,top(r)),point(s,top(s)));
        quad(point(p,-.05),point(q,-.05),point(q,top(q)),point(p,top(p)));
      }
    }
  }
  // Pavements that round the corners of the lane north of the station.
  for(const quad of cornerPaving)drape(quad,asphalt);
  for(const lot of hillCarParks)drape(lot,asphalt);
  // 川ぎわの脇道: 欠けていた角と、歩道の突起のあった所を車道に(利用者の赤い塗りと水色の線の形のまま)
  for(const poly of [[[-1469.5,430.25],[-1466.5,431.5],[-1466,433.25],[-1467.5,487.75],[-1472.75,471.5],[-1471.5,430]],[[-1474,490],[-1473.75,485.25],[-1469.5,486.25],[-1469.75,488.5],[-1472,490.25]]])
    for(const tri of T.ShapeUtils.triangulateShape(poly.map(p=>new T.Vector2(...p)),[]))drape(tri.map(i=>poly[i]),asphalt);
  for(const tri of T.ShapeUtils.triangulateShape(cornerLot.map(p=>new T.Vector2(...p)),[]))drape(tri.map(i=>cornerLot[i]),asphalt);
  // Rounded corner of the narrow lane, and the gravel precinct of the shrine.
  for(const [poly,out] of [[laneCorner,asphalt],[shrineGround,gravel]])
    for(const tri of T.ShapeUtils.triangulateShape(poly.map(p=>new T.Vector2(...p)),[]))drape(tri.map(i=>poly[i]),out);
  for(const tri of T.ShapeUtils.triangulateShape(ramenLot.map(p=>new T.Vector2(...p)),[]))drape(tri.map(i=>ramenLot[i]),asphalt);
  function raiseWalk({kerb,back,poly,capped}){
    const outline=poly.map(([x,z])=>new T.Vector2(x,z));
    for(const tri of T.ShapeUtils.triangulateShape(outline,[]))drape(tri.map(i=>poly[i]),cornerTops);
    const top=.03+WALK_RISE,point=([x,z],y)=>[x,height(x,z)+y,z];
    const quad=(out,a,b,c,d)=>out.push(...a,...b,...c,...a,...c,...d);
    // Mitred normals towards the pavement, for the 18 cm kerb stones.
    const step=kerb.slice(1).map(([x,z],i)=>{
      const [a,b]=kerb[i],len=Math.hypot(x-a,z-b);
      return [-(z-b)/len,(x-a)/len];
    });
    const [ex,ez]=[back.at(-1)[0]-kerb[0][0],back.at(-1)[1]-kerb[0][1]];
    const turn=Math.sign(ex*step[0][0]+ez*step[0][1])*.18;
    const inner=kerb.map(([x,z],i)=>{
      const a=step[Math.max(0,i-1)],b=step[Math.min(i,step.length-1)],d=1+a[0]*b[0]+a[1]*b[1];
      return [x+turn*(a[0]+b[0])/d,z+turn*(a[1]+b[1])/d];
    });
    const along=(line,fn)=>{
      for(let i=1;i<line.length;i++){
        const n=Math.ceil(Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1])/2.5);
        for(let j=0;j<n;j++)fn(i,j/n,(j+1)/n);
      }
    };
    const mix=(line,i,t)=>[0,1].map(k=>line[i-1][k]+(line[i][k]-line[i-1][k])*t);
    along(kerb,(i,s,t)=>{
      const a=mix(kerb,i,s),b=mix(kerb,i,t);
      quad(kerbs,point(a,top),point(b,top),point(mix(inner,i,t),top),point(mix(inner,i,s),top));
      quad(cornerFaces,point(a,-.06),point(b,-.06),point(b,top),point(a,top));
    });
    along(back,(i,s,t)=>{
      const a=mix(back,i,s),b=mix(back,i,t),y=.025+WALK_RISE;
      quad(cornerFaces,point(a,-.06),point(b,-.06),point(b,y),point(a,y));
    });
    if(capped)for(const [a,b] of [[kerb[0],back.at(-1)],[kerb.at(-1),back[0]]])quad(cornerFaces,point(a,-.06),point(b,-.06),point(b,.025+WALK_RISE),point(a,.025+WALK_RISE));
  }
  cornerWalks.forEach(raiseWalk);
  cemeterySurface(mesh,drape,paths);
  // Triangulate concave parking outlines before clipping them to the terrain.
  for (const lot of parking) {
    // The full Minami-Wakkanai forecourt replaces this smaller parking surface.
    if(lot[0][0]===-3645.3&&lot[0][1]===178.9)continue;
    currentLot=lotFinish(lot,true);
    if(lot===mansionParking)currentLot.base=new T.Color(0x6d7074);   // 侯爵邸の駐車場はアスファルト
    if(shore.inside(currentLot.x,currentLot.z))Object.assign(currentLot,{base:quayConcrete.clone().multiplyScalar(1.14)});
    const outline = lot.map(([x,z]) => new T.Vector2(x,z));
    for (const tri of T.ShapeUtils.triangulateShape(outline, []))
      drape(tri.map(i => lot[i]), lot===komadoriLot?forecourt:yards,0,true);
  }
  drape(
    [
      [-4190, -1901],
      [-4141, -1927],
      [-4141, -1845],
      [-4190, -1845],
    ],
    yards,
  );
  drape(
    [
      [-4141, -1960],
      [-4107, -1960],
      [-4107, -1845],
      [-4141, -1845],
    ],
    yards,
  );
  drape(
    [
      [-4141, -1960],
      [-4141, -1927],
      [-4190, -1901],
      [-4190, -1911],
      [-4150, -1930],
    ],
    yards,
  );
  // Carry the same paving under the pavement edge, up to the station corner.
  drape([[-4190.7,-1911],[-4190,-1911],[-4190,-1896.4],[-4190.7,-1896.4]],yards,0,true);
  const lots=parking.slice();
  drape(mansionLawn,terminalLawns,0,true);
  for(const lawn of cornerLawns)drape(lawn,terminalLawns,0,true);
  for(const [color,poly] of [...airportPaving,...airportSlab,...noshappuPaving]){   // 空港の舗装。エプロンのコンクリートと歩道はアスファルトの上に重ねる
    currentLot={base:new T.Color(color),x:poly[0][0],z:poly[0][1]};
    lots.push(poly);
    for(const tri of T.ShapeUtils.triangulateShape(poly.map(p=>new T.Vector2(...p)),[]))drape(tri.map(i=>poly[i]),yards,0,true);
  }
  for(const [shade,poly] of [...depotPaving,...radarPaving,...gatePaving]){   // 油槽所と稚内分屯地の舗装(衛星写真)
    currentLot={base:quayConcrete.clone().multiplyScalar(shade),x:poly[0][0],z:poly[0][1]};
    lots.push(poly); drape(poly,yards,0,true);
  }
  shopPaving((poly,out)=>{if(out===yards)lots.push(poly);drape(poly,out)}, yards, paint);
  for(const poly of lotStrips){currentLot={base:new T.Color(0x585c60),x:poly[0][0],z:poly[0][1]};lots.push(poly);drape(poly,yards,0,true)}
  // Share the surveyed seam so there is no grass sliver between the two finishes.
  const plazaCorner=[-3649.5,204.25],streetCorner=[-3636.5,180.75];
  const stationLot=[plazaCorner,streetCorner,[-3650.25,173.85],[-3649.75,173.5],
    [-3678.75,158.25],[-3679.25,158.6],[-3685,155.55],[-3696.5,175.75]];
  const stationDrive=[[-3646.5,206],plazaCorner,streetCorner,[-3630.75,183.25],
    [-3642.25,203.25],[-3638.75,205.5],[-3641.25,209.5]];
  for(const [ring,out] of [[stationLot,forecourt],[stationDrive,asphalt]]){
    const contour=ring.map(([x,z])=>new T.Vector2(x,z));
    for(const tri of T.ShapeUtils.triangulateShape(contour,[]))drape(tri.map(i=>ring[i]),out);
  }
  // Hospital forecourt and parking on the north side. Follow the DEM.
  drape(
    [
      [-4381, -1503],
      [-4378, -1503],
      [-4378, -1495],
      [-4381, -1495],
    ],
    yards,
  );
  drape(
    [
      [-4430, -1514],
      [-4380, -1514],
      [-4380, -1471],
      [-4430, -1471],
    ],
    yards,
  );
  drape(
    [
      [-4387, -1472],
      [-4378, -1472],
      [-4378, -1452],
      [-4387, -1452],
    ],
    yards,
  );
  for (const z of [-1509, -1493, -1487])
    for (let i = 0; i <= 13; i++) {
      const x = -4422 + i * 2.6;
      drape(
        [
          [x, z],
          [x + 0.1, z],
          [x + 0.1, z + 5],
          [x, z + 5],
        ],
        paint,
      );
    }
  const pavement=[];
  const homes=new Set();
  const block=(x,z)=>Math.floor(x/32)*4096+Math.floor(z/32);
  for(const p of new Set([...tiles.values()].flat()))if(p.home){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)homes.add(block(p.x,p.z)+4096*i+j);
  }
  const markings = markingMask();
  for (const [width, kind, ref, ...flat] of roads) {
    // prepareStation joins the rotary. Keep its centreline for routing and
    // clearance, but let the station polygons supply the entire visible surface.
    const rotary=width===45 && flat[0]===-41974 && flat[1]===-19143 &&
      flat.at(-2)===-41974 && flat.at(-1)===-19143;
    // Stop the short service road at the inside edge of the quay.
    if (flat.length === 4 && flat[2] === -36207 && flat[3] === -15879) flat[3] = -15912;
    const w = width / 20;
    let pts = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i] / 10, flat[i + 1] / 10]);
    const landing=width===122&&flat.at(-2)===-42237&&flat.at(-1)===-4948;
    if(w<=12)pts=splitWalks(pts);
    const [x0,z0]=pts[0],[x1,z1]=pts.at(-1),hillTrack=isHillTrack(flat);   // 丘を下る新しい道は、歩道なしの細い道
    const side=Math.abs(x1-x0)>Math.abs(z1-z0)?(x1>x0?1:-1):(z1>z0?1:-1);

    const dirs = pts.slice(1).map(([x, z], i) => {
      const dx = x - pts[i][0],
        dz = z - pts[i][1],
        len = Math.hypot(dx, dz) || 1;
      return [dz / len, -dx / len];
    });
    const cross = pts.map(([x, z], i) => {
      const a = dirs[i - 1] || dirs[0],
        b = dirs[i] || a,
        d = Math.max(0.65, 1 + a[0] * b[0] + a[1] * b[1]);
      // Share one cross section at each end of the 7 m bridge, including
      // the approaches digitised in the opposite direction.
      if(width===70 && kind===2 && (i===0 || i===pts.length-1)){
        const west=x===-2665.5 && z===532.9;
        const east=x===-2643.8 && z===539.6;
        if(west || east){
          const [dx,dz]=west?[5.9,1.8]:[2.4,1];
          const nx=dz/Math.hypot(dx,dz)+6.7/Math.hypot(21.7,6.7);
          const nz=-dx/Math.hypot(dx,dz)-21.7/Math.hypot(21.7,6.7);
          const scale=2*Math.sign(a[0]*nx+a[1]*nz)/(nx*nx+nz*nz);
          return v=>[x+v*nx*scale,z+v*nz*scale];
        }
      }
      if(landing){
        const t=Math.min(1,Math.hypot(x-x1,z-z1)/38);
        const blend=1-t*t*(3-2*t);
        // The edge stripe sits 0.88 m inside the bridge parapet.
        return v=>{
          const d0=Math.abs(v);
          const target=d0>=w?4.48:(d0<1?d0:3.6+d0-(w-.395));
          const offset=v+blend*Math.sign(v)*(target-d0);
          return [x+offset*(a[0]+b[0])/d,z+offset*(a[1]+b[1])/d];
        };
      }
      return (n) => {
        const v = bendOffset(flat, i, w, sidewalkWidth(w, kind), n);
        return [x + (v * (a[0] + b[0])) / d, z + (v * (a[1] + b[1])) / d];
      };
    });
    // Share both corners with the 6 m access road, including on slopes.
    if(flat[0]===-4682.5045&&flat[1]===32600.7693){
      const left=cross[0](-w),right=cross[0](w);
      const back=[-468.5,3206],far=[-421.25,3239];
      drape([[-493,3243.75],left,back],asphalt);
      drape([left,right,far,back],asphalt);
      drape([right,[-445.25,3275.25],far],asphalt);
    }
    for (let i = 1; i < pts.length; i++) {
      const a = cross[i - 1],
        b = cross[i];
      // Two square road ends meet at the drawn corner. Stop both at its edges.
      const lane=(p,q,m)=>p[0]===-4565.7&&p[1]===-2269?v=>{
        const [x,z]=m(v),[u,w]=q(v),k=u-x>40?.093:.121;
        return [x+(u-x)*k,z+(w-z)*k];
      }:m;
      const from=lane(pts[i-1],b,a),to=lane(pts[i],a,b);
      const strip = (l, r, out) => drape([from(l), from(r), to(r), to(l)], out);
      if(rotary){
        const segment=markings.add(a,b,w,0);
        if(segment)segment.walk=0;
        continue;
      }
      strip(-w, w, asphalt);
      const x=(pts[i-1][0]+pts[i][0])/2,z=(pts[i-1][1]+pts[i][1])/2;
      const rural=w<=12&&countryWalks.some(ring=>inside(x,z,ring));
      const bare=!rural&&kind!==2&&!ref&&width<=74&&
        (homes.has(block(x,z))||homes.has(block(...pts[i-1]))||homes.has(block(...pts[i])));
      const r=markings.add(a,b,w,bare?0:kind);
      if(!r)continue;
      r.walk=bare||hillTrack?0:rural?2.05:sidewalkWidth(w,kind);
      r.walkSide=rural?side:0;
      if(landing){
        const edge=p=>Math.hypot(p(w)[0]-p(0)[0],p(w)[1]-p(0)[1]);
        r.landing=[edge(a),edge(b)];
      }
      if(!r.walk)continue;
      if(rural)strip(side*w,side*(w+r.walk),sidewalks);
      else strip(-w-r.walk,w+r.walk,sidewalks);
    }
  }
  const arms=markings.draw(drape,paint);
  const grain = asphaltGrain();
  // 幅のすり付けと、道が分かれる所の形。駅前・手で作った角・墓地の角・空港などの、別に形を決めた所はそのまま
  const drawn=[[-4215,-4128,-2004,-1900],[-4855,-4765,-1871,-1791],[-4198,-4157,-1852,-1826],[-4104,-4084,-1661,-1641],[-4163,-4140,-2299,-2066],[-3690,-3625,150,212],[-4575,-4555,-2280,-2258],[-500,-410,3195,3285]];
  const fork=(x,z)=>Math.hypot(x+4085.9,z+2280.4)<3;
  // 太い道から 2 本に分かれる所の北側。ふちを 1 本のゆるい線にする
  const forkWest={pave:[[-4148,-388.8],[-4154.27,-384.03],[-4154.85,-384.8],[-4148.3,-389.4]],kerb:[[-4147.97,-375.38],[-4149.68,-377.8],[-4151.19,-380.29],[-4152.57,-382.8],[-4153.88,-385.33],[-4155.19,-387.82],[-4156.56,-390.25],[-4158.06,-392.6],[-4159.13,-394.12],[-4159.97,-395.29],[-4160.69,-396.24],[-4161.43,-397.12],[-4162.3,-398.06],[-4163.41,-399.21],[-4164.9,-400.72]],back:[[-4166.64,-398.99],[-4165.35,-397.64],[-4164.06,-396.15],[-4162.81,-394.49],[-4161.64,-392.65],[-4160.6,-390.6],[-4159.09,-387.5],[-4157.54,-384.58],[-4155.91,-381.78],[-4154.18,-379.06],[-4152.31,-376.35],[-4150.27,-373.61]]},forkSouth={from:7,kerb:[[-4138.75,-395.86],[-4140.88,-394.37],[-4141.61,-393.93],[-4142.27,-393.68],[-4142.89,-393.63],[-4143.47,-393.78],[-4144.05,-394.15],[-4144.63,-394.73],[-4145.25,-395.53],[-4145.86,-396.45],[-4146.39,-397.39],[-4146.89,-398.54],[-4147.46,-400.13],[-4148.16,-402.37],[-4149.07,-405.48]],back:[[-4146.72,-406.16],[-4145.8,-403.18],[-4144.94,-400.91],[-4144.15,-399.23],[-4143.39,-398.03],[-4142.64,-397.19],[-4141.9,-396.6],[-4140.6,-396.1],[-4139.1,-396.2]],tip:[[-4143.3,-392.7],[-4140.88,-394.37],[-4141.61,-393.93],[-4142.27,-393.68],[-4142.89,-393.63],[-4143.47,-393.78],[-4144.05,-394.15],[-4144.63,-394.73],[-4145.25,-395.53]]},atWest=(x,z)=>Math.hypot(x+4148.2,z+389.1)<1;
  const round=roundCorners(markings.all,{railDistance,drape,asphalt,paint,raise:raiseWalk,shapes:[forkWest,forkSouth],corners:(x,z)=>Math.hypot(x+4145,z+389)<8,
    skip:(x,z,a,b)=>!!a&&atWest(x,z)&&[a,b].some(r=>r.w>8)&&[a,b].some(r=>r.w<4&&Math.min(r.x,r.u)<-4190)||!!a&&Math.hypot(x+4142.6,z+389.5)<1&&[a,b].some(r=>r.w>5&&r.w<8)||drawn.some(([l,r,t,d])=>x>l&&x<r&&z>t&&z<d)||!!a&&fork(x,z)&&!(a.w<4&&!a.kind&&b.w>6||b.w<4&&!b.kind&&a.w>6)});
  markings.round=round;
  markings.curb=curbs(root,markings.all,tiles,lots,height,grain,markings.ramps,railDistance,inPatch,shore.inside,{plan:gate=>{round.plan(gate);round.repaint(markings.edges,markings.dashes)}});
  bridgeRails(root,markings.all,height);
  const kerbLift=markings.curb.lift;
  markings.curb.lift=(x,z)=>{
    const k=round.at(x,z);
    return k==='tip'?0:Math.max(kerbLift(x,z),lawnRise(x,z),k?WALK_RISE:0);
  };
  markings.signals=trafficLights(root,arms,(x,z)=>height(x,z)+markings.curb.lift(x,z),false,round.back);
  for (const [arr, tint, n] of [
    [gravel, 0xa29d92, 1.6],
    [sidewalks, 0x808588, 1.75],
    [terminalPaving, 0x62676b, 1.35],
    [terminalLawns, 0x799357, 1.35],
    [yards, 0x696e72, 1.5],
    [asphalt, 0x515559, 2],
    [forecourt, 0x585c60, 2.2],
    [walkExtension, 0x808588, 2.4],
    [islands, 0x557944, 2.6],
    [kerbs, 0xa7a59f, 2.7],
    [cornerTops, 0x808588, 2.41],
    [cornerFaces, 0x85837e, 2.42],
    [paint, 0xeeeadd, 3],
  ]) {
    const cells = new Map();
    for (let i = 0; i < arr.length; i += 9) {
      const id = Math.floor(arr[i] / 512) * 256 + Math.floor(arr[i + 2] / 512);
      if (!cells.has(id)) cells.set(id, []);
      const cell = cells.get(id);
      if(arr===yards)(cell.finishes??=[]).push(finishes[i/9]);
      for (let j = 0; j < 9; j++) cell.push(arr[i + j]);
    }
    arr.length = 0;
    for (const cell of cells.values()) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(cell, 3));
      geo.computeVertexNormals();
      if(arr===asphalt)smoothSlopes(geo);   // 丘の新しい道の曲がり角
      const map = arr === paint ? null : grain;
      if (map) {
        const uv = new Float32Array(cell.length/3*2);
        for (let i=0,j=0; i<cell.length; i+=3) {
          uv[j++] = cell[i]/7;
          uv[j++] = cell[i+2]/7;
        }
        geo.setAttribute('uv',new T.BufferAttribute(uv,2));
      }
      const part=mesh(
        geo,
        new T.MeshLambertMaterial({
          map, color: tint,
          side: T.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -n,
          polygonOffsetUnits: -n,
        }),
      );
      // Loose stones: the same grain, finer and with far more contrast.
      if(arr===gravel)part.material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          diffuseColor.rgb*=1.+(texture2D(map,vMapUv*.34).r-.875)*3.4+(texture2D(map,vMapUv*1.7).r-.875)*1.6;`);
      };
      if(arr===yards)parkingFinish(geo,part.material,cell,cell.finishes);
      part.renderOrder=n;
      geo.computeBoundingBox();
      pavement.push([part,n===3?350:700]);
    }
  }
  // 街灯の光: 自車のまわり 1 km ぶんの「明るさの地図」(2 m ごと)を作り、路面・歩道・駐車場・草地を、その面の色のまま照らす。
  // 本物のライトを何百個も置かずに済む。128 m 進むたびに作り直す
  const LAMP_N=512,LAMP_SIZE=1024,lampData=new Uint8Array(LAMP_N*LAMP_N);
  const lampMap=new T.DataTexture(lampData,LAMP_N,LAMP_N,T.RedFormat);
  lampMap.minFilter=lampMap.magFilter=T.LinearFilter;
  const lampUniforms={lampMap:{value:lampMap},lampCentre:{value:new T.Vector2(1e9,1e9)},lampOn:{value:0}};
  let lampList=[];
  function lampPools(x,z){
    const c=lampUniforms.lampCentre.value;
    if(Math.abs(c.x-x)<128&&Math.abs(c.y-z)<128)return;
    c.set(Math.round(x/64)*64,Math.round(z/64)*64);
    const sum=new Float32Array(LAMP_N*LAMP_N),half=LAMP_SIZE/2,step=LAMP_SIZE/LAMP_N;
    for(const p of lampList){
      const u=(p.x-c.x+half)/step-.5,v=(p.z-c.y+half)/step-.5;
      if(u<-16||v<-16||u>LAMP_N+16||v>LAMP_N+16)continue;
      // 高さ 9 m の灯具の真下を 1 として、離れるほど急に暗く。32 m で 0
      for(let j=Math.max(0,Math.ceil(v-16));j<=Math.min(LAMP_N-1,v+16);j++)for(let i=Math.max(0,Math.ceil(u-16));i<=Math.min(LAMP_N-1,u+16);i++){
        const d2=((i-u)**2+(j-v)**2)*step*step;
        if(d2<1024)sum[i+j*LAMP_N]+=Math.pow(1+d2/90,-1.5)*(1-d2/1024);
      }
    }
    for(let k=0;k<sum.length;k++)lampData[k]=255*(1-Math.exp(-sum[k]*1.1));   // 重なっても明るくなりすぎない
    lampMap.needsUpdate=true;
  }
  markings.lit=material=>{
    if(material.userData.lampLit)return;
    material.userData.lampLit=true;
    const before=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-lamps';
    material.onBeforeCompile=(shader,renderer)=>{
      before.call(material,shader,renderer);
      Object.assign(shader.uniforms,lampUniforms);
      shader.vertexShader='varying vec2 lampAt;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n lampAt=(modelMatrix*vec4(transformed,1.)).xz;');
      shader.fragmentShader='varying vec2 lampAt; uniform sampler2D lampMap; uniform vec2 lampCentre; uniform float lampOn;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if(lampOn>0.){
          vec2 lq=(lampAt-lampCentre)/${LAMP_SIZE}.+.5,le=abs(lq-.5);
          float pool=texture2D(lampMap,lq).r*(1.-smoothstep(.42,.5,max(le.x,le.y)));
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.44)*pool*lampOn;
        }`);
    };
    material.needsUpdate=true;
  };
  markings.bakeLights=lamps=>{
    lampList=lamps;
    markings.lit(markings.curb.material);
    for(const [part] of pavement)markings.lit(part.material);
  };
  markings.lighting=on=>{lampUniforms.lampOn.value=on?1.15:0};
  markings.update=(camera,aerial,view)=>{
    if(lampUniforms.lampOn.value)lampPools(camera.position.x,camera.position.z);
    for(const [part,range] of pavement)
      part.visible=(aerial||part.geometry.boundingBox.distanceToPoint(camera.position)<range)&&(!view||view.intersectsBox(part.geometry.boundingBox));
  };
  return markings;
}

// The recessed east side of DCM leaves room for the curved service road.
// Use the same rectangles for the building, parcel paint and vehicle collision.
const dcmBlocks=[
  [-25195,16265,710,870,0,1],
  [-24765,15975,150,290,0,1]
];
const purificationSite=[[-299.75,1385.25],[-385.75,1279],[-324.25,1234.25],[-254.5,1334.75]];
const universitySite=[[-1002.75,2015.75],[-1008.75,1874.25],[-834,1850.5],[-805.5,1895],[-821.75,1974.5]];
const landfillSite=[[-1565.25,3249],[-1504.25,3259.75],[-1473.75,3110.75],[-1535.75,3099.5]];
const teishinkaiSite=[[-2704,1392],[-2703.25,1487.25],[-2522,1490],[-2521,1397.5]];

function shinkoStore(root,cube,x,z,w,d,yaw,ground,top,roofColor,entrance){
  const parts=[];
  function box(u,b,v,W,H,D,col){parts.push([u,b+H/2,v,W,H,D,col]);}
  const front=-d/2;
  box(0,ground-3,0,w,top-ground+3,d,0xe4e3dd);
  box(0,top,0,w,.43,d,roofColor);
  if(entrance){
    const band=w*.6;
    box(0,ground-.5,front-.08,band,4.1,.16,0x343d44);
    for(let i=0;i<12;i++){
      const u=(i-5.5)*band/12;
      box(u,ground+.12,front-.18,band/12-.12,3.24,.08,i===5||i===6?0x384750:0x637783);
    }
    box(0,ground+3.6,front-.92,band+1,.35,2,roofColor);
  }
  const mesh=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),parts.length);
  const obj=new T.Object3D();
  parts.forEach(([u,b,v,W,H,D,col],i)=>{
    obj.position.set(u,b,v);obj.scale.set(W,H,D);obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,new T.Color(col));
  });
  mesh.position.set(x,0,z);
  mesh.rotation.y=-yaw;
  root.add(mesh);
}

// Keys are the building centres in wakkanai-town.bin (decimetres).
// Floor counts come from the town data. Floor spacing and colours are illustrative.
// Rectangular three-storey blocks. Town coordinates and sizes are decimetres.
const whiteBlocks=[
  [-25496,9949,720,240,-2,3],
  [-25564,10415,590,180,-2,3],
  [-25339,10186,398,125,1,3],
  [-25232,10812,426,328,-2,3],
  [-9080,12625,650,225,1,3],
  [-8675,12134,211,440,1,3],
  [-9137,12290,476,129,1,3],
  [-9107,11989,517,149,1,3],
  // Three blocks squared to the avenue on their west side.
  [-17531,7408,175,535,-1.56,3],
  [-17819,7296,234,275,-1.56,3],
  [-18051,7445,114,563,-1.56,3]
];
const featured = new Map([
  ...whiteBlocks.map(([x,z])=>[x+','+z,[3.25,0xe6e5e1,4.5]]),
  ['-48167,-18378', [3.25, 0xe6e5e1, 4.5, 2]], // 墓地の角。4 つめは階数
  ['-42383,-22749', [3.15, 0xcccccc]], // HOTEL TRUNK WAKKANAI
  ...hillBuildings.map(([x,z])=>[x+','+z,[3.3,hillBrown]]),
]);

// Local +X is the short end nearest the intersection, +Z faces the street.
function dormyInn(root,cube,x,y,z,angle){
  const parts=[],ivory=0xbcb1a2,sand=0xa48b6b,taupe=0x766355,
    trim=0xe2ded1,shadow=0x534840,roof=0x686968,blue=0x244b8b;
  const glass=[0x445463,0x4d5c67,0x3b4651,0x536470];
  function box(u,b,v,w,h,d,color){
    parts.push([u,b+h/2,v,w,h,d,color]);
  }
  box(0,-2,0,42,8.6,23,taupe);
  box(0,6.6,0,42,21.95,23,sand);
  box(0,28.55,0,42,3.4,23,ivory);
  box(0,31.95,0,42.24,.22,23.24,roof);
  for(const side of [-1,1]){
    // Frames and glass share one instanced draw call with the facade.
    function pane(end,u,b,w,h,color){
      const panel=(offset,W,H,B,tint)=>end?
        box(side*(21+offset),B,u,.08,H,W,tint):
        box(u,B,side*(11.5+offset),W,H,.08,tint);
      panel(.05,w,h,b,trim);
      panel(.105,w-.24,h-.24,b+.12,color);
    }
    for(const k of [-1,1]){
      box(k*17.48,6.6,side*11.57,7.08,25.35,.2,ivory);
      box(k*17.48,29.12,side*11.74,5.86,1.96,.1,glass[0]);
      box(k*12.36,3.5,side*11.56,3.0,24.9,.18,shadow);
      for(let i=0;i<8;i++){
        const b=3.6+3.12*i;
        box(k*12.36,b,side*12.15,3.14,.19,1.54,roof);
        box(k*12.36,b+.16,side*12.84,3.15,.91,.14,sand);
        box(k*12.36,b+1.2,side*11.7,1.48,1.68,.13,glass[2]);
      }
      box(k*12.36,28.22,side*12.12,3.25,.24,1.65,ivory);
      box(k*5.95,3.55,side*11.73,.32,28.35,.53,ivory);
      box(side*21.09,6.6,k*10.92,.28,25.35,1.23,ivory);
      box(side*21.12,29.06,k*5.55,.28,2.13,9.56,glass[0]);
    }
    for(let i=0;i<8;i++){
      const b=4.36+3.12*i;
      for(let j=0;j<8;j++)pane(false,(j-3.5)*2.8,b,1.67,1.62,glass[(i+3*j)%4]);
      for(let j=0;j<5;j++)pane(true,(j-2)*4.1,b,2.08,1.7,glass[(i+j*3)%4]);
    }
    box(side*21.25,3.45,2.05,.54,28.5,.68,ivory);
    for(let j=0;j<8;j++)pane(false,-17.5+j*4.2,.43,3.54,2.45,glass[2]);
    for(let j=0;j<4;j++)pane(true,-8+j*4.1,.43,3.55,2.45,glass[2]);
  }
  // Dark entrance canopy, projecting sign and unlettered roof boards.
  box(16.5,-.4,11.65,8.9,3.8,.45,shadow);
  box(16.4,.08,11.94,4.7,2.86,.18,glass[0]);
  box(16.4,0,12.07,.14,3,.12,shadow);
  box(16.55,3.15,12.68,10.28,.57,3.65,0x392f2b);
  for(const u of [12,21])box(u,-.6,14.06,.4,3.8,.4,shadow);
  box(21.68,21.52,10.26,1.28,3.58,1.28,trim);
  box(21.68,12.82,10.26,1.28,8.7,1.28,blue);
  box(15,32.17,10.92,11.9,2.65,.38,blue);
  box(20.76,32.17,.24,.38,2.65,21.08,blue);
  box(15,32.17,-10.45,11.9,2.65,.38,blue);
  box(-19.35,32.17,0,.4,1.94,20.8,blue);
  box(-3,32.17,-2,12,1.66,7,0x93928d);
  for(const u of [-6,0]){
    box(u,33.83,-2,4.8,1.06,3.4,0xb4b2aa);
    box(u,34.04,-.26,4.38,.6,.12,shadow);
  }
  for(const u of [5,6.2])box(u,32.17,-3,.11,u===5?4:3,.11,roof);
  const batch=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),parts.length);
  const obj=new T.Object3D();
  parts.forEach(([u,b,v,w,h,d,color],i)=>{
    obj.position.set(u,b,v);obj.scale.set(w,h,d);obj.updateMatrix();
    batch.setMatrixAt(i,obj.matrix);batch.setColorAt(i,new T.Color(color));
  });
  batch.position.set(x,y,z);
  batch.rotation.y=-(angle+Math.PI/2);
  batch.name='ドーミーイン稚内';
  root.add(batch);
}

function featuredBuilding(root, box, roof, style, floors, x, y, z, w, d, angle) {
  const [pitch, tint, foundation=2] = style;
  const h = floors * pitch + 0.45;
  const group = new T.Group();
  group.position.set(x, y, z);
  group.rotation.y = -angle;
  const wall = new T.MeshLambertMaterial({ color: tint });
  const glass = new T.MeshLambertMaterial({ color: 0x646464 });
  function part(mat, width, height, depth, elevation) {
    const obj = new T.Mesh(box, mat);
    obj.scale.set(width, height, depth);
    obj.position.y = elevation;
    group.add(obj);
  }
  part(wall, w, h + foundation, d, (h - foundation) / 2);
  part(roof, w + 0.45, 0.42, d + 0.45, h + 0.18);
  const windows = [];
  for (const side of [-1, 1]) {
    for (const across of [true, false]) {
      const length = across ? w : d;
      const count = Math.max(1, Math.floor(length / 3.6));
      const step = length / count;
      for (let j = 0; j < floors; j++)
        for (let k = 0; k < count; k++) {
          const u = (k + 0.5) * step - length / 2;
          const transform = new T.Matrix4().makeScale(
            across ? step * 0.7 : 0.12,
            pitch * 0.46,
            across ? 0.12 : step * 0.7,
          );
          transform.setPosition(across ? u : (side * w) / 2, (j + 0.55) * pitch, across ? (side * d) / 2 : u);
          windows.push(transform);
        }
    }
  }
  const panes = new T.InstancedMesh(box, glass, windows.length);
  windows.forEach((matrix, i) => panes.setMatrixAt(i, matrix));
  group.add(panes);
  root.add(group);
}

// Existing town footprints keyed in decimetres. See docs/wakkanai-landmarks.md.
const addressPlaces=new Map([
  ['-36659,1365','稚内海員会館'],
  ['-43101,-23087','ホテルサハリン'],
  ['-43148,-20412','ドーミーイン稚内'],
  ['-43093,-22809','HOTEL TRUNK WAKKANAI'],
  ['-72223,-23480','稚内温泉 童夢'],
  ['-41410,-4443','稚内消防署'],
  ['-26386,443','稚内市終末処理場'],
  ['-14353,31564','稚内リサイクルセンター'],
  ...dcmBlocks.map(([x,z])=>[x+','+z,'DCM稚内店']),
  ['-24375,15987','ツルハドラッグ'],
  ['-25589,5327','JA北宗谷 稚内支所'],
  ['-40682,-15427','稚内漁業協同組合'],
  ['-42990,-18274','稚内信用金庫 本店'],
  ['-59830,-44952','稚内分屯地'],
  ['-44169,-17997','北海道銀行 稚内支店'],
  ['-42902,-19337','北洋銀行 稚内支店'],
]);
// The survey box runs backwards. Local +Z faces the station forecourt.
function seamenHall(root,x,y,z,w,d,yaw){
  const group=new T.Group();
  group.name='稚内海員会館';
  group.position.set(x,y,z);
  group.rotation.y=-yaw;
  root.add(group);
  const f=d/2;
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const ctx=tile.getContext('2d');
  ctx.fillStyle='#80594e';
  ctx.fillRect(0,0,256,256);
  for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
    ctx.fillStyle=['#844d3d','#864f40','#854b3b','#7f493a'][(i*17+j*23+i*j+100)%4];
    ctx.fillRect(i*32+(j%2)*16,j*16,30,14);
  }
  const map=new T.CanvasTexture(tile);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const brick=new T.MeshLambertMaterial({map});
  function wall(u,v,b,width,depth,h){
    const geo=new T.BoxGeometry(width,h,depth),{uv,normal}=geo.attributes;
    for(let i=0;i<uv.count;i++){
      const span=normal.getX(i)?depth:width;
      uv.setXY(i,uv.getX(i)*span/1.6,uv.getY(i)*(normal.getY(i)?depth:h)/1.6);
    }
    const m=new T.Mesh(geo,brick);
    m.position.set(u,b+h/2,v);
    group.add(m);
  }
  const parts=[],frame=0x363537,cap=0x575452;
  const box=(u,b,v,W,H,D,color)=>parts.push([u,b+H/2,v,W,H,D,color]);
  wall(0,-.6,-1,w,d-2,12.15);
  wall(-7,f-.5,6.85,w-14,1,5.4);
  wall(18.15,f-.73,6.85,13.95,.7,4.7);
  box(0,11.55,-.58,w+.12,.18,d-1,cap);
  box(-7,12.25,f-.5,w-13.9,.12,1.12,cap);
  for(const u of [-24.55,-16.9,-10.9,-4.9,2.2,10.5,24.45])
    wall(u,f-.54,-1,1.04,1,7.87);
  wall(-14,f-.58,4.05,21.1,.9,.57);
  const glass=[0x424749,0x576368,0x657075,0x495257];
  function grid(u,b,v,W,H,n,m){
    box(u,b,v,W,H,.1,frame);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++)
      box(u-W/2+(i+.5)*W/n,b+j*H/m+.065,v+.075,W/n-.11,H/m-.12,.07,glass[(i*7+j*3+i*j)%4]);
  }
  for(let i=0;i<12;i++){
    const u=-15.35+i*3.38;
    grid(u,8.02,u<11?f+.06:f-.32,1.22,2.56,1,1);
  }
  grid(-20.75,8.03,f+.06,5.55,2.45,2,1);
  grid(-11,4.65,f-1.03,26,2.12,8,1);
  grid(3.75,.14,f-1.03,39.6,3.68,21,2);
  grid(6.33,.08,f-.54,7.16,6.75,4,4);
  grid(17.43,.08,f-.95,12.72,6.75,7,4);
  // Recessed entrance behind the two-storey brick frame.
  grid(-5.08,-.2,f+.12,23.58,5.13,17,4);
  grid(-8.25,-.14,f+.28,2.74,2.85,4,1);
  box(-8.25,2.72,f+.48,3.18,.14,1.08,cap);
  for(const side of [-1,1])for(let j=0;j<3;j++)
    for(let i=0;i<6;i++)box(side*(w/2+.035),1.22+j*3.58,-8.4+i*2.83, .09,1.82,1.34,glass[(i+j)%4]);
  for(let j=0;j<3;j++)for(let i=0;i<12;i++)
    box(-21.45+3.9*i,1.22+j*3.58,-d/2-.035,1.4,1.82,.09,glass[(i+j)%4]);
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
  const m=new T.Object3D();
  parts.forEach(([u,b,v,W,H,D,color],i)=>{
    m.position.set(u,b,v);m.scale.set(W,H,D);m.updateMatrix();
    batch.setMatrixAt(i,m.matrix);batch.setColorAt(i,new T.Color(color));
  });
  group.add(batch);
}

// Three school wings on a common axis. The last two rectangles form the T.
const schoolAngle=.083;
const schoolPlan=[[-52,50,21,48],[-4,48,-44,-17],[-47.5,43,-6,4],[16,24.5,4,19]];
function schoolPoint(u,v){
  const c=Math.cos(schoolAngle),s=Math.sin(schoolAngle);
  return [-4120+c*u-s*v,410+s*u+c*v];
}
const schoolBlocks=schoolPlan.map(([l,r,a,b])=>{
  const [x,z]=schoolPoint((l+r)/2,(a+b)/2);
  return [10*x,10*z,10*(r-l),10*(b-a),100*schoolAngle,3];
});

function middleSchool(root,height){
  const parts=[],wall=0xe1e1dc,roof=0x777e83;
  const add=(u,y,v,w,h,d,color)=>parts.push([u,y,v,w,h,d,color]);
  const levels=schoolPlan.map(([l,r,a,b])=>{
    const samples=[];
    for(const u of [l,(l+r)/2,r])for(const v of [a,(a+b)/2,b])
      samples.push(height(...schoolPoint(u,v)));
    return Math.max(...samples)-.45;
  });
  levels[2]=levels[3]=Math.max(levels[2],levels[3]);
  schoolPlan.forEach(([l,r,a,b],i)=>{
    const y=levels[i],u=(l+r)/2,v=(a+b)/2,w=r-l,d=b-a;
    add(u,y+2.4,v,w,16.8,d,wall);
    add(u,y+10.96,v,w,.32,d,roof);
    function windows(start,end,fixed,along){
      const n=Math.floor((end-start)/3.65);
      for(let j=0;j<n;j++){
        const p=start+(j+.5)*(end-start)/n;
        const x=along?p:fixed,z=along?fixed:p;
        const span=(end-start)/n-.58;
        for(let floor=0;floor<3;floor++){
          const mid=y+1.9+3.55*floor;
          add(x,mid,z,along?span:.14,1.86,along ? .14:span,0x536370);
          add(x,mid,z,along ? .09:.18,1.86,along ? .18:.09,wall);
        }
      }
    }
    if(i!==3)windows(l,r,a,true);
    if(i===2){
      windows(l,16,b,true);
      windows(24.5,r,b,true);
    }else windows(l,r,b,true);
    windows(a,b,l,false);
    windows(a,b,r,false);
  });
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
  const obj=new T.Object3D();
  parts.forEach(([u,y,v,w,h,d,color],i)=>{
    obj.position.set(u,y,v);obj.scale.set(w,h,d);obj.updateMatrix();
    batch.setMatrixAt(i,obj.matrix);batch.setColorAt(i,new T.Color(color));
  });
  batch.position.set(-4120,0,410);
  batch.rotation.y=-schoolAngle;
  batch.name='中学校';
  root.add(batch);
}

function buildTown(root, houses, height, rand, roads) {
  middleSchool(root,height);
  const namedBuildings=[];
  const blocks = new Map(),
    clusters = new Map();
  const key = (i, j) => i * 4096 + j;
  const box = new T.BoxGeometry(),
    roof = new T.MeshLambertMaterial({ color: ROOF });
  for (const house of houses) {
    const [X, Z, L, D, A, levels]=house;
    // Removed footprints retain a zero width to preserve the height RNG sequence.
    if (!L || isShop(X, Z)) {
      if (!levels) rand();
      continue;
    }
    if (X === -41500 && Z === -18892) continue;
    if (X === -44298 && Z === -14656) continue;
    if (X === -44496 && Z === -15014) {
      rand();
      continue;
    }
    if (X === -40947 && Z === -18694) {
      rand(); // Preserve the sequence used for the other buildings' heights.
      continue;
    }
    // The rectangular footprint at the dome corner slightly overhangs the seawall.
    const inset = X === -42575 && Z === -23391 ? 1.5 : 0;
    const x = X / 10 - inset,
      z = Z / 10 + inset,
      w = L / 10,
      d = D / 10,
      a = A / 100,
      y = height(x, z);
    if (y < 0.5) continue;
    const r = Math.hypot(w, d) / 2 + 1,
      c = Math.cos(a),
      s = Math.sin(a);
    const rect = [x, z, w / 2, d / 2, c, s];
    const name=addressPlaces.get(X+','+Z);
    if(name)namedBuildings.push([name,...rect]);
    for (let i = Math.floor((x - r) / 40); i <= Math.floor((x + r) / 40); i++)
      for (let j = Math.floor((z - r) / 40); j <= Math.floor((z + r) / 40); j++) {
        const id = key(i, j);
        if (!blocks.has(id)) blocks.set(id, []);
        blocks.get(id).push(rect);
      }
    if(schoolBlocks.includes(house))continue; // Collision registered above.
    if(X===-24375&&Z===15987){
      if(!levels)rand();
      const ground=height(x,z-w/2);
      shinkoStore(root,box,x,z,d,w,a-Math.PI/2,ground,ground+6.2,0xad3034,true);
      continue;
    }
    if(name==='DCM稚内店'){
      const ground=height(-2519.5,1583);
      shinkoStore(root,box,x,z,w,d,a,ground,ground+9.6,0x777d82,X===dcmBlocks[0][0]);
      continue;
    }
    if(X===-36659 && Z===1365){
      seamenHall(root,x,y,z,w,d,a+Math.PI);
      continue;
    }
    if (drawnHouses.has(X + ',' + Z)) {
      if (!levels) rand();   // drawn with the shops; the footprint above still blocks
      continue;
    }
    if(X===-43148 && Z===-20412){
      dormyInn(root,box,x,y,z,a);
      continue;
    }
    const style = featured.get(X + ',' + Z);
    const storeys = levels || style?.[3];
    if (style && storeys) {
      if (!levels) rand();   // 他の建物の階数がずれないように
      // Keep ground-floor sills clear on the uphill ends of these four wings.
      let base=y;
      if(X===-9080&&Z===12625||X===-8675&&Z===12134||
         X===-9137&&Z===12290||X===-9107&&Z===11989){
        for(const u of [-w/2,0,w/2])for(const v of [-d/2,d/2])
          base=Math.max(base,height(x+c*u-s*v,z+s*u+c*v)-.5);
      }
      featuredBuilding(root, box, roof, style, storeys, x, base, z, w, d, a);
      continue;
    }
    const id = key(Math.floor(x / 480), Math.floor(z / 480));
    if (!clusters.has(id)) clusters.set(id, []);
    const floors = levels || (w * d > 340 ? 2 + Math.floor(rand() * 3) : rand() < 0.24 ? 1 : 2);
    // The two shops facing the station: two storeys, see plainShops.
    const shop = plainShops.has(X + ',' + Z);
    clusters.get(id).push([x, y, z, w, d, a, 3.05 * (shop ? 2 : floors) + 0.45]);
  }
  const updateHomes=neighbourhoods(root, clusters, box, roads);
  const blocked = (x, z, r) =>
    blocks
      .get(key(Math.floor(x / 40), Math.floor(z / 40)))
      ?.some(
        ([u, v, w, d, c, s]) =>
          Math.abs((x - u) * c + (z - v) * s) < w + r && Math.abs((z - v) * c - (x - u) * s) < d + r,
      ) ?? false;
  return {blocked,updateHomes,namedBuildings};
}

const cemeteryBoundary=[[-4835.25,-1703.5],[-4778.5,-1600.75],[-4724,-1555.75],[-4687,-1524.5],[-4622.75,-1558.25],[-4628,-1703.75],[-4669.75,-1792.5],[-4711.5,-1830.25],[-4786.5,-1835.5],[-4793,-1821.5],[-4822.25,-1802]];
function cemetery(x,z){
  if(x< -4836||x> -4622||z< -1836||z> -1524)return false;
  let hit=false;
  for(let i=0,j=cemeteryBoundary.length-1;i<cemeteryBoundary.length;j=i++){
    const [a,b]=cemeteryBoundary[i],[c,d]=cemeteryBoundary[j];
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit;
  }
  return hit;
}

// Keep the seven surveyed paths out of traffic, road markings and kerbs.
function extractPaths(roads){
  const paths=[];
  for(let i=roads.length-1;i>=0;i--){
    const road=roads[i];
    if(road[0]!==40||road[1]!==0)continue;
    const points=[];
    for(let j=3;j<road.length;j+=2)points.push([road[j]/10,road[j+1]/10]);
    if(points.filter(([x,z])=>cemetery(x,z)).length>points.length/2){
      paths.push(points);
      roads.splice(i,1);
    }
  }
  return paths;
}

function cemeterySurface(mesh,drape,paths){
  const segments=[],walk=[],plots=[],colors=[];
  for(const path of paths)for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[a,b]=path[i],dx=a-x,dz=b-z,len=Math.hypot(dx,dz);
    if(!len)continue;
    segments.push([x,z,dx,dz,len*len]);
    const u=dx/len,v=dz/len;
    const point=(s,t)=>[x+s*u-t*v,z+s*v+t*u];
    drape([point(-.25,-.92),point(-.25,.92),point(len+.25,.92),point(len+.25,-.92)],walk);
  }
  // Round the two joints of the relaid corner.
  for(const [x,z] of pathJoints)
    drape(Array.from({length:12},(_,i)=>[x+.92*Math.cos(i*Math.PI/6),z+.92*Math.sin(i*Math.PI/6)]),walk);
  const gray=[0x898b89,0x969895,0x818583,0xa2a3a0].map(n=>new T.Color(n));
  // Flat 2.4 m squares with wider aisles between groups of rows.
  const angle=-.36,c=Math.cos(angle),s=Math.sin(angle);
  for(let i=-58;i<=58;i++)for(let j=-65;j<=65;j++){
    const u=i*2.85+Math.floor(i/8)*1.6,v=j*2.85+Math.floor(j/4)*1.35;
    const x=-4729+c*u-s*v,z=-1680+s*u+c*v;
    if(!cemetery(x,z))continue;
    const quad=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[x+1.2*(a*c-b*s),z+1.2*(a*s+b*c)]);
    if(!quad.every(p=>cemetery(...p)))continue;
    if(quad.some(p=>onClosedCorner(...p)||onCornerLot(...p)))continue;
    if(segments.some(([a,b,dx,dz,l])=>{
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/l));
      return (x-a-t*dx)**2+(z-b-t*dz)**2<2.85**2;
    }))continue;
    drape(quad,plots);
    const tint=gray[Math.abs((i*73)^(j*37)^(i*j*11))%4];
    while(colors.length<plots.length)colors.push(tint.r,tint.g,tint.b);
  }
  for(const data of [walk,plots]){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(data,3));
    if(data===plots)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    // The paths are bare earth, light brown with a fine grain.
    const earth=data===walk;
    if(earth)g.setAttribute('uv',new T.Float32BufferAttribute(walk.filter((_,i)=>i%3!==1).map(n=>n/5),2));
    mesh(g,new T.MeshLambertMaterial({color:earth?0xc2a075:0xffffff,map:earth?asphaltGrain():null,vertexColors:data===plots,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  }
}

// Midpoint and bearing of the supplied line.
const tx=-5208.25,tz=-1862.875,bearing=-Math.atan2(48.5,79.25);
function towerBase(x,z,r=0){
  const a=x-tx,b=z-tz;
  if(Math.abs(a)>13+r||Math.abs(b)>13+r)return false;
  const c=Math.cos(bearing),s=Math.sin(bearing);
  return Math.max(Math.abs(c*a-s*b),Math.abs(s*a+c*b))<8.5+r;
}
function squareTower(mesh,height){
  const pos=[],rgb=[];
  const concrete=0xb4ac9f,orange=0xc35c39,trim=0x99402e,steel=0x443f40;
  function quad(a,b,c,d,col){
    const tint=new T.Color(col);
    for(const p of [a,b,c,a,c,d]){pos.push(...p);rgb.push(tint.r,tint.g,tint.b)}
  }
  function ring(y,w,r){
    const points=[];
    for(let i=0;i<4;i++)for(let j=0;j<=5;j++){
      const t=(i+j/5)*Math.PI/2;
      points.push([(i===0||i===3?w-r:r-w)+r*Math.cos(t),y,(i<2?w-r:r-w)+r*Math.sin(t)]);
    }
    return points;
  }
  function band(y,h,w,v,r,col){
    const lo=ring(y,w,r),hi=ring(h,v,r);
    for(let i=0;i<lo.length;i++){
      const k=(i+1)%lo.length;
      quad(lo[i],hi[i],hi[k],lo[k],typeof col==='function'?col(i):col);
    }
  }
  band(-6,0,8.5,8.5,.12,steel);
  band(0,6,8.5,5,.12,0x624d47);
  band(6,9,5,4.3,.12,0x514646);
  band(9,10,4.3,4.2,.12,trim);
  band(10,61,4.2,3.85,.12,i=>i%12===5?concrete:orange);
  band(61,62.8,3.85,7.4,1.35,trim);
  band(62.8,64,7.4,7.4,1.35,orange);
  band(64,66.5,7.4,7.4,1.35,i=>i%6===5?0x45617a:0x526c82);
  for(let side=0;side<4;side++){
    const t=side*Math.PI/2,c=Math.cos(t),s=Math.sin(t);
    const p=(u,y)=>[u*c-7.42*s,y,u*s+7.42*c];
    for(let j=-5;j<=5;j++){
      const u=j*1.2;
      quad(p(u-.06,64),p(u-.06,66.5),p(u+.06,66.5),p(u+.06,64),steel);
    }
  }
  band(66.5,68.3,7.4,7.4,1.35,orange);
  band(68.3,68.3,7.4,2.4,1.35,concrete);
  band(68.3,71,2.4,2.4,1.35,concrete);
  const cap=ring(71,2.4,1.35);
  for(let i=0;i<cap.length;i+=2)quad(cap[i], [0,71,0], cap[(i+2)%cap.length],cap[i+1],steel);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),tx,height(tx,tz),tz).rotation.y=bearing;
}

function landmarks(mesh, height) {
  function tower(x, z, parts) {
    let y = height(x, z);
    for (const [bottom, top, len, tint] of parts) {
      mesh(
        new T.CylinderGeometry(top, bottom, len, 20),
        new T.MeshLambertMaterial({ color: tint }),
        x,
        y + len / 2,
        z,
      );
      y += len;
    }
  }
  squareTower(mesh,height);
}

// Keep the true bearing, elevation and parallax. Only remap depth into the
// last part of the camera range. Local scenery still occludes the island.
function distantIsland(root, positions, indices, depth) {
  // Fixed map coordinates even though the ocean plane follows the camera.
  const pixels = new Uint8Array(depth.length * 4);
  depth.forEach((v, i) => { pixels[4*i] = v; });
  const shore = new T.DataTexture(pixels, 1201, 801);
  shore.minFilter = shore.magFilter = T.LinearFilter;
  shore.needsUpdate = true;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const chop = chopMap();
  function backdrop(geometry, sea, local = false) {
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      extensions: { derivatives: true },
      uniforms: { waveTime: { value: 0 }, shade: { value: 1 }, shore: { value: shore }, chop: { value: chop } },
      vertexShader: `
        varying float altitude, sunlight, dist;
        varying vec2 locationXZ;
        void main(){
          vec3 p = (modelMatrix * vec4(position,1.)).xyz;
          dist = length(p.xz - cameraPosition.xz);
          locationXZ = p.xz;
          altitude = p.y;
          if (${!local}) p.y -= dist * dist / 12742000.;
          sunlight = dot(normal,normalize(vec3(-0.7,0.65,0.28)));
          vec4 clip = projectionMatrix * viewMatrix * vec4(p,1.);
          if (${!local}) clip.z = clip.w * (0.99976 + min(dist,70000.) * 0.000000003);
          gl_Position = clip;
        }`,
      fragmentShader: `
        uniform float shade;
        uniform sampler2D shore, chop;
        uniform float waveTime;
        varying float altitude, sunlight, dist;
        varying vec2 locationXZ;
        void main(){
          vec3 land = mix(vec3(.29,.44,.58),vec3(.08,.15,.27),smoothstep(0.,1600.,altitude));
          land *= .8 + .42 * sunlight;
          vec2 uvSea = (locationXZ / 16.0 + vec2(600.5,400.5)) / vec2(1201.,801.);
          float depthCode = texture2D(shore,clamp(uvSea,0.,1.)).r;
          // やや曇りの日の、灰色がかった静かな海(利用者の写真)
          vec3 ocean = mix(vec3(.044,.094,.126),vec3(.052,.124,.172),smoothstep(.04,.25,depthCode));
          ocean = mix(ocean,vec3(.110,.200,.205),smoothstep(.25,.88,depthCode));
          ${local && sea ? `
          // 細かく描かず、雰囲気で。波は荒くない(利用者の指示)。きまった間隔の波を重ねると遠くで縞(モアレ)になるので、
          // むらの絵を、別々の向きへゆっくり流して重ねる。遠くは自然にならされて、風の筋だけが残る
          vec2 p = locationXZ; float t = waveTime;
          vec3 eye = normalize(cameraPosition - vec3(p.x,0.,p.y)); float far = length(cameraPosition.xz-p);
          float a1 = texture2D(chop, vec2(p.x*.8+p.y*.6, p.y*.8-p.x*.6)*vec2(.0052,.0118)+t*vec2(.0014,-.0026)).r-.5;
          float a2 = texture2D(chop, vec2(p.x*.5-p.y*.87, p.y*.5+p.x*.87)*vec2(.00105,.0019)-t*vec2(.0005,.0009)).r-.5;
          float gust = texture2D(chop, vec2(p.x*.94+p.y*.34, p.y*.94-p.x*.34)*vec2(.000028,.00011)+t*.000012+a2*.0016).r;
          float rough = smoothstep(.36,.62,gust), wave = (a1+a2*1.1)*mix(.45,.85,rough)*(1.-.5*smoothstep(300.,1800.,far));
          float glance = pow(1.-clamp(eye.y,0.,1.), mix(4.6,3.4,rough));
          vec3 surface = mix(ocean*(1.+wave*.8)*mix(1.10,.92,rough), vec3(.315,.400,.470), clamp(.08+.66*glance+wave*.16,0.,.82));
          ocean = mix(surface,ocean,smoothstep(900.,2850.,length(cameraPosition.xz-p)));
          ` : ''}
          ocean = mix(ocean,vec3(.225,.298,.36),.75*smoothstep(1500.,14000.,length(cameraPosition.xz-locationXZ))) * shade;
          gl_FragColor = vec4(${sea ? 'ocean' : 'land * shade'},1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
    const obj = new T.Mesh(geometry, mat);
    obj.renderOrder = -1;
    obj.frustumCulled = false;
    obj.raycast = () => {};
    return obj;
  }
  const island = backdrop(geo, false);
  island.name = 'Rishiri';
  // Continue the sea beyond the local 3.2km clip plane up to the curved horizon.
  const sea = backdrop(new T.RingGeometry(3000, 69000, 96, 16).rotateX(-Math.PI / 2), true);
  const water = backdrop(new T.PlaneGeometry(42000, 42000).rotateX(-Math.PI / 2), true, true);
  water.material.uniforms = sea.material.uniforms;
  // 陸のあとに描く: 建物や山に隠れた所は、波の計算をしないで済む
  water.renderOrder = 5; sea.renderOrder = 6;
  water.material.depthFunc = T.LessDepth;
  water.name = 'Local sea';
  root.add(water);
  island.add(sea);
  island.userData.seas = [water, sea];
  root.add(island);
  return island;
}

// Cells touched by the shoreline are pre-clipped on the original DEM diagonals.
// Keep the top, coping and vertical faces in separate batches for the whole port.
function buildQuay(mesh, data, height) {
  const faces = [],
    tops = [],
    concrete = [],
    lip = [],
    wet = [];
  function surface(out, coordinates, fixed, offset = 0) {
    for (let i = 0; i < coordinates.length; i += 2) {
      const x = coordinates[i],
        z = coordinates[i + 1];
      out.push(x, (fixed ?? height(x, z)) + offset, z);
    }
  }
  function sides(path, fixed) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i];
      const a = fixed ?? height(x, z),
        b = fixed ?? height(u, v);
      const band = (out, topA, topB, bottom) => {
        out.push(x, topA, z, u, topB, v, x, bottom, z, x, bottom, z, u, topB, v, u, bottom, v);
      };
      band(faces, a, b, 0.32);
      band(wet, 0.32, 0.32, -2);
    }
  }
  surface(concrete, data.land);
  surface(lip, data.coping, null, 0.018);
  sides(data.points);
  for (const [edge] of data.ports ?? []) sides(edge);
  sides(data.edge.slice(data.basin ?? 93));
  for (const [level, ring, deck] of data.structures) {
    sides(ring, level);
    surface(tops, deck, level);
  }
  for (const [vertices, tint, name] of [
    [concrete, 0x75797b, 'Quay apron'],
    [lip, 0xc9c8c0, 'Quay edge'],
    [faces, 0x777a78, 'Concrete walls'],
    [wet, 0x485558, 'Tide line'],
    [tops, 0x999c99, 'Breakwaters'],
  ]) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    const mat = new T.MeshLambertMaterial({ color: tint, side: T.DoubleSide });
    if (vertices === lip) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -1;
    }
    mesh(geo, mat).name = name;
  }
  const water = data.water;
  return (x, z, r) => {
    for (const [,outline] of data.ports ?? []) if (inside(x,z,outline)) return true;
    if (x < -7101 || x > -1349 || z < -5821 || z > 379) return false;
    if (inside(x, z, water)) return true;
    if (!r) return false;
    for (let i = 1; i < data.edge.length; i++) {
      const [a, b] = data.edge[i - 1],
        [u, v] = data.edge[i];
      if (
        x < Math.min(a, u) - r ||
        x > Math.max(a, u) + r ||
        z < Math.min(b, v) - r ||
        z > Math.max(b, v) + r
      )
        continue;
      const dx = u - a,
        dz = v - b;
      const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      if ((x - a - dx * t) ** 2 + (z - b - dz * t) ** 2 <= r * r) return true;
    }
    return false;
  };
}

// A distant 4x4 block uses two triangles. Preserve every shoreline,
// cutout, bank and shared tile edge, stitching to the full grid with a fan.
function coarseLand(indices,cx=Infinity,cz=Infinity){
  const out=[],counts=new Uint8Array(625);
  function block(i){
    const a=indices[i];
    if(a>=10201)return -1;
    const k=indices[i+1]===a+101?a:a-1;
    return Math.floor(k%101/4)+25*Math.floor(k/404);
  }
  for(let i=0;i<indices.length;i+=3){
    const id=block(i);
    if(id>=0)counts[id]++;
  }
  for(let id=0;id<625;id++){
    const dx=(id%25)*64+32-cx,dz=Math.floor(id/25)*64+32-cz;
    if(dx*dx+dz*dz<620**2)counts[id]=0;
  }
  for(let i=0;i<indices.length;i+=3)
    if(counts[block(i)]!==32)out.push(indices[i],indices[i+1],indices[i+2]);
  for(let id=0;id<625;id++){
    if(counts[id]!==32)continue;
    const x=id%25,z=Math.floor(id/25),a=x*4+z*404;
    const edges=[x===0||counts[id-1]!==32,z===24||counts[id+25]!==32,
      x===24||counts[id+1]!==32,z===0||counts[id-25]!==32];
    if(!edges.some(Boolean)){
      out.push(a,a+404,a+4,a+4,a+404,a+408);
      continue;
    }
    let corner=a;
    for(let j=0;j<4;j++){
      const step=[101,1,-101,-1][j]*(edges[j]?1:4);
      for(let k=0;k<(edges[j]?4:1);k++){
        out.push(a+204,corner,corner+step);
        corner+=step;
      }
    }
  }
  return new T.BufferAttribute(new ((indices instanceof Uint32Array || (Array.isArray(indices)&&indices.some(i=>i>=65535)))?Uint32Array:Uint16Array)(out),1);
}

// 街に面した山の明暗。指定された線の近くだけ、16 m の標高から谷を暗く・尾根を明るくする絵を作る。
// 遠くで形を粗くしても(coarseLand)、この絵は細かいままなので谷すじが残る。
const TOWN_RIDGE=[[-4611.25,-1512.25],[-4599.25,-818.5],[-4620,-424.75],[-4625.5,-122.5],[-4432.75,-44.5],
  [-4730,182.5],[-4807.25,422.75],[-4475.75,393.25],[-4194.75,145],[-4231.5,620],[-4161.5,999.25],
  [-4936.75,1629.5],[-5382.75,1772.5]];
const RELIEF={near:500,far:950,base:.76,valley:.17,ridge:.022,slope:1.30,min:.32,max:.96,woods:1.7};   // 線からの距離 m と、明暗の強さ(woods = 木のむら)
function hillRelief(h){
  const x0=-6352,z0=-2480,W=200,H=332,first=(x0/16+600)+(z0/16+400)*1201;
  const land=new Float32Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)land[i+j*W]=h[first+i+j*1201];
  const blur=(src,r)=>{   // 縦横の平均を2回
    let a=src;
    for(const step of [1,W,1,W]){
      const b=new Float32Array(W*H),n=step===1?W:H;
      for(let k=0;k<W*H;k++){
        const at=step===1?k%W:Math.floor(k/W);let sum=0,m=0;
        for(let d=-r;d<=r;d++)if(at+d>=0&&at+d<n){sum+=a[k+d*step];m++;}
        b[k]=sum/m;
      }
      a=b;
    }
    return a;
  };
  const fine=blur(land,1),mid=blur(land,3),wide=blur(land,8),data=new Uint8Array(2*W*H).fill(128);
  for(let k=0;k<W*H;k++)data[2*k+1]=0;
  for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){
    const x=x0+i*16,z=z0+j*16,k=i+j*W;let d=Infinity;
    for(let n=1;n<TOWN_RIDGE.length;n++){
      const [u,v]=TOWN_RIDGE[n-1],dx=TOWN_RIDGE[n][0]-u,dz=TOWN_RIDGE[n][1]-v;
      const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)));
      d=Math.min(d,Math.hypot(x-u-t*dx,z-v-t*dz));
    }
    const t=Math.max(0,Math.min(1,(RELIEF.far-d)/(RELIEF.far-RELIEF.near))),weight=t*t*(3-2*t);
    if(!weight)continue;
    // 南東の日差し(real-looks の north と同じ向き)に向いた斜面は明るく、背いた斜面は暗く
    const sx=(fine[k+1]-fine[k-1])/32,sz=(fine[k+W]-fine[k-W])/32;
    const sun=-(.30*sx+.95*sz)/Math.sqrt(1+sx*sx+sz*sz);
    const fold=(land[k]-mid[k])*.7+(mid[k]-wide[k])*.45;   // 谷は負、尾根は正
    const light=RELIEF.base+fold*(fold<0?RELIEF.valley:RELIEF.ridge)+RELIEF.slope*(sun<0?sun:.35*sun);
    data[2*k+1]=Math.round(255*weight);
    data[2*k]=Math.round(128*(1+(Math.max(RELIEF.min,Math.min(RELIEF.max,light))-1)*weight));
  }
  const map=new T.DataTexture(data,W,H,T.RGFormat);
  map.minFilter=map.magFilter=T.LinearFilter;map.unpackAlignment=1;map.needsUpdate=true;
  return {map,box:new T.Vector4(x0-8,z0-8,W*16,H*16)};
}

// Retain the surveyed DEM, its LOD and collision triangles. One canopy atlas
// shades the slopes of high ground.
function hillCover(relief){
  const cv=document.createElement('canvas');
  cv.width=512;cv.height=256;
  const ctx=cv.getContext('2d');
  let seed=1771;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  ctx.fillStyle='#888';ctx.fillRect(0,14,512,242);
  for(let y=9;y<270;y+=6)for(let x=0;x<512;x+=4){
    const r=3+rnd()*5,v=y+rnd()*5;
    const b=Math.floor(100+75*rnd()+21*Math.cos(.06136*x+.05*y)+19*Math.sin(.09817*x-.09*y));
    for(const u of [x,x+512,x-512]){
      if(u < -10 || u>522)continue;
      for(const [dy,t,k] of [[3,b-51,1.15],[0,b,1],[-.59*r,b+45,.53]]){
        ctx.fillStyle='rgb('+t+','+t+','+t+')';
        ctx.beginPath();ctx.ellipse(u+dy*.38,v+dy,r*k,r*k*.92,0,0,Math.PI*2);ctx.fill();
      }
    }
  }
  const map=new T.CanvasTexture(cv);
  map.wrapS=T.RepeatWrapping;
  const sunlit={value:1};
  return {
    update(dusk){
      sunlit.value=1-dusk;
    },
    shade(material){
      const previous=material.onBeforeCompile;
      const key=material.customProgramCacheKey();
      material.customProgramCacheKey=()=>key+'-wood';
      material.onBeforeCompile=shader=>{
        previous.call(material,shader);
        shader.uniforms.canopy={value:map};shader.uniforms.relief={value:relief.map};shader.uniforms.reliefBox={value:relief.box};shader.uniforms.daylight=sunlit;
        shader.vertexShader='varying vec3 landPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n landPos=position;');
        shader.fragmentShader='varying vec3 landPos; uniform sampler2D canopy,relief; uniform vec4 reliefBox; uniform float daylight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float d=distance(cameraPosition,landPos);
          float trees=smoothstep(13.,46.,landPos.y)*smoothstep(50.,230.,d);
          #define WOOD_COVER (.94*trees)
          if(trees>0.){
            vec2 p=vec2(landPos.x+.86*landPos.z,-landPos.y+.05*landPos.z);
            vec2 leafUV=p/vec2(755.,338.);
            leafUV.y=.03+.87*abs(fract(leafUV.y*.5)*2.-1.);
            float leaves=texture2D(canopy,leafUV,-1.1).r;
            float grove=texture2D(canopy,vec2((landPos.x-.73*landPos.z)/1210.,.12+landPos.y/550.),-1.).r;
            vec3 woods=vec3(.052,.116,.074)*clamp(-1.52+2.38*leaves+2.43*grove,.29,1.88);
            woods=mix(woods,vec3(.15,.21,.23),.65*daylight*smoothstep(680.,3100.,d));
            vec2 fold=texture2D(relief,(landPos.xz-reliefBox.xy)/reliefBox.zw).rg;   // 街に面した山の谷と尾根、木のむら
            if(fold.g>0.){
              vec2 crown=landPos.xz/vec2(440.,216.);crown.y=.07+.86*abs(fract(crown.y*.5)*2.-1.);
              woods*=1.+fold.g*clamp(${RELIEF.woods.toFixed(2)}*(texture2D(canopy,crown,-1.2).r-.47),-.45,.24);
            }
            woods*=fold.r*(255./128.);
            diffuseColor.rgb=mix(diffuseColor.rgb,woods,.94*trees);
          }`);
      };
    }
  };
}

// Daikoku 4: one low-detail mesh, with local X along each roof ridge.
function daikokuHall(mesh,height){
  const xyz=[],rgb=[],solids=[];
  const plaster=0xbcb9af,red=0x975448,tile=0x41444b,glass=0x42494a;
  function frame(x,z,angle){
    const c=Math.cos(angle),s=Math.sin(angle),base=height(x,z);
    function quad(color,...points){
      const col=new T.Color(color);
      for(const i of [0,1,2,0,2,3]){
        const [u,y,v]=points[i];
        xyz.push(x+c*u-s*v,base+y,z+s*u+c*v);
        rgb.push(col.r,col.g,col.b);
      }
    }
    function box(u,y,v,w,h,d,color){
      const l=u-w/2,r=u+w/2,a=v-d/2,b=v+d/2,t=y+h;
      quad(color,[l,t,a],[l,t,b],[r,t,b],[r,t,a]);
      for(const [i,j,k,m] of [[l,b,r,b],[r,b,r,a],[r,a,l,a],[l,a,l,b]])
        quad(color,[i,y,j],[k,y,m],[k,t,m],[i,t,j]);
    }
    function roof(w,d,h,rise,e){
      const a=w/2+e,b=d/2+e,t=h+rise;
      for(const f of [-1,1]){
        const v=f*b,u=f*w/2;
        quad(tile,[-a,t,0],[a,t,0],[a,h,v],[-a,h,v]);
        box(0,h-.16,v,2*a,.18,.14,tile);
        if(d>1)quad(plaster,[u,h,-b],[u,h,b],[u,t,0],[u,t,0]);
      }
      box(0,t-.06,0,2*a+.2,.2,.32,tile);
    }
    function solid(w,d){solids.push({x,z,c,s,a:w/2,b:d/2});}
    return {box,roof,solid};
  }
  const angle=.286;
  function hall(x,z,turn,w,d,h,rise,floors){
    const {box,roof,solid}=frame(x,z,angle+turn*Math.PI/2);
    solid(w,d);
    box(0,-1,0,w,h+1,d,plaster);
    for(const f of [-1,1]){
      for(let j=0;j<floors;j++){
        const y=(j+.36)*h/floors;
        box(0,y,f*d/2,w-.65,1.55,.09,glass);
        box(f*w/2,y,0,.09,1.55,d-.65,glass);
      }
      const n=Math.ceil(w/5);
      for(let i=0;i<=n;i++)box(w*(i/n-.5),-.3,f*d/2,.32,h+.3,.32,red);
    }
    for(let j=1;j<=floors;j++)box(0,j*h/floors-.4,0,w+.5,.4,d+.5,red);
    roof(w,d,h,rise,1.15);
  }
  hall(-3020,349.4,0,62,22.8,8.6,5.2,2);
  hall(-3029.7,326.9,1,16.4,15.5,6,3.7,1);
  hall(-3016.5,328.1,0,11.5,8.2,4.4,1.8,1);
  hall(-2978.25,334.2,1,9.9,8.6,4.2,2.1,1);
  const gate=frame(-3004.5,319.1,angle);
  gate.box(0,-.5,0,7.9,5,1.6,0x50403a);
  for(const f of [-1,1])gate.box(f*3.65,-.4,0,.65,5,1.95,red);
  gate.box(0,4,0,8.5,.6,2,red);
  gate.roof(8,3.25,4.6,1.3,.7);
  gate.solid(8,1.95);
  const wall=[[-3000.75,318.75],[-2969.75,328.5],[-2982.5,375.25],
    [-3015.25,365.5],[-3070.25,349.25],[-3040,305.25],[-3008,316.75]];
  for(let i=1;i<wall.length;i++){
    const [x,z]=wall[i-1],dx=wall[i][0]-x,dz=wall[i][1]-z;
    const len=Math.hypot(dx,dz),n=Math.ceil(len/8);
    for(let j=0;j<n;j++){
      const t=(j+.5)/n,w=len/n+.09;
      const part=frame(x+t*dx,z+t*dz,Math.atan2(dz,dx));
      part.box(0,-.5,0,w,.92,.52,0x686663);
      part.box(0,.42,0,w,1.98,.46,0xc1bba9);
      part.roof(w,.46,2.4,.18,.09);
      part.solid(w,.52);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  return (x,z,r=0)=>Math.abs(x+3020)<54+r && Math.abs(z-340)<38+r &&
    solids.some(p=>Math.abs((x-p.x)*p.c+(z-p.z)*p.s)<p.a+r &&
      Math.abs((z-p.z)*p.c-(x-p.x)*p.s)<p.b+r);
}

const vacantQuay=[[-3864.75,-1740],[-3874.5,-1696],[-3807.25,-1682.75],[-3800,-1725.5]];
const shedLot=[[-3801,-1718.5],[-3805.5,-1690.75],[-3787,-1687],[-3781.25,-1714.5]];
const siloYard=[[-3775,-1752.25],[-3776,-1759.75],[-3855,-1779.75],[-3859.75,-1732.75],[-3781,-1717.25],[-3776.75,-1720.25]];
const ferryLot=[[-3612.25,-1647.5],[-3599.25,-1742.5],[-3601.5,-1747],[-3766.75,-1777.5],[-3768.75,-1777],[-3769.25,-1672]];
const ferryGrass=[
  [[-3768.25,-1719.75],[-3761.25,-1718.5],[-3761.25,-1695.25],[-3759.25,-1687.5],[-3756.75,-1683.5],[-3749,-1680.75],[-3720.5,-1676.25],[-3722.25,-1665.25],[-3769.5,-1673.75]],
  [[-3689.25,-1662],[-3648.25,-1654.75],[-3645,-1658.5],[-3644.75,-1661],[-3689,-1668.75],[-3689.75,-1666.25]]
];
function ferryBuildings(root,height){
  const cx=-3680.75,cz=-1712.25,angle=.185,c=Math.cos(angle),s=Math.sin(angle);
  const base=height(cx,cz),cream=0xd9cdb6,trim=0xb9b8b0,glass=0x52636b;
  const dummy=new T.Object3D(),blocks=[],rings=[];
  function part(list,x,y,z,w,h,d,color){
    dummy.position.set(x,y,z);
    dummy.rotation.y=list===blocks?-angle:0;
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    list.push([dummy.matrix.clone(),color]);
  }
  function box(u,y,v,w,h,d,color){
    part(blocks,cx+c*u-s*v,base+y+h/2,cz+s*u+c*v,w,h,d,color);
  }
  box(0,-2,-1,102,12,34,cream);
  box(0,10,-1,102,.35,34,0x969791);
  for(const f of [-1,1]){
    box(f*32,-1,16,38,4.6,1,0x63524c);
    box(f*32,3.6,17,38,7,3,cream);
    box(f*32,10.6,17,38,.22,3,trim);
    box(f*32,6.35,18.52,17,.92,.1,0x303538);
    for(let i=-1;i<=1;i++)box(f*32+i*4.25,6.32,18.6,.2,1,.1,trim);
    for(let i=0;i<=5;i++)box(f*(13.3+i*7.45),-.7,18,.32,4.3,.32,trim);
  }
  for(const y of [0,4.65]){
    box(0,y,16.06,26,3.45,.14,glass);
    for(let i=-6;i<=6;i++)box(i*2,y,16.17,.12,3.45,.12,trim);
    box(0,y+2.65,16.17,26,.1,.12,trim);
  }
  box(0,3.6,16.9,26,.34,2.3,cream);
  const tanks=[[-3790.8,-1741.5,9,23],[-3813.8,-1744.4,9.6,24],[-3841.6,-1757.5,10.4,21]];
  for(const [x,z,r,h] of tanks){
    const y=height(x,z);
    const drum=(bottom,high,radius,tint)=>part(rings,x,y+bottom+high/2,z,radius,high,radius,tint);
    drum(-1,h+1,r,0x9d9586);
    for(let i=4;i<h;i+=4)drum(i,.1,r+.035,0x847e73);
    drum(h,.5,r+.35,0x747570);
    drum(h+.5,2.2,2.25,0xaca99e);
    drum(h+2.7,.25,2.6,0x777974);
  }
  for(const [geo,list] of [[new T.BoxGeometry(),blocks],[new T.CylinderGeometry(1,1,1,24),rings]]){
    const obj=new T.InstancedMesh(geo,new T.MeshLambertMaterial(),list.length);
    list.forEach(([m,col],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,new T.Color(col));});
    root.add(obj);
  }
  return (x,z,r=0)=>{
    if(x< -3860-r||x> -3620+r||z< -1770-r||z> -1680+r)return false;
    const u=(x-cx)*c+(z-cz)*s,v=(z-cz)*c-(x-cx)*s;
    return (Math.abs(u)<51+r&&v> -18-r&&v<18.5+r)||
      tanks.some(([a,b,d])=>Math.hypot(x-a,z-b)<d+r);
  };
}

// Barrel vault along the surveyed ridge. Local X follows the ridge.
function portShed(mesh,height){
  const x=-3794.125,z=-1704.125,y=height(x,z);
  const angle=Math.atan2(4.25,17.25),c=Math.cos(angle),s=Math.sin(angle);
  const a=9.45,b=14,eave=6.4,rise=4.1;
  const radius=(b*b+rise*rise)/(2*rise);
  const top=v=>eave+rise-radius+Math.sqrt(radius*radius-v*v);
  const xyz=[],rgb=[],white=new T.Color(0xe1e1dc),blue=new T.Color(0x516e83);
  function face(col,...p){
    for(const i of [0,1,2,0,2,3]){
      xyz.push(...p[i]);
      rgb.push(col.r,col.g,col.b);
    }
  }
  for(const f of [-1,1]){
    const v=f*b;
    face(white,[-a,-2,v],[a,-2,v],[a,eave,v],[-a,eave,v]);
    face(blue,[-a,eave,v],[a,eave,v],[a,eave+.22,v],[-a,eave+.22,v]);
  }
  for(let i=0;i<16;i++){
    const l=b*(i/8-1),r=b*((i+1)/8-1),h=top(l),k=top(r);
    face(blue,[-a,h+.22,l],[a,h+.22,l],[a,k+.22,r],[-a,k+.22,r]);
    for(const f of [-1,1]){
      const u=f*a;
      face(white,[u,-2,l],[u,-2,r],[u,k,r],[u,h,l]);
      face(blue,[u,h,l],[u,k,r],[u,k+.22,r],[u,h+.22,l]);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const obj=mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),x,y,z);
  obj.rotation.y=-angle;
  return (px,pz,r=0)=>Math.abs((px-x)*c+(pz-z)*s)<a+r &&
    Math.abs((pz-z)*c-(px-x)*s)<b+r;
}

// 稚内火葬場: two low brown buildings aligned with the adjacent Route 40 segment.
function wakkanaiCrematorium(mesh,height){
  const angle=Math.atan2(205.8,307.7),c=Math.cos(angle),s=Math.sin(angle);
  const footprints=[];
  function building(x,z,w,d,h,r,stack,flue=0x795342,rim=0x474543){
    const ground=(u,v)=>height(x+c*u-s*v,z+s*u+c*v);
    const levels=[ground(0,0)];
    for(const u of [-w/2,w/2])for(const v of [-d/2,d/2])levels.push(ground(u,v));
    const bottom=Math.min(...levels)-.6,top=Math.max(...levels)+h;
    function box(width,depth,low,high,color){
      mesh(new T.BoxGeometry(width,high-low,depth),new T.MeshLambertMaterial({color}),
        x,(low+high)/2,z).rotation.y=-angle;
    }
    box(w,d,bottom,top,0x916b55);
    box(w+.4,d+.4,top,top+.35,0x646568);
    const tube=(radius,y,len,color)=>mesh(new T.CylinderGeometry(radius,radius,len,12),
      new T.MeshLambertMaterial({color}),x,y+len/2,z);
    tube(r,top,stack,flue);
    tube(r*1.12,top+stack-.3,.35,rim);
    footprints.push([x,z,w/2,d/2]);
    return [x,top+stack,z];
  }
  const flue=building(-438.625,3209.4375,72.7,28.6,5.8,.9,20,0x606367,0x4c4f53);
  // Double-leaf entrance, 4.2 m wide, centred on the wall facing the car park.
  {
    const x=-438.625-s*14.3,z=3209.4375+c*14.3,base=height(x,z);
    const part=(u,v,y,w,t,d,color)=>mesh(new T.BoxGeometry(w,t,d),new T.MeshLambertMaterial({color}),
      x+c*u-s*v,base+y+t/2,z+s*u+c*v).rotation.y=-angle;
    part(0,.05,0,4.7,3.25,.2,0xb9b6ae);
    for(const side of [-1,1]){
      part(side*1.05,.13,.06,2.06,2.94,.14,0x3b2f28);
      part(side*.2,.24,1,.07,.9,.1,0xc9c7c0);
    }
  }
  building(-404.9375,3283.0625,12,18.7,4.2,.85,5);
  const hit=(x,z,r=0)=>x> -480-r&&x< -390+r&&z>3170-r&&z<3300+r&&
    footprints.some(([a,b,u,v])=>Math.abs((x-a)*c+(z-b)*s)<u+r&&Math.abs((z-b)*c-(x-a)*s)<v+r);
  hit.flue=flue;
  return hit;
}

// Ground distance from the player to the nearest building, in metres.
function placeLookup(places){
  function rect(name,x,z,w,d,yaw=0){
    places.push([name,x,z,w/2,d/2,Math.cos(yaw),Math.sin(yaw)]);
  }
  rect('ラーメン山岡家',-1843,1682.9,29.9,10.5,.41-Math.PI);
  rect('三菱自動車',-2742.5,353.9,8.7,28,-.2793);
  rect('スバル',-2117.5,438.5,23.6,48.7,-.0316);
  const hotel='サフィールホテル稚内';
  rect(hotel,-4011,-2154,40,31);
  rect(hotel,-4028,-2150,18,19);
  rect(hotel,-3993,-2153,15,17);
  const tower=Array.from({length:32},(_,i)=>[-4015+16*Math.cos(i*Math.PI/16),-2117+26*Math.sin(i*Math.PI/16)]);
  rect('水夢館',-4003,-2032,44,33);
  rect('水夢館',-3958,-2032,42,33);
  rect('稚内市役所',-4405,-1749,36,42);
  rect('稚内郵便局',-4416.7,-1935.5,39.4,31);
  rect('稚内郵便局',-4422.5,-1954.7,27.8,7.4);
  rect('NTT',-4409.25,-1585.05,43.1,17.3);
  rect('NTT',-4445.55,-1574.45,29.5,39.3);
  rect('稚内総合文化センター',-4449.4,-1638.45,35.2,62.9);
  rect('稚内総合文化センター',-4422.75,-1645.2,18.1,69.2);
  rect('稚内総合文化センター',-4404.75,-1629.45,17.9,32.1);
  rect('南稚内駅',-3676.5,199.4,54.6,23,.555);
  rect('稚内フェリーターミナル',-3680.75,-1712.25,102,36,-.185);
  rect('稚内火葬場',-438.625,3209.4375,72.7,28.6,-Math.atan2(205.8,307.7));
  rect('稚内火葬場',-404.9375,3283.0625,12,18.7,-Math.atan2(205.8,307.7));
  rect('開基百年記念塔',tx,tz,12,12,bearing);
  rect(...mansionPlace);
  rect(...shrinePlace);
  for(const p of airportPlaces)rect(...p);
  for(const [name,x,z,w,d,a] of noshappuPlaces)rect(name,x,z,w,d,-a);
  for(const [x,z] of windSites)rect('稚内市水道部風力発電所',x,z,1.3,1.3);
  const outlines=[];
  for(const [name,rings] of [[hotel,[tower]],['稚内分屯地',[radarGround]],['稚内市萩ヶ丘浄水場',[purificationSite]],['育英館大学',[universitySite]],['稚内市一般廃棄物最終処分場',[landfillSite]],['市立稚内こまどり病院',komadoriWings],['稚内禎心会病院',[teishinkaiSite]],['稚内駅',stationOutlines],['市立稚内病院',hospitalOutlines]]){
    for(const ring of rings){
      const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
      outlines.push({name,ring,left:Math.min(...xs)-20,right:Math.max(...xs)+20,near:Math.min(...zs)-20,far:Math.max(...zs)+20});
    }
  }
  return (x,z)=>{
    let best=400,label='';
    for(const [name,u,v,a,b,c,s] of places){
      const dx=x-u,dz=z-v;
      if(Math.abs(dx)>a+b+20||Math.abs(dz)>a+b+20)continue;
      const i=Math.max(0,Math.abs(dx*c-dz*s)-a),j=Math.max(0,Math.abs(dx*s+dz*c)-b);
      const d=i*i+j*j;
      if(d<=best){best=d;label=name;}
    }
    for(const {name,ring,left,right,near,far} of outlines){
      if(x<left||x>right||z<near||z>far)continue;
      if(inside(x,z,ring))return name;
      for(let i=0;i<ring.length;i++){
        const [u,v]=ring[i],[a,b]=ring[(i+1)%ring.length],dx=a-u,dz=b-v;
        const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
        const d=(x-u-t*dx)**2+(z-v-t*dz)**2;
        if(d<=best){best=d;label=name;}
      }
    }
    return label==='モスバーガー'?'モスバーガー稚内店':label;
  };
}

const windSites=[[-171,2746],[-285,2613.75],[-374.25,2526],[-94,2847.8]];
function waterworksWindFarm(root,height){
  const hub=20,radius=7,yaw=-Math.PI/4;
  const white=new T.MeshLambertMaterial({color:0xe3e4df});
  const red=new T.MeshLambertMaterial({color:0xb64237});
  const mast=new T.CylinderGeometry(.32,.65,hub+.6,12);
  const housing=new T.BoxGeometry(1.04,1.05,2.35);
  const nose=new T.SphereGeometry(.49,12,8);
  // Tapered airfoils, with the tip painted over the outer metre.
  const vertices=[],colors=[];
  const sections=[[.24,.14,0],[1.55,.42,.09],[6,.17,.15],[radius,.08,.18]];
  for(let j=0;j<3;j++){
    const a=j*2*Math.PI/3,c=Math.cos(a),s=Math.sin(a);
    function point([r,w,offset],k){
      const x=offset+w*Math.cos(k*Math.PI/2);
      return [c*x-s*r,s*x+c*r,.32*w*Math.sin(k*Math.PI/2)];
    }
    for(let i=1;i<sections.length;i++){
      const tint=i===3?red.color:white.color;
      for(let k=0;k<4;k++){
        const l=sections[i-1],h=sections[i];
        for(const p of [point(l,k),point(l,k+1),point(h,k+1),point(l,k),point(h,k+1),point(h,k)]){
          vertices.push(...p);
          colors.push(tint.r,tint.g,tint.b);
        }
      }
    }
  }
  const rotor=new T.BufferGeometry();
  rotor.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  rotor.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  rotor.computeVertexNormals();
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const blades=windSites.map(([x,z],i)=>{
    const tower=new T.Group();
    tower.position.set(x,height(x,z),z);
    tower.rotation.y=yaw;
    root.add(tower);
    function add(geo,mat,y,v){
      const m=new T.Mesh(geo,mat);
      m.position.set(0,y,v);
      tower.add(m);
      return m;
    }
    add(mast,white,(hub-.6)/2,0);
    add(housing,white,hub,-.22);
    add(nose,red,hub,1.2);
    const wheel=add(rotor,paint,hub,1.18);
    wheel.rotation.z=i*.53;
    return wheel;
  });
  return {
    blocked:(x,z,r=0)=>windSites.some(([u,v])=>Math.hypot(x-u,z-v)<r+.65),
    update(dt){for(const wheel of blades)wheel.rotation.z-=dt*Math.PI/3;}
  };
}

// Minami-Wakkanai. Local u follows the platform, +v points away from the plaza.
function minamiStation(root,height){
  const x=-3676.5,z=199.4,a=.555,c=Math.cos(a),s=Math.sin(a);
  const ground=(u,v)=>height(x+c*u-s*v,z+s*u+c*v);
  const base=ground(0,0),group=new T.Group();
  group.name='南稚内駅';
  group.position.set(x,base,z);
  group.rotation.y=-a;
  root.add(group);
  const parts=[],cream=0xb5afa7,red=0x804338,trim=0x593b38,blue=0x365e79,
    frame=0x363636,glass=0x495b68,slab=0x85878a;
  const box=(u,y,v,w,h,d,color,rx=0,rz=0)=>parts.push([u,y,v,w,h,d,color,rx,rz]);
  function windowBay(u,y,v,w,h,n){
    box(u,y,v,w,h,.10,frame);
    for(let i=0;i<n;i++)box(u+w*((i+.5)/n-.5),y,v-.06,w/n-.1,h-.16,.06,i%2?glass:0x586671);
  }
  // Low station with a blue gable behind the flat street fascia.
  box(0,1.66,-3.1,51,4.92,14.6,cream);
  const gable=new T.Shape();
  gable.moveTo(-7.3,0);gable.lineTo(0,1.95);gable.lineTo(7.3,0);gable.closePath();
  const end=new T.Mesh(new T.ExtrudeGeometry(gable,{depth:51,bevelEnabled:false}),new T.MeshLambertMaterial({color:cream}));
  end.position.set(-25.5,4.12,-3.1);end.rotation.y=Math.PI/2;group.add(end);
  for(const side of [-1,1]){
    box(0,5.1,-3.1+side*3.65,51.65,.16,7.96,blue,side*Math.atan2(1.95,7.3));
    for(let i=0;i<5;i++)box(side*25.54,2.35,-7.6+i*2.35,.09,1.4,1.68,glass);
  }
  box(0,4.56,-10.52,51.25,1.68,.36,cream);
  box(0,5.42,-10.52,51.38,.1,.44,trim);
  box(0,3.69,-10.56,51.2,.17,.41,trim);
  box(-12.6,1.6,-10.48,25.6,4.05,.2,red);
  for(const u of [-25.3,-19,-12.5,-6,0,6,12,18,25.3])
    box(u,1.72,-10.72,.38,4.15,.48,cream);
  for(const u of [3.3,8.8,15,21.6])windowBay(u,2,-10.53,u>20?4.5:3,1.98,2);
  for(const u of [-3,-9,-22.2])windowBay(u,1.82,-10.63,3.1,2.42,2);
  windowBay(-15.75,1.49,-10.68,5.55,3.15,4);
  box(-15.75,3.54,-12.32,8.4,.5,3.95,red);
  for(const u of [-19.25,-12.25])box(u,1.5,-13.8,.32,4,.32,red);
  for(let i=0;i<10;i++)box(-18+i*4.5,2.47,4.23,2.94,1.65,.09,glass);
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.font='italic 900 112px sans-serif';ctx.fillStyle='#78a33b';ctx.fillText('JR',28,108);
  ctx.font='bold 110px sans-serif';ctx.fillStyle='#bc412d';
  [...'南稚内駅'].forEach((ch,i)=>ctx.fillText(ch,240+199*i,109));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(12,1.5),new T.MeshBasicMaterial({map,alphaTest:.35}));
  sign.position.set(-3,6.5,-10.56);sign.rotation.y=Math.PI;group.add(sign);
  for(const u of [-8,-5.5,-3,-.5,2])box(u,5.85,-10.47,.075,1.1,.075,trim);
  const platform=Math.max(...[-26,0,26].flatMap(u=>[14,17].map(v=>ground(u,v))))-base+1.02;
  for(const [v,d,w] of [[7.71,7.1,54.6],[22.65,4.35,53.2]]){
    box(0,platform-1.06,v,w,2.04,d,0x626568);
    box(0,platform-.07,v,w,.14,d+.04,slab);
    box(0,platform+.012,v+(v<10?1:-1)*(d/2-.42),w,.025,.24,0xd4b765);
  }
  // Two enclosed flights open towards +u. No supports between the tracks.
  const top=platform+5.12,steel=0x65473f;
  box(-22,top-.18,15.15,2.55,.36,17.55,steel);
  box(-22,top+2.64,15.15,2.98,.19,18.16,blue);
  for(const u of [-23.19,-20.81]){
    for(const v of [7.7,22.6])box(u,platform+2.56,v,.22,5.12,.22,steel);
    box(u,top+1.26,15.15,.12,2.55,12.46,cream);
    for(let i=0;i<6;i++){
      const v=9+i*2.46;
      box(u+.09,top+1.25,v,.12,2.55,.11,steel);
      if(i<5)box(u+.1,top+1.25,v+1.23,.12,.12,3.49,steel,(i%2?1:-1)*.79);
    }
  }
  box(-23.23,top+1.26,15.15,.14,2.55,17.5,cream);
  for(const v of [7.7,22.6]){
    const slope=-Math.atan2(5.12,9.8);
    for(let i=0;i<32;i++)box(-11-(i+.5)*9.8/32,platform+(i+.5)*.16,v,.32,.16,2.32,slab);
    box(-15.9,platform+2.4,v,11.18,.21,2.36,steel,0,slope);
    box(-15.9,platform+5.2,v,11.54,.18,2.85,blue,0,slope);
    for(const side of [-1,1]){
      const edge=v+side*1.19;
      box(-15.9,platform+3.81,edge,11.06,2.34,.12,cream,0,slope);
      box(-22,top+1.26,edge,2.48,2.55,.13,cream);
      for(let i=0;i<5;i++)box(-11-2.45*i,platform+1.25+i*1.28,edge,.12,2.6,.2,steel);
    }
  }
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
  const obj=new T.Object3D();
  parts.forEach(([u,y,v,w,h,d,color,rx,rz],i)=>{
    obj.position.set(u,y,v);obj.rotation.set(rx,0,rz);obj.scale.set(w,h,d);obj.updateMatrix();
    batch.setMatrixAt(i,obj.matrix);batch.setColorAt(i,new T.Color(color));
  });
  group.add(batch);
  return (X,Z,r=0)=>{
    const u=(X-x)*c+(Z-z)*s,v=(Z-z)*c-(X-x)*s;
    return (Math.abs(u)<25.5+r&&Math.abs(v+3.1)<7.3+r)||
      (Math.abs(u)<27.3+r&&Math.abs(v-7.71)<3.55+r)||
      (Math.abs(u)<26.6+r&&Math.abs(v-22.65)<2.175+r);
  };
}

