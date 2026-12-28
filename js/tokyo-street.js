import * as T from '../lib/three.module.js';

// 1 周 70 秒。組 0 = 広い方の通り、組 1 = 交わる通り。
//   組 0: 青 29 → 黄 3 → 赤+右折矢印 6 → 黄 2 → 全部赤 2 / 組 1: 青 17 → 黄 3 → 右折矢印 4 → 黄 2 → 全部赤 2
// code: 1 の位 = 組、+2 = 右折矢印つき。返す値: 0 青 1 黄 2 赤 3 赤+右折の矢印
export function signalState(seconds, code, pedestrian) {
  const side = code & 1, t = (seconds + (side ? 28 : 0)) % 70, green = side ? 17 : 29, turn = side ? 4 : 6;
  if (pedestrian) {   // 渡る道の車が赤 = もう一方の通りが青の間
    const q = (seconds + (side ? 0 : 28)) % 70, len = side ? 29 : 17; return q < 1 || q > len - 1 ? 2 : q < len - 8 ? 0 : q % 1 < .5 ? 0 : 3;
  }
  if (t < green) return 0; if (t < green + 3) return 1; if (!(code & 2) || t >= green + turn + 5) return 2;
  return t < green + 3 + turn ? 3 : 1;
}

function face(ped, state) {
  const canvas = document.createElement('canvas');
  canvas.width = ped ? 96 : 288; canvas.height = ped ? 192 : 96;
  const c = canvas.getContext('2d');
  c.fillStyle = '#23292e'; c.fillRect(0,0,canvas.width,canvas.height);
  const colors = ['#00ffb2','#ffca15','#ff3526'];
  for (const i of ped ? [2,0] : [0,1,2]) {
    const on = i === state || !ped && state === 3 && i === 2;
    c.save();
    c.translate(ped ? 48 : 48+i*96,ped && !i ? 144 : 48);
    c.fillStyle = '#101519';
    if (ped) c.fillRect(-42,-42,84,84);
    else { c.beginPath(); c.arc(0,0,41,0,2*Math.PI); c.fill(); }
    c.fillStyle = c.strokeStyle = on ? colors[i] : '#323d42';
    if (on) { c.shadowColor = colors[i]; c.shadowBlur = 8; }
    if (ped) {
      c.beginPath(); c.arc(0,-28,7,0,2*Math.PI); c.fill();
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 9;
      for (const line of [[0,-15,0,6],i ? [-13,4,-11,-11,0,-15,11,-11,13,4] :
        [-20,1,-11,-10,0,-15,12,-3,20,-8],i ? [-7,30,-6,6,6,6,7,30] : [-18,28,0,5,17,29]]) {
        c.beginPath();
        for (let j=0;j<line.length;j+=2) c.lineTo(line[j],line[j+1]);
        c.stroke();
      }
    } else {
      c.beginPath(); c.arc(0,0,34,0,2*Math.PI); c.fill();
      if (on) { c.fillStyle = '#ffffff60'; c.beginPath(); c.arc(0,0,23,0,2*Math.PI); c.fill(); }
    }
    c.restore();
  }
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
  return map;
}

