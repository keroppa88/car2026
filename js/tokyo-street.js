import * as T from '../lib/three.module.js';

// Two opposing approaches share a phase. Pedestrians crossing them walk
// during the other phase and finish before the amber / all-red interval.
export function signalState(seconds, phase, pedestrian) {
  const t = (seconds + phase * 36) % 72;
  if (pedestrian) return t < 36 || t >= 66 ? 2 : t < 62 || t % 1 < .5 ? 0 : 3;
  return t < 31 ? 0 : t < 34 ? 1 : 2;
}

function face(ped, state) {
  const canvas = document.createElement('canvas');
  canvas.width = ped ? 96 : 288; canvas.height = ped ? 192 : 96;
  const c = canvas.getContext('2d');
  c.fillStyle = '#23292e'; c.fillRect(0,0,canvas.width,canvas.height);
  const colors = ['#00ffb2','#ffca15','#ff3526'];
  for (const i of ped ? [2,0] : [0,1,2]) {
    const on = i === state;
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

function lightPool() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d'), gradient = c.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#ffe3b5'); gradient.addColorStop(.5,'#ffe3b55a'); gradient.addColorStop(1,'#ffe3b500');
  c.fillStyle = gradient; c.fillRect(0,0,64,64);
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,opacity:.42,depthWrite:false,blending:T.AdditiveBlending});
}

export function buildStreet(data, group) {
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
    const fronts = [0,1].map(phase=>{
      const material = new T.MeshBasicMaterial({map:maps[2],toneMapped:false});
      signals.push({phase,ped,material,maps});
      return batch(panel,material);
    });
    for (const [x,z,a,phase,reach] of ped ? data.ped : data.car) {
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
      for (const s of signals) s.material.map = s.maps[signalState(seconds,s.phase,s.ped)];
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
