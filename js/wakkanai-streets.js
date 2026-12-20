import * as T from '../lib/three.module.js';

// Eight bays per row. The bottom course includes entrances and a concrete plinth.
// Use mipmaps so individual frames disappear cleanly in the aerial view.
export function siding(industrial) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  function rect(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.setTransform(1,0,0,1,col*128,(7-row)*128);
      rect(0,0,128,128,'#f4f3f1');
      for (let i=0; i<128; i+=8) {
        if (industrial) rect(i,0,2,128,'#d1d4d5');
        else rect(0,i,128,1,'#d5d4d1');
      }
      if (row === 0) {
        rect(0,113,128,15,'#9b9a96');
        rect(0,112,128,3,'#737370');
      }
      if (row === 0 && col % 4 === 0) {
        if (industrial) {
          rect(8,10,112,118,'#575e61');
          rect(12,14,104,114,'#b6bcc0');
          for (let j=16;j<126;j+=5) rect(12,j,104,1,'#79858c');
        } else {
          rect(35,32,58,96,'#444648');
          rect(39,36,50,89,'#735f53');
          rect(45,42,19,70,'#465763');
          rect(80,78,3,18,'#d1d5d2');
          rect(24,26,80,6,'#565c61');
          rect(24,32,80,5,'#0002');
          rect(99,72,12,16,'#686966');
        }
        continue;
      }
      if (industrial && (col+row)%3 !== 1) continue;
      const seed = (col*13+row*7)%5;
      const w = industrial ? 84 : [54,80,74,83,62][seed];
      const h = industrial ? 27 : seed === 0 ? 40 : 55;
      const x = (128-w)/2, y = industrial ? 26 : 31;
      rect(x+2,y+4,w+4,h+4,'#0003');
      rect(x-2,y-2,w+4,h+4,'#818a90');
      rect(x,y,w,h,'#303a43');
      rect(x+3,y+3,w-6,h-6,['#677c8b','#425565','#607283','#536a77','#6d818b'][seed]);
      rect(x+3,y+h*.53,w-6,h*.47-3,'#14233155');
      if (!industrial && seed%2) {
        rect(x+3,y+3,9,h-6,'#c6c8be99');
        rect(x+w-12,y+3,9,h-6,'#c6c8be99');
      }
      rect(62,y,4,h,'#394147');
      rect(x-3,y+h+1,w+6,3,'#bdc3c2');
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new T.MeshLambertMaterial({map});
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec3 span = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      float width = abs(normal.x)>.5 ? span.z : span.x;
      float bays = max(1., floor(width / ${industrial ? '4.2' : '3.25'} + .5));
      float offset = floor(4.*fract(abs(instanceMatrix[3].x*.349 + normal.x*.31 + normal.z*.17)));
      vMapUv = vec2(uv.x*bays + offset,(uv.y*span.y-2.)/3.05)/8.;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 panel = texture2D(map, vMapUv);
      if (vMapUv.y < 0.) panel.rgb = vec3(.26);
      diffuseColor *= panel;`);
  };
  mat.customProgramCacheKey = () => industrial ? 'wak-shed' : 'wak-house';
  return mat;
}

// Unit gable prism with a short fascia, ridge along local X.
function gable() {
  const points = [];
  const a = [-.5,0,-.5], b = [.5,0,-.5], c = [.5,0,.5], d = [-.5,0,.5];
  const e = [-.5,1,0], f = [.5,1,0];
  for (const p of [a,e,b,b,e,f,d,c,e,c,f,e,a,d,e,b,f,c,a,b,c,a,c,d]) points.push(...p);
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.computeVertexNormals();
  return g;
}

export function neighbourhoods(root, clusters, box) {
  const house = siding(false), shed = siding(true), pitched = gable();
  const metal = new T.MeshLambertMaterial({side:T.DoubleSide});
  const dummy = new T.Object3D(), tint = new T.Color();
  const walls = [0xc8c1b5,0xe1ded5,0xb1b9bc,0xb9a89e,0xccccbe,0x9ea6a7,0xd3cbc3,0xb5b7b2];
  const roofs = [0x697781,0x798891,0x777b80,0x74797c,0x636f77,0x91989c,0x7b8284,0x87898b];
  for (const group of clusters.values()) {
    const batches = [[],[],[],[]];
    for (const item of group) {
      const [x,,z,w,d,,h] = item;
      const seed = (Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0;
      const warehouse = w*d > 420 && h < 10 && (z < -500 || x > -1500 || seed%3 === 0);
      const ridge = h < 8 && Math.min(w,d) < 17 && seed%5 < 2;
      item.push(seed);
      batches[warehouse ? 1 : 0].push(item);
      batches[ridge ? 3 : 2].push(item);
    }
    batches.forEach((items,j) => {
      if (!items.length) return;
      const top = j>=2, ridge = j===3;
      const batch = new T.InstancedMesh(ridge ? pitched : box, [house,shed,metal,metal][j],items.length);
      items.forEach(([x,y,z,w,d,a,h,roofTint,seed],i) => {
        const swap = ridge && d>w;
        const color = top ? roofTint ?? roofs[(seed>>>8)%8] : walls[(seed>>>4)%8];
        batch.setColorAt(i,tint.set(color));
        dummy.rotation.y = -a + (swap ? Math.PI/2 : 0);
        dummy.position.set(x,top ? y+h+(ridge ? -.03 : .14) : y+(h-2)/2,z);
        if (ridge) dummy.scale.set(Math.max(w,d)+.54,Math.min(2.25,Math.min(w,d)*.21),Math.min(w,d)+.54);
        else dummy.scale.set(top ? w+.45 : w,top ? .34 : h+2,top ? d+.45 : d);
        dummy.updateMatrix();
        batch.setMatrixAt(i,dummy.matrix);
      });
      root.add(batch);
    });
  }
}

// Thin roadside details are batched separately from the building silhouettes.
export function roadside(root, marked, clear, height, blocked) {
  const concrete = 0x898984, steel = 0x737c81, dark = 0x43494c;
  const white = 0xf2f1e4, red = 0xc93629;
  const bins = new Map(), occupied = new Map();
  const id = (x,z) => Math.floor(x/24)*4096+Math.floor(z/24);
  const parts = [new T.CylinderGeometry(.5,.5,1,7),new T.BoxGeometry(),
    new T.CylinderGeometry(.5,0,1,3)];
  const mat = new T.MeshLambertMaterial(), dummy = new T.Object3D();
  const up = new T.Vector3(0,1,0), delta = new T.Vector3();
  let bin;
  function put(type,color) {
    dummy.updateMatrix();
    bin[type].push([dummy.matrix.clone(),color]);
  }
  function beam(a,b,r,color) {
    dummy.position.lerpVectors(a,b,.5);
    delta.subVectors(b,a);
    dummy.scale.set(r,delta.length(),r);
    dummy.quaternion.setFromUnitVectors(up,delta.normalize());
    put(0,color);
  }
  function open(x,z) {
    if (!clear(x,z) || blocked(x,z,.65)) return false;
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const list=occupied.get(id(x,z)+4096*i+j);
      if (list?.some(([u,v])=>(x-u)**2+(z-v)**2<100)) return false;
    }
    return true;
  }
  function connect(a,b) {
    if (a.distanceTo(b)>58) return;
    for (let i=1; i<9; i++) {
      const p = a.clone().lerp(b,i/9);
      if (blocked(p.x,p.z,.25) || height(p.x,p.z)>p.y-6) return;
    }
    for (const offset of [0,-.77]) {
      const p = a.clone(), q = a.clone();
      p.y += offset;
      for (let i=1; i<=5; i++) {
        q.lerpVectors(a,b,i/5);
        q.y += offset - .65*Math.sin(i*Math.PI/5);
        beam(p,q,.034,dark);
        p.copy(q);
      }
    }
  }
  let next=0, last=null, seq=0, previous;
  for (const r of marked) {
    if (r.w>12 || r.w<3) continue;
    if (previous !== r.a) {next=13; last=null; seq=0;}
    previous=r.b;
    const length=Math.hypot(r.u-r.x,r.v-r.z);
    const city = (r.x< -950 && r.x> -4650 && r.z<1460 && r.z> -2490) ||
      (r.x< -4650 && r.z< -2450) || (r.x>=-950 && r.x<1950 && r.z<950);
    const spacing=city ? 39 : 54;
    for (;next<length;next+=spacing,seq++) {
      const x=r.x+r.dx*next, z=r.z+r.dz*next;
      const dir = Math.abs(r.dx)>Math.abs(r.dz) ? Math.sign(r.dx) : Math.sign(r.dz);
      const side = city ? dir : seq%2 ? -1 : 1;
      const nx=r.dz*side,nz=-r.dx*side;
      const u=x+nx*(r.w+1.18),v=z+nz*(r.w+1.18);
      const y=height(u,v);
      if (y<.6 || Math.abs(y-height(x,z))>1 || !open(u,v)) {last=null;continue;}
      const key=id(u,v);
      if (!occupied.has(key)) occupied.set(key,[]);
      occupied.get(key).push([u,v]);
      const k=Math.floor(u/512)*4096+Math.floor(v/512);
      if (!bins.has(k)) bins.set(k,[[],[],[]]);
      bin=bins.get(k);
      const point=(h,inset=0)=>new T.Vector3(u-nx*inset,y+h,v-nz*inset);
      const block=(h,inset,w,dy,d,color,type=1)=>{
        dummy.position.copy(point(h,inset));
        dummy.rotation.set(0,Math.atan2(-nz,nx),0);
        dummy.scale.set(w,dy,d);
        put(type,color);
      };
      if (city) {
        beam(point(-.25),point(10.5),.27,concrete);
        for (let i=0;i<4;i++) beam(point(.55+i*.21),point(.76+i*.21),.278,i%2 ? 0xe5ac40 : dark);
        for (const h of [9.4,10.17]) {
          block(h,0,1.55,.115,.1,dark);
          for (const side of [-.54,.54]) block(h+.13,side,.12,.21,.12,0xb7bfc1);
        }
        const top=point(10.37);
        if (last) connect(last,top);
        last=top;
        if (seq%2===0 && r.w>3.4) {
          beam(point(7.3),point(8.15,2.25),.096,steel);
          block(8.14,2.4,.98,.17,.4,steel);
          block(8.04,2.4,.84,.06,.32,white);
        }
      } else {
        // Hokkaido snow markers hang just over the edge line.
        beam(point(-.25),point(6.6),.145,steel);
        beam(point(6.55),point(6.55,1.58),.105,steel);
        beam(point(5.8),point(6.52,.69),.065,steel);
        for (let i=0;i<4;i++) block(6.4-i*.23,1.58,.18,.24,.085,i%2?red:white);
        block(5.33,1.58,.55,.59,.18,red,2);
        for (let i=0;i<5;i++) beam(point(.48+i*.26),point(.74+i*.26),.155,i%2?white:red);
      }
    }
    next-=length;
  }
  const clusters=[];
  const tint=new T.Color();
  for (const bucket of bins.values()) {
    const group=new T.Group();
    bucket.forEach((items,j)=>{
      if (!items.length) return;
      const batch=new T.InstancedMesh(parts[j],mat,items.length);
      items.forEach(([matrix,color],i)=>{
        batch.setMatrixAt(i,matrix);
        batch.setColorAt(i,tint.set(color));
      });
      group.add(batch);
    });
    const p=new T.Vector3().setFromMatrixPosition(bucket[0][0][0]);
    clusters.push([group,Math.floor(p.x/512)*512+256,Math.floor(p.z/512)*512+256]);
    root.add(group);
  }
  return camera=>{
    const {x,y,z}=camera.position;
    for (const [group,u,v] of clusters) group.visible=(x-u)**2+(z-v)**2+y*y<1100**2;
  };
}

// Greyscale asphalt aggregate. World-aligned UVs keep the grain continuous
// through bends and across separately triangulated junctions.
export function asphaltGrain() {
  const size=256, data=new Uint8Array(size*size*4);
  let state=572;
  for (let i=0;i<data.length;i+=4) {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const value=192+(state>>>26);
    data[i]=data[i+1]=data[i+2]=value;
    data[i+3]=255;
  }
  const tex=new T.DataTexture(data,size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

// Bake contact shade into the spare channel of each existing 4 m yard mask.
export function footprintShade(houses, pixels, col, row) {
  const x0=(col-600)*16, z0=(row-400)*16;
  for (const [X,Z,L,D,A] of houses) {
    const x=X/10-x0,z=Z/10-z0;
    const r=(L+D)/20+5;
    if (x < -r || z < -r || x>1600+r || z>1600+r) continue;
    const c=Math.cos(A/100),s=Math.sin(A/100);
    for (let i=Math.max(0,Math.floor((x-r)/4));i<400 && i*4<x+r;i++) {
      for (let j=Math.max(0,Math.floor((z-r)/4));j<400 && j*4<z+r;j++) {
        const u=i*4+2-x+1.2,v=j*4+2-z+.75;
        const d=Math.max(Math.abs(u*c+v*s)-L/20,Math.abs(v*c-u*s)-D/20);
        const k=4*(i+400*j)+1;
        pixels[k]=Math.max(pixels[k],Math.min(255,Math.max(0,195-55*d)));
      }
    }
  }
}