// 右折の矢印灯(赤の下に付く)
function turnFace(on) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96; const c = canvas.getContext('2d');
  c.fillStyle = '#23292e'; c.fillRect(0,0,96,96); c.fillStyle = '#101519'; c.beginPath(); c.arc(48,48,41,0,2*Math.PI); c.fill();
  c.strokeStyle = on ? '#00ffb2' : '#262f33'; if (on) { c.shadowColor = '#00ffb2'; c.shadowBlur = 8; } c.lineWidth = 11; c.lineCap = c.lineJoin = 'round';
  c.beginPath(); c.moveTo(21,48); c.lineTo(74,48); c.moveTo(54,27); c.lineTo(75,48); c.lineTo(54,69); c.stroke();
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; return map;
}
// 路面の矢印(1 左折 2 直進 4 右折 の足し算)と、足した停止線。矢印は長さ 5m
function roadPaint(plan) {
  const p = [], quad = (f, a, b, c, d) => { for (const [u, v] of [a, b, c, a, c, d]) p.push(...f(u, v)); };
  for (const [x, z, a, w] of plan.lines) { const s = Math.sin(a), c = Math.cos(a), f = (u, v) => [x + s * v + c * u, .086, z + c * v - s * u]; quad(f, [-w / 2, -.22], [w / 2, -.22], [w / 2, .22], [-w / 2, .22]); }
  for (const [x, z, a, k] of plan.paint) {
    const s = Math.sin(a), c = Math.cos(a), f = (u, v) => [x + s * v + c * u, .086, z + c * v - s * u], b = .085, ahead = k & 2;   // u: 左が +
    quad(f, [-b, 0], [b, 0], [b, ahead ? 3.3 : 2.7], [-b, ahead ? 3.3 : 2.7]); if (ahead) quad(f, [-.36, 3.2], [.36, 3.2], [0, 5], [0, 5]);
    for (const [bit, m] of [[1, 1], [4, -1]]) if (k & bit) { const y = ahead ? 1.5 : 2.5; quad(f, [0, y], [0, y + .42], [m * .62, y + 1.0], [m * .62, y + .58]); quad(f, [m * .55, y + .12], [m * .55, y + 1.5], [m * 1.12, y + 1.0], [m * 1.12, y + 1.0]); }
  }
  for (let i = 0; i < p.length; i += 9) { const A = (p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]); if (A < 0) for (let j = 0; j < 3; j++) [p[i + 3 + j], p[i + 6 + j]] = [p[i + 6 + j], p[i + 3 + j]]; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); const n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new T.BufferAttribute(n, 3));
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: 0xe9e9e6, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 })); m.name = 'tokyoeki-markings'; m.matrixAutoUpdate = false; return m;
}

function lightPool() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d'), gradient = c.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#ffe3b5'); gradient.addColorStop(.5,'#ffe3b55a'); gradient.addColorStop(1,'#ffe3b500');
  c.fillStyle = gradient; c.fillRect(0,0,64,64);
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,opacity:.42,depthWrite:false,blending:T.AdditiveBlending});
}

