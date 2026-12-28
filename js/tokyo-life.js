// TOKYO: 走る車(自車のまわりに出る)・駐車の車・歩道の人。
// 車の形は大阪と同じ簡易な車(osaka-mob.js)、人の絵は稚内と榛名湖の物から東京に合う人だけ(tools/tokyo_tidy/people.py)。
import * as T from '../lib/three.module.js';
import { buildMobCarGeos, placeParkedMobCars, parkedGlass } from './osaka-mob.js?v=20261228-tk2';
import { nearbyInstances } from './wakkanai-nearby.js?v=3';
import { PEOPLE } from './wakkanai-people.js?v=20261228-tk2';
import { sprites, poses } from './harunako-visitors.js?v=20261228-tk2';
import { loadNet, createTraffic } from './tokyo-traffic.js?v=5';

// 板の人(いつも視点の方を向き、見る角度で正面・後ろ・横の絵にかわる。稚内・榛名湖と同じ)
function cards(list, picture, night, tone) {
  const n = list.length, tex = new T.TextureLoader().load(picture); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new T.MeshLambertMaterial({ map: tex, alphaTest: .38, name: 'TokyoPeople', color: tone });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rF; attribute vec4 rB; attribute vec4 rS; attribute vec3 asp; attribute vec2 hd;')
    .replace('#include <beginnormal_vertex>', `vec3 ctr = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, camP = -transpose(mat3(viewMatrix)) * viewMatrix[3].xyz;
      vec2 c = camP.xz - ctr.xz; c = length(c) > 1e-4 ? normalize(c) : vec2(0., 1.); vec2 f = vec2(sin(hd.x), cos(hd.x)), R = vec2(c.y, -c.x); float d = dot(f, c), a; vec4 rc;
      if (d > .7071) { rc = rF; a = asp.x; } else if (d < -.7071) { rc = rB; a = asp.y; } else { rc = rS; a = asp.z; if (dot(f, R) > 0.) { rc.x += rc.z; rc.z = -rc.z; } }
      vMapUv = rc.xy + uv * rc.zw; vec3 objectNormal = vec3(c.x, 0., c.y);`)
    .replace('#include <begin_vertex>', 'vec3 transformed = vec3(R.x, 0., R.y) * position.x * a * hd.y + vec3(0., position.y * hd.y, 0.);'); };
  const g = new T.PlaneGeometry(1, 1).translate(0, .5, 0), mesh = new T.InstancedMesh(g, mat, n), M = new T.Matrix4(), at = (k, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s); g.setAttribute(k, a); return a; };
  const views = [at('rF', 4), at('rB', 4), at('rS', 4)], asp = at('asp', 3), hd = at('hd', 2);
  list.forEach(({ x, y, z, a, tall, uv, ratio }, i) => { for (const k of [0, 1, 2]) { views[k].setXYZW(i, ...uv[k]); asp.array[i * 3 + k] = ratio[k]; } hd.setXY(i, a, tall); mesh.setMatrixAt(i, M.makeTranslation(x, y, z)); });
  mesh.name = 'tokyo-people'; return { mesh, near: nearbyInstances([mesh], 90, 0, night) };
}

