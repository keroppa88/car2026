// 峠の実写風(榛名山)を軽くする部品。見た目は変えず、描く回数と、遠すぎて見えない物を減らす。
//   lighten: コース全体で 1 枚の大きな面(舗装・草地・ガードレールなど)を 96m 四方に分け、建物は細かい部品を 1 つにまとめ、近い物だけ描く
import * as THREE from '../lib/three.module.js';

const CELL = 96, EMPTY = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
// [名前, 昼に描く距離 m, 夜に描く距離 m]
const SPLIT = [[/^akagi-meadow-patch$/, 420, 170], [/^akagi-apron$/, 520, 200], [/^akagi-under$/, 260, 120], [/^GunmaGuardrail$/, 520, 220]];
const BUILDING = /^(haruna-house-|haruna-building$)/, NEAR = [[/^akagi-verge$/, 260, 110]];

function pieces(o) {   // 1 枚の面を升目ごとに分ける
  const g = o.geometry, A = Object.entries(g.attributes), ix = g.index?.array, n = ix ? ix.length : g.attributes.position.count, P = g.attributes.position, cells = new Map();
  for (let t = 0; t < n; t += 3) { const a = ix ? ix[t] : t, k = Math.floor(P.getX(a) / CELL) * 4096 + Math.floor(P.getZ(a) / CELL); let l = cells.get(k); if (!l) cells.set(k, l = []); for (let q = 0; q < 3; q++) l.push(ix ? ix[t + q] : t + q); }
  return [...cells.values()].map((l) => {
    const h = new THREE.BufferGeometry();
    if (ix) { const id = new Map(), used = [], idx = l.map((v) => { let q = id.get(v); if (q === undefined) { id.set(v, q = used.length); used.push(v); } return q; }); for (const [name, a] of A) h.setAttribute(name, take(a, used)); h.setIndex(idx); }
    else for (const [name, a] of A) h.setAttribute(name, take(a, l));
    Object.assign(h.userData, g.userData); h.computeBoundingSphere(); const m = new THREE.Mesh(h, o.material); m.renderOrder = o.renderOrder; return m;
  });
}
const take = (a, l) => { const s = a.itemSize, v = new a.array.constructor(l.length * s); l.forEach((q, i) => { for (let e = 0; e < s; e++) v[i * s + e] = a.array[q * s + e]; }); return new THREE.BufferAttribute(v, s, a.normalized); };
function posts(o) {   // 支柱(同じ形の並び)を升目ごとに分ける
  const cells = new Map(), M = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const k = Math.floor(M.elements[12] / CELL) * 4096 + Math.floor(M.elements[14] / CELL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(M.clone()); }
  return [...cells.values()].map((l) => { const m = new THREE.InstancedMesh(o.geometry, o.material, l.length); l.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); return m; });
}
function mergeBuilding(root) {   // 建物: 同じ種類の表面の部品を 1 つに。色は頂点に持たせる
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), sets = new Map();
  root.traverse((o) => {
    const m = o.material; if (!o.isMesh || o.isInstancedMesh || !o.visible || Array.isArray(m) || m.visible === false || m.transparent || m.type !== 'MeshLambertMaterial' || m.vertexColors || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return;
    const e = m.emissive.getHex(), k = [m.name, m.map?.uuid, m.side, m.alphaTest, e, m.emissiveIntensity, m.polygonOffset && m.polygonOffsetFactor].join(); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o);
  });
  for (const list of sets.values()) {
    if (list.length < 2) continue; const p = [], r = [], u = [], c = [], base = list[0].material, M = new THREE.Matrix4();
    for (const o of list) {
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(M.multiplyMatrices(back, o.matrixWorld)); if (!g.attributes.normal) g.computeVertexNormals();
      const flip = o.matrixWorld.determinant() < 0; if (flip && base.side !== THREE.DoubleSide) return;
      p.push(...g.attributes.position.array); r.push(...g.attributes.normal.array); if (base.map) u.push(...g.attributes.uv.array); const q = o.material.color; for (let i = 0; i < g.attributes.position.count; i++) c.push(q.r, q.g, q.b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(r, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (base.map) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    const m = base.clone(); m.color.setHex(0xffffff); m.vertexColors = true; const mesh = new THREE.Mesh(g, m); mesh.name = root.name + '-all'; mesh.renderOrder = list[0].renderOrder; root.add(mesh);
    for (const o of list) o.visible = false;   // 当たり判定に使うので消さずに隠す
  }
}
export function lighten(course) {
  const items = [], v = new THREE.Vector3(), put = (m, day, night) => { const s = m.isInstancedMesh ? m.boundingSphere : (m.geometry.boundingSphere || m.geometry.computeBoundingSphere(), m.geometry.boundingSphere); v.copy(s.center); if (!m.isInstancedMesh) m.updateMatrixWorld(true), v.applyMatrix4(m.matrixWorld); items.push([m, v.x, v.z, s.radius, day, night]); };
  for (const root of [course.group, course.scenery]) for (const o of [...root.children]) {
    const s = SPLIT.find(([r]) => r.test(o.name)); if (s && o.isMesh && o.material.visible !== false) {
      const many = o.isInstancedMesh ? posts(o) : pieces(o); if (o.isInstancedMesh) { o.count = 0; o.frustumCulled = false; } else o.geometry = EMPTY;
      for (const m of many) { m.name = o.name; o.add(m); put(m, s[1], s[2]); }
      continue;
    }
    const q = NEAR.find(([r]) => r.test(o.name)); if (q) { put(o, q[1], q[2]); continue; }
    if (BUILDING.test(o.name)) { mergeBuilding(o); const b = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere()), big = b.radius > 14; items.push([o, b.center.x, b.center.z, b.radius, big ? 900 : 420, big ? 300 : 180]); }
  }
  let x0 = 1e9, z0 = 0, was = null;
  return (x, z, night, all) => { const key = night + ',' + all; if (Math.hypot(x - x0, z - z0) < 8 && key === was) return; x0 = x; z0 = z; was = key; for (const [o, a, b, r, day, dark] of items) o.visible = all || Math.hypot(a - x, b - z) - r < (night ? dark : day); };
}
