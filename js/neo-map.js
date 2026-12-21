import * as THREE from '../lib/three.module.js';

const HALF=6, SPACING=3;
export function buildNeoMap() {
  const x0=-300,period=14400;
  const axis=x=>{
    const t=(x+5)*Math.PI*2/3600;
    return 29*Math.sin(3*t)-16*Math.sin(5*t)+7*Math.sin(8*t);
  };
  const routeCount = Math.round(period / SPACING / 4) * 4;
  const step = period / routeCount;
  const route = [], zones = [];
  for (let i = 0; i < routeCount; i++) {
    route.push(new THREE.Vector3(x0 + i * step, 0, axis(x0+i*step)));
    zones.push('town');
  }
  const halfWidths = route.map(() => HALF);
  const ring = (i) => ((i % routeCount) + routeCount) % routeCount;

  const offset = new THREE.Vector3(period, 0, 0);
  const at = (i) => {
    const laps = Math.floor(i / routeCount);
    const p = route[i - laps * routeCount];
    return new THREE.Vector3(p.x + offset.x * laps, p.y, p.z + offset.z * laps);
  };
  // 進行方向の左向き(+x へ進むなら -z)。CPU車・自動運転の車線はこの向きへずらす。
  const normalAt = (i) => {
    const a = at(i - 1), b = at(i + 1);
    const dx = b.x - a.x, dz = b.z - a.z;
    const length = Math.hypot(dx, dz) || 1;
    return { x: dz / length, z: -dx / length };
  };
  const tangents = route.map((_, i) => normalAt(i));
  const copy = Math.ceil(160 / step / 2) * 2;
  const extIndices = Array.from({ length: routeCount + copy * 2 }, (_, j) => j - copy);
  const ext = extIndices.map(at);
  const extTangents = extIndices.map(normalAt);
  const extZones = extIndices.map((i) => zones[ring(i)]);
  const extHalfWidths = extIndices.map((i) => halfWidths[ring(i)]);
  const seam = {
    offset: { x: offset.x, z: offset.z },
    startX: route[0].x, endX: route[0].x + offset.x,
  };
  const ringPosition = (px, pz) => (px > seam.endX ? [px - offset.x, pz - offset.z]
    : px < seam.startX ? [px + offset.x, pz + offset.z] : [px, pz]);

  // 走行面: 車道・歩道・沿道の敷地(駐車場など)。どれも見えない板で、見た目は nihon-town.js。
  // 建物・塀・電柱・駐車中の車への当たり判定は nihon-town.js の isBlocked で行う。
  const group = new THREE.Group();
  group.name = 'nihon_procedural';
  // A single support surface lets the car travel continuously across junctions.
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(period+360,700).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({name:'GunmaRoad',visible:false,side:THREE.DoubleSide}));
  ground.position.set(x0+period/2,.02,0);
  ground.name='GunmaRoad';
  group.add(ground);
  const groundHeightAt = () => 0;
  const groundNormalAt = () => new THREE.Vector3(0, 1, 0);
  const terrainHeightAt = () => 0;
  return { axis, group, route, tangents, ext, extTangents, extIndices, extZones, zones,
    halfWidths, extHalfWidths, seam, climb: 0,
    mistColor: new THREE.Color(0xaebdb4), mistTime: { value: 0 },
    groundHeightAt, groundNormalAt, terrainHeightAt, ringPosition };
}