export function buildStreet(data, group, plan = null) {
  const arrows = new Set(plan?.arrow), off = { car: new Set(plan?.off?.car), ped: new Set(plan?.off?.ped) }; if (plan) group.add(roadPaint(plan));
  const steel = new T.MeshLambertMaterial({color:0x80898e});
  const shell = new T.MeshLambertMaterial({color:0x394048});
  const bulb = new T.MeshLambertMaterial({color:0xeeeeea,emissive:0xffe5b4,emissiveIntensity:0});
  const batches = [], signals = [];
  const box = new T.BoxGeometry(), panel = new T.PlaneGeometry();
  function batch(geometry, material) {
    const matrices = [];
    batches.push({geometry,material,matrices});
    return (x,y,z,a,w,h,d) => {
      const m = new T.Matrix4().makeRotationY(a);
      m.scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
      matrices.push(m.elements);
    };
  }
  const pole = batch(new T.CylinderGeometry(.058,.095,1,7),steel);
  const arm = batch(box,steel), housing = batch(box,shell), lamp = batch(box,bulb);
  const pool = batch(new T.PlaneGeometry().rotateX(-Math.PI/2),lightPool());
  for (const [x,z,a,h] of data.lamps) {
    const u = Math.sin(a), v = Math.cos(a), reach = h*.24;
    pole(x,(h-.35)/2,z,a,1,h+.35,1);
    arm(x+u*reach/2,h-.05,z+v*reach/2,a,.085,.09,reach);
    housing(x+u*reach,h-.06,z+v*reach,a,.39,.14,.92);
    lamp(x+u*reach,h-.16,z+v*reach,a,.34,.075,.83);
    pool(x+u*(reach+1),.17,z+v*(reach+1),a,h*2.1,1,h*1.7);
  }
  for (const ped of [false,true]) {
    const maps = [0,1,2,3].map(state=>face(ped,state));
    const fronts = (ped ? [0,1] : [0,1,2,3]).map(phase=>{
      const material = new T.MeshBasicMaterial({map:maps[2],toneMapped:false});
      signals.push({phase,ped,material,maps});
      return batch(panel,material);
    });
    const turns = ped ? null : [2,3].map(phase=>{ const material = new T.MeshBasicMaterial({map:null,toneMapped:false}), m = [turnFace(false),turnFace(true)]; material.map = m[0]; signals.push({phase,turn:m,material}); return batch(panel,material); });
    for (const [i,[x,z,a,road,reach]] of (ped ? data.ped : data.car).entries()) {
      if (off[ped ? 'ped' : 'car'].has(i)) continue;   // 信号は大通りの交差点だけ
      const phase = !ped && arrows.has(i) ? road+2 : road;
      const h = ped ? 2.55 : 5.45, w = ped ? .37 : 1.42, height = ped ? .74 : .48;
      const u = Math.sin(a), v = Math.cos(a);
      const X = ped ? x+.2*u : x-v*reach, Z = ped ? z+.2*v : z+u*reach;
      const yaw = ped ? a : a+Math.PI, dx = Math.sin(yaw), dz = Math.cos(yaw);
      pole(x,(h+.1)/2,z,a,1,h+.8,1);
      if (!ped) {
        arm((X+x)/2,h+.37,(Z+z)/2,a,reach+.12,.11,.12);
        arm(X,h+.25,Z,a,.1,.2,.1);
      }
      housing(X,h,Z,yaw,w+.045,height+.04,.2);
      housing(X+dx*.12,h+height/2+.015,Z+dz*.12,yaw,w+.055,.045,.36);
      fronts[phase](X+dx*.104,h,Z+dz*.104,yaw,w,height,1);
      if (!ped && phase > 1) { const s = .47, q = X+dz*s, r = Z-dx*s, y = h-.5; housing(q,y,r,yaw,.5,.5,.2); housing(q+dx*.12,y+.24,r+dz*.12,yaw,.5,.04,.32); turns[phase-2](q+dx*.104,y,r+dz*.104,yaw,.47,.47,1); }
    }
  }
  // Keep distant fixtures off the GPU. Refill instance buffers only after
  // camera travel, never allocate individual lights or objects per pole.
  for (const b of batches) {
    const mesh = new T.InstancedMesh(b.geometry,b.material,b.matrices.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.count = 0;
    mesh.name = 'tokyo-street'; group.add(mesh); b.mesh = mesh;
    if (b.material.map && b.material.transparent) mesh.visible = false;
  }
  let seconds = 0, prevX = Infinity, prevZ = Infinity;
  return {
    state: (phase) => signalState(seconds, phase, false),   // 走る車が見る、いまの信号
    setNight(on) {
      bulb.emissiveIntensity = on ? 1.6 : 0;
      for (const b of batches) if (b.material.transparent) b.mesh.visible = on;
    },
    update(dt,camera) {
      seconds += dt;
      for (const s of signals) s.material.map = s.turn ? s.turn[+(signalState(seconds,s.phase,false) === 3)] : s.maps[signalState(seconds,s.phase,s.ped)];
      if (!camera) return;
      const {x,z} = camera.position;
      if ((x-prevX)**2+(z-prevZ)**2 < 8**2) return;
      prevX=x; prevZ=z;
      const sight = globalThis.__sight;
      for (const {mesh,matrices} of batches) {
        mesh.count = 0;
        for (const m of matrices) {
          const d = (x-m[12])**2+(z-m[14])**2;
          if (d > 320**2 || d > 45**2 && sight && !sight.sees(m[12],m[14],9,2)) continue;   // ビルに隠れた街灯・信号は描かない
          mesh.instanceMatrix.array.set(m,16*mesh.count++);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