export async function tokyoLife(scene, city, { mobile = false } = {}) {
  const [net, who] = await Promise.all(['nihonbashi-traffic.json?v=4', 'nihonbashi-people.json?v=2'].map((f) => fetch('map/' + f).then((r) => r.json())));
  // ---- 人 ----
  const wak = [], har = [], keys = Object.keys(poses), dark = [[], []];
  who.forEach(([x, z, a, id, ground], i) => {
    const y = ground === undefined ? .16 : .03, late = (Math.imul(i + 7, 2654435761) >>> 0) / 4294967296 < .38;   // 夜は人を減らす
    if (id < 100) { const [, , tall, uv, ratio] = PEOPLE[id]; wak.push({ x, y, z, a, tall, uv, ratio }); dark[0].push(late && ![30, 40, 28, 29].includes(id) ? 1 : 0); }
    else { const [tall, f, b = f, s = f] = poses[keys[id - 100]], q = [f, b, s].map((k) => sprites[k]); har.push({ x, y, z, a, tall, uv: q.map(([u, v, w, h]) => [u / 1344, v / 1120, w / 1344, h / 1120]), ratio: q.map(([, , w, h]) => w / h) }); dark[1].push(late ? 1 : 0); }
  });
  const crowd = [cards(wak, 'picture/wakkanai-people.webp?v=20261223-people-e455926', new Uint8Array(dark[0]), 0xe6e6e6), cards(har, 'picture/harunako-visitors.webp?v=1', new Uint8Array(dark[1]), 0xa9a49e)]; for (const c of crowd) scene.add(c.mesh);
  // ---- 駐車の車(近くだけ描く) ----
  const lot = [], cells = new Map(), key = (x, z) => Math.floor(x / 40) * 8192 + Math.floor(z / 40);
  for (const [x, z, heading] of net.park) { const p = { x, y: .04, z, heading, v: 0, halfL: 2.3, halfW: .95, still: true, placed: true, id: 9999 }, k = key(x, z); lot.push(p); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  const made = []; placeParkedMobCars(T, scene, lot, { smoked: .5, made }); const nearLot = nearbyInstances(made, 120);
  const parked = (x, z, r) => { const o = []; for (let i = Math.floor((x - r) / 40); i <= Math.floor((x + r) / 40); i++) for (let j = Math.floor((z - r) / 40); j <= Math.floor((z + r) / 40); j++) for (const p of cells.get(i * 8192 + j) || []) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) o.push(p); return o; };
  // ---- 走る車 ----
  const count = mobile ? 18 : 30, traffic = createTraffic(loadNet(net.segs), { count, parked, signal: (p) => city.signal?.(p) ?? 0 });
  const G = buildMobCarGeos(T, { detail: true, glass: true }), PAINT = [0xe8e8e8, 0xe8e8e8, 0x1c1c1e, 0x1c1c1e, 0xa7abb0, 0xa7abb0, 0x20242c, 0x7d1d1d, 0x1f3a6b, 0x16213a, 0x2f4a3a, 0xc9b88f, 0x5a5d62, 0x0f1830];   // 白・黒・銀が多め
  const L = (o) => new T.MeshLambertMaterial({ side: T.DoubleSide, ...o }), B = (o) => new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, ...o });
  const mats = { body: L({}), dark: L({ vertexColors: true }), lamp: B({ color: 0x9a9a9a }), headR: B({ color: 0xb8b8b8 }), headS: B({ color: 0xb8b8b8 }), glass: parkedGlass(T, 0, true) };
  const mesh = Object.fromEntries(Object.entries(mats).map(([k, m]) => { const o = new T.InstancedMesh(G[k], m, count); o.name = 'tokyo-cars-' + k; o.frustumCulled = false; scene.add(o); return [k, o]; }));   // 番号(id)ごとに場所を決めておく(窓の濃さが途中でかわらないように)
  // ブレーキ灯: 止まる車・止まっている車の後ろを明るく
  mesh.lamp.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3); mesh.body.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  // 足元のうすい影(曇りや日かげでも、車が浮いて見えないように)
  const shade = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const q = c.getContext('2d'); q.filter = 'blur(4px)'; q.fillStyle = '#000'; q.fillRect(6, 7, 20, 50); const o = new T.InstancedMesh(new T.PlaneGeometry(2.5, 5.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }), count); o.name = 'tokyo-cars-shade'; o.frustumCulled = false; scene.add(o); return o; })();
  // 夜: 前の路面を照らす明かり
  const beam = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const q = c.getContext('2d'); for (const x of [23, 41]) { const g = q.createRadialGradient(x, 104, 2, x, 72, 58); g.addColorStop(0, 'rgba(255,240,214,.75)'); g.addColorStop(.5, 'rgba(255,236,205,.28)'); g.addColorStop(1, 'rgba(255,236,205,0)'); q.fillStyle = g; q.fillRect(0, 0, 64, 128); } const e = q.createLinearGradient(0, 0, 64, 0); e.addColorStop(0, '#000'); e.addColorStop(.3, 'rgba(0,0,0,0)'); e.addColorStop(.7, 'rgba(0,0,0,0)'); e.addColorStop(1, '#000'); q.fillStyle = e; q.fillRect(0, 0, 64, 128); const f = q.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, '#000'); f.addColorStop(.3, 'rgba(0,0,0,0)'); f.addColorStop(.68, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000'); q.fillStyle = f; q.fillRect(0, 0, 64, 128);
    const o = new T.InstancedMesh(new T.PlaneGeometry(5.4, 13).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, .06, 8.3), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }), count); o.name = 'tokyo-cars-beam'; o.frustumCulled = false; o.visible = false; scene.add(o); return o; })();
  // タクシー: 5 台に 1 台。黒い車体に、屋根の黄色いあんどんと緑のナンバーを足す
  const taxi = (k) => k % 5 === 1, cab = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'); q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillStyle = '#ffc814'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#1a1408'; q.font = '900 46px "Arial Black",Arial,sans-serif'; q.fillText('TAXI', 128, 35, 210);
    q.fillStyle = '#0c5a34'; q.fillRect(0, 64, 256, 64); q.fillStyle = '#e8efe6'; q.font = '700 15px Arial,sans-serif'; q.fillText('500', 128, 76); q.font = '700 40px Arial,sans-serif'; q.fillText('12-34', 128, 106, 200);
    const P = [], V = [], face = (a, b, d, e, [u0, v0, u1, v1]) => { for (const [p, u, w] of [[a, u0, v0], [b, u1, v0], [d, u1, v1], [a, u0, v0], [d, u1, v1], [e, u0, v1]]) { P.push(...p); V.push(u, w); } };
    const y0 = 1.44, y1 = 1.64, w0 = .34, w1 = .27, zf = .06, zb = -.20, zF = .01, zB = -.15, sign = [0, .5, 1, 1], plain = [.01, .9, .03, .96], plate = [0, 0, 1, .5];
    face([-w0, y0, zf], [w0, y0, zf], [w1, y1, zF], [-w1, y1, zF], sign); face([w0, y0, zb], [-w0, y0, zb], [-w1, y1, zB], [w1, y1, zB], sign); face([-w1, y1, zF], [w1, y1, zF], [w1, y1, zB], [-w1, y1, zB], plain); face([w0, y0, zf], [w0, y0, zb], [w1, y1, zB], [w1, y1, zF], plain); face([-w0, y0, zb], [-w0, y0, zf], [-w1, y1, zF], [-w1, y1, zB], plain);
    face([-.2, .34, 2.358], [.2, .34, 2.358], [.2, .47, 2.358], [-.2, .47, 2.358], plate); face([.2, .67, -2.214], [-.2, .67, -2.214], [-.2, .81, -2.214], [.2, .81, -2.214], plate);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
    const o = new T.InstancedMesh(g, new T.MeshBasicMaterial({ map, side: T.DoubleSide }), Math.ceil((count - 1) / 5)); o.name = 'tokyo-cars-taxi'; o.frustumCulled = false; scene.add(o); return o;
  })();
  const m4 = new T.Matrix4(), col = new T.Color(), one = new T.Vector3(1, 1, 1), v = new T.Vector3(), q4 = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  const all = [...Object.values(mesh), shade, beam], zero = new T.Matrix4().makeScale(0, 0, 0);
  let night = null;
  const life = {
    cars: traffic.cars, stat: traffic.stat, parked, cap: traffic.cap, off: false, shadowBodies: [mesh.body, mesh.dark], casters: made.slice(0, 2),
    update(dt, player, camera, dim) {
      if (dim !== night) { night = dim; mats.headR.color.setHex(dim ? 0xffffff : 0xb8b8b8); mats.headS.color.setHex(dim ? 0xffffff : 0xb8b8b8); shade.visible = !dim; beam.visible = dim; cab.material.color.setScalar(dim ? 1 : .8); mats.glass.userData.day.value = dim ? 0 : 1; }
      for (const c of crowd) c.near(camera.position, night); nearLot(camera.position, night);
      if (!this.off && dt > 0) traffic.update(dt, player);
      let n = 0;
      for (const c of traffic.cars) { const k = c.id, on = c.placed && !this.off; if (!on) { for (const o of all) o.setMatrixAt(k, zero); if (taxi(k)) cab.setMatrixAt((k - 1) / 5, zero); continue; }
        n++; m4.compose(v.set(c.x, .045, c.z), q4.setFromAxisAngle(up, c.heading), one); for (const o of all) o.setMatrixAt(k, m4); if (taxi(k)) cab.setMatrixAt((k - 1) / 5, m4); (k % 2 ? mesh.headR : mesh.headS).setMatrixAt(k, zero);
        mesh.body.setColorAt(k, col.setHex(taxi(k) ? 0x141416 : PAINT[c.paint % PAINT.length])); mesh.lamp.setColorAt(k, col.setScalar(c.brake ? 1.75 : night ? .95 : .7)); }
      for (const o of all) o.instanceMatrix.needsUpdate = true; cab.instanceMatrix.needsUpdate = true; mesh.body.instanceColor.needsUpdate = mesh.lamp.instanceColor.needsUpdate = true;
      document.body.dataset.tokyoCars = String(n);
    },
    // 自車とぶつかる物: まわりの走る車と駐車の車
    solid(x, z) { const o = parked(x, z, 8); for (const c of traffic.cars) if (c.placed && Math.abs(c.x - x) < 8 && Math.abs(c.z - z) < 8) o.push(c); return o; },
  };
  globalThis.__life = life; return life;
}
