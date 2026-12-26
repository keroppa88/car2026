import * as THREE from '../lib/three.module.js';

// Low fog pooled in the hollows of the moor, close to the ground. One instanced
// mesh of small, round, soft puffs on a world-anchored grid around the camera.
// A grid cell only holds fog when it lies lower than the ground around it, so
// the fog gathers at the foot of the slopes; many overlapping puffs make a
// fluffy bank with no straight edge.
const RADIUS = 260;
const CELL = 30;

export function createMoorFog(scene, course, options = {}) {
  const { groundHeightAt } = course, PUFFS = options.puffs ?? 10;   // puffs, strength: 霧の粒の数と濃さ(赤城山の実写風は、うすく少なく)
  const texture = makePuffTexture();
  const time = { value: 0 };
  const tint = { value: new THREE.Color(0xc9cdc6) };
  const hash = (a, b, salt) => {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ salt;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };

  // 赤城用: 道路沿いの一部区間だけ、左右どちらかの路肩に柔らかい霧の塊を固定配置。
  // ルート距離で約125mごとに候補を置き、一定間隔の帯に見えないよう間引く。
  const roadPuffs = [];
  if (options.roadside && course.route?.length > 1) {
    const route = course.route;
    let travelled = 0, nextAt = 85, patch = 0;
    for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i], b = route[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < 0.001) continue;
      while (travelled + length >= nextAt) {
        if (hash(patch, 0, 0x51) > 0.34) {
          const t = (nextAt - travelled) / length;
          const px = a.x + dx * t, pz = a.z + dz * t;
          const nx = dz / length, nz = -dx / length;
          const side = hash(patch, 0, 0x91) < 0.5 ? -1 : 1;
          const offset = 8 + hash(patch, 1, 31) * 12;
          const cx = px + nx * side * offset, cz = pz + nz * side * offset;
          for (let k = 0; k < 5; k++) {
            const angle = hash(patch, k, 13) * Math.PI * 2;
            const spread = Math.sqrt(hash(patch, k, 29)) * 14;
            const x = cx + Math.cos(angle) * spread;
            const z = cz + Math.sin(angle) * spread;
            const width = 20 + hash(patch, k, 47) * 22;
            const height = width * (0.28 + hash(patch, k, 53) * 0.16);
            const y = groundHeightAt(x, z) + height * (0.22 + hash(patch, k, 61) * 0.12);
            roadPuffs.push({ x, y, z, width, height, depth: 0.55 + hash(patch, k, 67) * 0.35 });
          }
        }
        nextAt += 125;
        patch++;
      }
      travelled += length;
    }
  }
  // 秋名湖用(options.lakes: [{ pts: [[x, z], ...], y }]): 湖の上、岸から約 20m 沖に、岸にそって水面のモヤ
  for (const L of options.lakes || []) {
    const P = L.pts, nP = P.length; let area = 0;
    for (let i = 0; i < nP; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % nP]; area += ax * bz - bx * az; }
    const inside = (x, z) => { let c = false; for (let i = 0, j = nP - 1; i < nP; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    let nextAt = 0, travelled = 0, patch = 0;
    for (let i = 0; i < nP; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % nP], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
      if (length < 0.001) continue;
      const sgn = area > 0 ? 1 : -1, nx = -dz / length * sgn, nz = dx / length * sgn;   // 湖の内側への向き
      while (travelled + length >= nextAt) {
        const t = (nextAt - travelled) / length;
        if (hash(patch, 5, 0x77) > 0.12) {
          const off = 20 + (hash(patch, 6, 0x37) - 0.5) * 8;
          const cx = ax + dx * t + nx * off, cz = az + dz * t + nz * off;
          if (inside(cx, cz)) for (let k = 0; k < 6; k++) {
            const angle = hash(patch, k, 0x13) * Math.PI * 2, spread = Math.sqrt(hash(patch, k, 0x29)) * 10;
            const x = cx + Math.cos(angle) * spread, z = cz + Math.sin(angle) * spread;
            const width = 26 + hash(patch, k, 0x47) * 20, height = width * (0.22 + hash(patch, k, 0x53) * 0.12);
            roadPuffs.push({ x, y: L.y + height * 0.22, z, width, height, depth: 2.85 + hash(patch, k, 0x67) * 0.15 });   // +2 = 湖のモヤの目印
          }
        }
        nextAt += 20; patch++;
      }
      travelled += length;
    }
  }
  const cells = Math.ceil(RADIUS / CELL);
  const capacity = Math.ceil(Math.PI * cells * cells) * PUFFS + roadPuffs.length;
  const material = new THREE.ShaderMaterial({
    uniforms: { fogMap: { value: texture }, time, tint, lakeMist: { value: new THREE.Vector4(1, 1, 1, 1) } },   // lakeMist: 湖のモヤだけの色あい(xyz、色にかける)と濃さ(w)
    vertexShader: `
      uniform float time;
      varying vec2 fogUv;
      varying float fogFade; varying vec3 fogHue; uniform vec4 lakeMist;
      void main() {
        vec4 centre = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        // Slow drift and a gentle swell, different for every puff.
        centre.x += sin(time * 0.06 + centre.z * 0.013) * 6.0;
        centre.z += cos(time * 0.045 + centre.x * 0.011) * 4.0;
        centre.y += sin(time * 0.2 + centre.x * 0.05) * 0.4;
        vec4 view = viewMatrix * modelMatrix * centre;
        float range = length(view.xyz);
        // Clear right around the camera and far away, so no puff pops in.
        // The instance's z scale carries how deep the hollow is (0..1).
        float deep = length(instanceMatrix[2].xyz), onLake = step(1.5, deep); fogHue = mix(vec3(1.0), lakeMist.xyz, onLake);
        fogFade = (deep - 2.0 * onLake) * mix(1.0, lakeMist.w, onLake)
          * smoothstep(8.0, 30.0, range) * (1.0 - smoothstep(${(RADIUS * 0.7).toFixed(1)}, ${RADIUS.toFixed(1)}, range));
        view.xy += position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        fogUv = uv;
        gl_Position = projectionMatrix * view;
        if (fogFade < 0.0177) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // 薄すぎて見えない粒は塗らない(画面いっぱいの無駄な塗りを省く)
      }`,
    fragmentShader: `
      uniform sampler2D fogMap;
      uniform vec3 tint;
      varying vec2 fogUv;
      varying float fogFade; varying vec3 fogHue;
      void main() {
        float alpha = texture2D(fogMap, fogUv).a * ${(0.225 * (options.strength ?? 1)).toFixed(4)} * fogFade;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(tint * fogHue, alpha);
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, capacity);
  mesh.frustumCulled = false;
  mesh.name = 'MoorGroundFog';
  mesh.renderOrder = 2;
  scene.add(mesh);

  // How far a spot sits below the ground around it, 0 (not a hollow) to 1.
  // Cached per cell: the terrain never changes.
  const hollowCache = new Map();
  const hollowAt = (cellX, cellZ) => {
    const key = cellX * 100003 + cellZ;
    let depth = hollowCache.get(key);
    if (depth !== undefined) return depth;
    const x = cellX * CELL, z = cellZ * CELL;
    let around = 0;
    for (let k = 0; k < 8; k++) {
      const angle = k / 8 * Math.PI * 2;
      around += groundHeightAt(x + Math.cos(angle) * 80, z + Math.sin(angle) * 80);
    }
    depth = THREE.MathUtils.smoothstep(around / 8 - groundHeightAt(x, z), 0.2, 2.4);
    hollowCache.set(key, depth);
    return depth;
  };
  const matrix = new THREE.Matrix4();
  const lastCentre = new THREE.Vector2(Infinity, Infinity);
  const relay = (cx, cz) => {
    const gx = Math.round(cx / CELL), gz = Math.round(cz / CELL);
    let n = 0;
    for (let iz = -cells; iz <= cells; iz++) {
      for (let ix = -cells; ix <= cells; ix++) {
        const cellX = gx + ix, cellZ = gz + iz;
        if (Math.hypot(cellX * CELL - cx, cellZ * CELL - cz) > RADIUS + CELL) continue;
        const depth = hollowAt(cellX, cellZ);
        // Not every hollow holds fog, so it lies here and there.
        if (depth < 0.05 || hash(cellX, cellZ, 3) > 0.9) continue;
        const puffs = Math.round(PUFFS * (0.5 + depth * 0.5));
        for (let k = 0; k < puffs && n < capacity; k++) {
          // Puffs cluster round the cell centre, overlapping one another.
          const angle = hash(cellX, cellZ, 7 + k) * Math.PI * 2;
          const r = Math.sqrt(hash(cellX, cellZ, 17 + k)) * CELL * 0.75;
          const x = cellX * CELL + Math.cos(angle) * r;
          const z = cellZ * CELL + Math.sin(angle) * r;
          const width = 16 + hash(cellX, cellZ, 29 + k) * 18;
          const height = width * (0.28 + hash(cellX, cellZ, 41 + k) * 0.12);
          // Centre a little above the ground; the soft lower edge sinks in.
          matrix.makeScale(width, height, depth);
          matrix.setPosition(x, groundHeightAt(x, z) + height * 0.3, z);
          mesh.setMatrixAt(n++, matrix);
        }
      }
    }
    // 道沿いの霧も、カメラから遠すぎない塊だけ追加。塊自体はワールド座標に固定。
    for (const puff of roadPuffs) {
      if (Math.hypot(puff.x - cx, puff.z - cz) > RADIUS + 45) continue;
      matrix.makeScale(puff.width, puff.height, puff.depth);
      matrix.setPosition(puff.x, puff.y, puff.z);
      mesh.setMatrixAt(n++, matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  };
  return {
    mesh,
    update(dt, camera, color, hidden) {
      time.value += dt;
      if (color) tint.value.copy(color).lerp(new THREE.Color(1, 1, 1), 0.35);
      mesh.visible = !hidden;
      const cx = camera.position.x, cz = camera.position.z;
      if (Math.hypot(cx - lastCentre.x, cz - lastCentre.y) > 8) {
        lastCentre.set(cx, cz);
        relay(cx, cz);
      }
    },
  };
}

// One round, soft puff: dense in the middle, fading smoothly to nothing well
// inside the square, so no edge of the sheet ever shows.
function makePuffTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2 - 1);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    // Gaussian-like falloff, exactly zero at the rim.
    const a = Math.exp(-t * t * 3.2) * (1 - t);
    g.addColorStop(t, `rgba(255,255,255,${a.toFixed(3)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
