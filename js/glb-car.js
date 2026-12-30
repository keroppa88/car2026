// 利用者が作った GLB の自車(model/*.glb)。形・色はファイルのまま使い、タイヤの回転・前輪の向き・灯火だけを動かす。
// 向き: +z が前、+x が車の左、y=0 が路面。単位 m
import * as T from '../lib/three.module.js';
import { GLTFLoader } from '../lib/GLTFLoader.js';

const TURN = Math.PI * 2, R = .305;
function sky(renderer, night) {   // 塗装・ガラスに映る景色: 空・木立・路面
  const s = new T.Scene(), m = new T.ShaderMaterial({ side: T.BackSide, uniforms: { n: { value: night ? 1 : 0 } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; uniform float n;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float N(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main(){ vec3 v = normalize(d); float a = atan(v.x, v.z); vec3 c = mix(vec3(.80, .88, .96), vec3(.16, .34, .72), smoothstep(.0, .75, v.y));
      float cl = smoothstep(.52, .80, N(v.xz / (abs(v.y) + .25) * 2.3) * .65 + N(v.xz / (abs(v.y) + .25) * 6.) * .35); c = mix(c, vec3(1.25), cl * smoothstep(.05, .3, v.y) * .8);
      float tree = .10 + .10 * N(vec2(a * 5., 1.)) + .05 * N(vec2(a * 19., 4.)); c = mix(vec3(.045, .075, .030), c, smoothstep(-.012, .012, v.y - tree)); c = mix(vec3(.13, .13, .125) * (1. - .5 * smoothstep(0., .8, -v.y)), c, smoothstep(-.01, .005, v.y));
      c += vec3(6., 5.6, 5.) * smoothstep(.985, .997, dot(v, normalize(vec3(-.55, .62, .52)))); c = mix(c, c * vec3(.030, .036, .055) + vec3(.004, .005, .009), n); gl_FragColor = vec4(c, 1.); }` });
  const b = new T.Mesh(new T.SphereGeometry(10, 48, 32), m); s.add(b);
  const p = new T.PMREMGenerator(renderer), r = p.fromScene(s, .012).texture; p.dispose(); b.geometry.dispose(); m.dispose(); return r;
}

// 指定した材質の面のうち、where に合う三角形だけを集めた形(車の座標)
function pick(car, names, where) {
  const out = [], a = new T.Vector3(), M = new T.Matrix4(), inv = new T.Matrix4().copy(car.matrixWorld).invert();
  car.traverse((o) => {
    if (!o.isMesh || !names.includes(o.material.name)) return;
    const P = o.geometry.attributes.position, I = o.geometry.index; M.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < I.count; i += 3) {
      const t = [0, 1, 2].map((k) => a.fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(M).toArray()), c = [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);
      if (where(...c)) out.push(...t[0], ...t[1], ...t[2]);
    }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeBoundingBox(); return g;
}
const shine = (g, color) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.visible = false; m.renderOrder = 4; m.name = '灯'; return m; };

export async function loadGlbCar(renderer, url, { scale = 1, glow } = {}) {
  const src = (await new GLTFLoader().loadAsync(url)).scene, car = new T.Group(); car.name = 'GLB の自車';
  car.add(src); car.updateMatrixWorld(true);
  const day = sky(renderer, false), dark = sky(renderer, true), mats = new Map(), wheels = [], onOnly = [], offOnly = [];   // on_ / off_ で始まる名前: ライトを点けた時だけ / 消した時だけ出す部品
  src.traverse((o) => {
    if (o.isMesh) { mats.set(o.material.name, [...(mats.get(o.material.name) || []), o.material]); if (o.material.name === 'glass') { o.renderOrder = 2; o.material.depthWrite = false; } if (o.material.name === 'headlight_glow') { o.renderOrder = 4; o.material.depthWrite = false; o.material.toneMapped = false; } }
    if (/^on_/.test(o.name)) onOnly.push(o); else if (/^off_/.test(o.name)) offOnly.push(o);
    const w = /^Wheel_([FR])([LR])$/.exec(o.name); if (w) wheels.push({ turn: o, spin: o.children[0], front: w[1] === 'F', side: w[2] === 'L' ? 1 : -1, yaw: w[2] === 'L' ? 0 : Math.PI });
  });
  const all = [...new Set([...mats.values()].flat())], reflect = all.filter((m) => m.isMeshStandardMaterial), red = mats.get('red') || [];
  for (const m of mats.get('gap') || []) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; }
  let was = null; const mode = (night) => { if (night === was) return; was = night; for (const m of reflect) { m.envMap = night ? dark : day; m.needsUpdate = true; } }; mode(false);
  for (const m of red) { m.emissive.set(0xff1410); m.emissiveIntensity = 0; }
  // 方向指示器: 前・横・後ろの橙を左右に分けて光らせる。+x が車の左
  const signals = { left: [], right: [] };
  for (const [k, s] of [['left', 1], ['right', -1]]) {
    const at = (names, where) => pick(car, names, (x, y, z) => x * s > .05 && where(z));
    const front = at(['Indicator'], (z) => z > 2), side = at(['Indicator', 'amber'], (z) => z < 2 && z > .3), rear = at(['amber2'], () => true);
    for (const [g, color, size] of [[front, 0xffa21a, .36], [side, 0xb06a10, .2], [rear, 0xffa21a, .4]]) {
      if (!g.attributes.position.count) continue;
      const m = shine(g, color), c = g.boundingBox.getCenter(new T.Vector3()), b = g.boundingBox; car.add(m); signals[k].push(m);
      if (!glow) continue;
      const sp = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xffcc10, transparent: true, depthWrite: false, toneMapped: false, opacity: g === side ? .5 : .8 })); sp.scale.setScalar(size); sp.renderOrder = 4;
      if (g === front) sp.position.set(c.x, c.y, b.max.z + .05); else if (g === rear) sp.position.set(c.x, c.y, b.min.z - .06); else continue;
      m.add(sp);
    }
  }
  const light = (on) => { for (const o of onOnly) o.visible = on; for (const o of offOnly) o.visible = !on; }; light(false);
  car.scale.setScalar(scale);
  car.userData.glbCar = {
    signals,
    // speed: 前向きの速さ m/s, steer: 前輪の角度(左が +), lights: 灯火, brake: ブレーキ
    update(dt, speed, steer, night, lights, brake) {
      mode(!!night);
      for (const w of wheels) { w.spin.rotation.x = (w.spin.rotation.x + speed * dt / (R * scale) * w.side) % TURN; if (w.front) w.turn.rotation.set(0, w.yaw + T.MathUtils.clamp(steer, -.6, .6), 0); }
      light(!!lights); for (const m of red) m.emissiveIntensity = brake ? 1.6 : lights ? .6 : 0;
    },
  };
  return car;
}
