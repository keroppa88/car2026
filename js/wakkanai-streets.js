import {poleStart,onCornerLot} from './wakkanai-cemetery-corner.js?v=1';
import {thinPoles} from './wakkanai-pole-thin.js?v=1';
import {vending} from './wakkanai-vending.js?v=6';
import * as T from '../lib/three.module.js';

import { homeWalls, shedWalls, greyRoofs, flatRoofs, roofColours } from './wakkanai-palette.js?v=5';

const swatches = values => values.map(value => new T.Color(value));
const homes = swatches(homeWalls), sheds = swatches(shedWalls), roofs = swatches(roofColours), flats = swatches(flatRoofs);
// Survey centres in decimetres inside the designated light-blue area.
const blueGables = [[-41411,-3197],[-41415,-3537],[-41474,-3631],[-41245,-3202],[-18377,17009]];
// Ordinary town buildings facing the station: cream walls, flat grey roof,
// entrance on the station side.
export const plainShops = new Set(['-41827,-19844','-41682,-19839']);
const cream = new T.Color(0xe7ddc9), shopRoof = new T.Color(0x959ca0);
const isPlainShop = (x, z) => x > -4184 && x < -4167 && z > -1985 && z < -1983
  && plainShops.has(Math.round(x*10)+','+Math.round(z*10));
const skyRoof = new T.Color(0x82bad5);
// The shrine hall: brown walls under a black roof.
const shrineWall = new T.Color(0x6e4a33), shrineRoof = new T.Color(0x24262a);
const isShrine = (x, z) => x === -6361.1 && z === -5198.3;
function roofColour(seed, area, special, ridge) {
  if (special) return skyRoof;
  // Preserve existing assignments outside the reduced colour groups.
  const slot = (seed & 4095) % roofs.length;
  const blue = (slot >= 11 && slot <= 14) || slot >= 18;
  const pink = slot === 17;
  const variant = seed >>> 16;
  if (area > 340 || (blue && variant % 2 === 0) || (pink && variant % 3 === 0))
    return roofs[(seed >>> 12) % greyRoofs.length];
  if (!ridge && slot >= greyRoofs.length) return flats[(seed >>> 12) % flats.length];
  return roofs[slot];
}
function wallColour(seed, shed) {
  const palette = shed ? sheds : homes;
  return palette[(seed >>> 12) % palette.length];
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

// Find the nearest street from the outline, so entrances face the road even on
// narrow lots. Keep the original footprint and the town's collision grid.
export function streetSide(roads) {
  const bins=new Map(), key=(i,j)=>i*4096+j;
  for(const road of roads){
    for(let k=5;k<road.length;k+=2){
      const x=road[k-2]/10,z=road[k-1]/10,dx=road[k]/10-x,dz=road[k+1]/10-z;
      const piece=[x,z,dx,dz,Math.max(.01,dx*dx+dz*dz),road[0]/20];
      for(let i=Math.floor(Math.min(x,x+dx)/64);i<=Math.floor(Math.max(x,x+dx)/64);i++)
        for(let j=Math.floor(Math.min(z,z+dz)/64);j<=Math.floor(Math.max(z,z+dz)/64);j++){
          const id=key(i,j);
          if(!bins.has(id)) bins.set(id,[]);
          bins.get(id).push(piece);
        }
    }
  }
  return (x,z,a,w,d)=>{
    let nearest=64,face=0,clear=0,roadWidth=0;
    const c=Math.cos(a),s=Math.sin(a),i=Math.floor(x/64),j=Math.floor(z/64);
    for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
      const segs=bins.get(key(u,v));
      if(!segs)continue;
      for(const [p,q,dx,dz,len,r] of segs){
        const t=Math.max(0,Math.min(1,((x-p)*dx+(z-q)*dz)/len));
        const X=p+t*dx-x,Z=q+t*dz-z,dist=Math.sqrt(X*X+Z*Z);
        if(dist-r>=nearest)continue;
        const U=c*X+s*Z,V=c*Z-s*X;
        face=Math.abs(U)>Math.abs(V)?(U>0?1:3):(V>0?0:2);
        nearest=dist-r;roadWidth=2*r;
        clear=nearest-(Math.abs(U)*w+Math.abs(V)*d)/Math.max(.1,2*dist);
      }
    }
    return [face,clear,roadWidth];
  };
}

// Share the door location between facade panels and garden approaches.
export function entryBay(seed,width,multi=false,street=true){
  const dense=(seed>>>8)%6===0;
  const spacing=dense?3.7:(multi?5.1:4.75)+((seed>>>15)%5)*.13;
  const bays=Math.max(street?2:1,Math.round(width/spacing)),bw=width/bays;
  const ratio=[.5,.28,.68,.5,.5][(seed>>>4)%5];
  const door=multi?Math.floor(bays*ratio):seed%bays;
  return {bays,bw,door,entry:(door+.5)*bw-width/2};
}

// One atlas of neutral glazing, siding, foundations and storm doors. The
// daylight material tints these together with the rest of the neighbourhood.
function facadeAtlas(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const lights=document.createElement('canvas');
  lights.width=lights.height=1024;
  const glow=lights.getContext('2d');
  glow.fillStyle='black';glow.fillRect(0,0,1024,1024);
  const c=canvas.getContext('2d');
  function rect(x,y,w,h,v){c.fillStyle='rgb('+v+','+v+','+v+')';c.fillRect(x,y,w,h);}
  for(let i=0;i<16;i++){
    c.save();c.translate(i%4*256,Math.floor(i/4)*256);
    const ground=i<8,kind=i%8,wall=[237,227,243,234,230,238,220,232][kind];
    rect(0,0,256,256,wall);
    for(let y=12;y<249;y+=kind%2?14:24)rect(1,y,254,1,wall-14);
    if(ground){rect(0,223,256,33,182);rect(0,223,256,3,145);}
    rect(0,0,256,5,wall-22);
    if(kind===7){c.restore();continue;}
    const door=ground&&kind===6,tall=kind===4||kind===5;
    const w=door?116:[105,88,61,76,103,91,85][kind];
    const h=door?185:tall?102:kind===2?48:82;
    const x=(256-w)/2,y=door?52:kind===2?86:tall?63:72;
    rect(x-6,y-6,w+12,h+14,wall-36);
    rect(x-3,y-3,w+6,h+6,door?82:144);
    rect(x,y,w,h,73);
    const panes=door?1:w>160?3:w>84?2:1;
    for(let j=0;j<panes;j++){
      const left=x+5+j*(w-6)/panes,width=(w-6)/panes-4;
      if(!door){
        glow.fillStyle='#fff';
        glow.fillRect(i%4*256+left,Math.floor(i/4)*256+y+5,width,tall?78:h-10);
      }
      const shade=88+(i*17+j*11)%42;
      rect(left,y+5,width,h-10,shade);
      rect(left,y+5,width,h*.29,shade+15);
      rect(left,y+6,width,5,shade-12);
      if(!door&&(i+j)%3===1){
        rect(left+1,y+9,width*.36,h-16,shade+40);
        rect(left+width*.8,y+9,width*.2,h-16,shade+34);
      }
    }
    if(door){
      rect(x+28,y,w-28,h,64);rect(x+37,y+8,w-47,h-14,92);
      rect(x+44,y+17,16,h-53,148);rect(x+w-22,y+84,5,46,201);
      rect(x+w+10,y+61,11,19,82);
    }else rect(x-5,y+h+3,w+10,4,135);
    // Upper-floor balcony front and top edge are painted into the wall atlas.
    if(tall&&!ground){
      const margin=kind===4?26:0;
      rect(margin,150,256-2*margin,70,kind===4?172:194);
      rect(margin,148,256-2*margin,5,117);
      rect(margin,213,256-2*margin,8,150);
      rect(margin,221,256-2*margin,4,201);
    }
    c.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const emissiveMap=new T.CanvasTexture(lights);
  emissiveMap.channel=1;
  return new T.MeshLambertMaterial({map,vertexColors:true,emissiveMap,emissive:0xffcf84,emissiveIntensity:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
}

// Merge wall panels per block. Only nearby entrances have separate geometry.
function residentialDetails(root,clusters,box,roads){
  const facing=streetSide(roads),cells=new Map(),material=facadeAtlas();
  const trim=new T.MeshLambertMaterial(),dummy=new T.Object3D(),tint=new T.Color();
  for(const items of clusters.values())for(const item of items){
    const [x,y,z,w,d,a,h,seed,shed]=item;
    if(shed||Math.min(w,d)<4.4||w*d<38||Math.max(w,d)>59)continue;
    const i=Math.floor(x/192),j=Math.floor(z/192),id=i*4096+j;
    if(!cells.has(id))cells.set(id,{x:i*192+96,z:j*192+96,homes:[]});
    const front=facing(x,z,a,w,d);
    if(isPlainShop(x,z))front[0]=((Math.round(a/(Math.PI/2))%4)+4)%4;
    cells.get(id).homes.push([item,...front]);
  }
  function create(cell){
    const pos=[],uv=[],lit=[],indices=[],detail=[],colours=[];
    const paint = new T.Color();
    function quad(x,y,z,c,s,u,v,bw,bh,tile){
      const n=pos.length/3,dx=c*bw/2,dz=-s*bw/2;
      const px=x+u*c+v*s,pz=z-u*s+v*c;
      pos.push(px-dx,y,pz-dz,px+dx,y,pz+dz,px+dx,y+bh,pz+dz,px-dx,y+bh,pz-dz);
      const l=(tile%4+.012)/4,r=l+.244,t=1-(Math.floor(tile/4)+.012)/4,b=t-.244;
      // Stable per-window choice, independent of visibility and night toggles.
      const hash=Math.sin(px*12.9898+pz*78.233+y*38.19)*43758.5453;
      if(hash-Math.floor(hash)<.1)lit.push(l,b,r,b,r,t,l,t);
      else lit.push(0,0,0,0,0,0,0,0);
      for(let k=0;k<4;k++)colours.push(paint.r,paint.g,paint.b);
      uv.push(l,b,r,b,r,t,l,t);indices.push(n,n+1,n+2,n,n+2,n+3);
    }
    for(const [[x,y,z,w,d,a,h,seed],front,clear,roadWidth] of cell.homes){
      // Compensate for the pale grey base of the existing facade texture.
      paint.copy(isPlainShop(x,z)?cream:isShrine(x,z)?shrineWall:wallColour(seed,false)).multiplyScalar(1.22);
      const floors=Math.round((h-.45)/3.05);
      const multi=floors>2||(floors===2&&w*d>176&&Math.max(w,d)>15);
      // Stable for each building and independent of the town height RNG.
      const dense=(seed>>>8)%6===0;
      const style=(seed>>>20)%5;
      // One in five buildings on wider streets, independent of the window style.
      const balcony=multi&&roadWidth>6&&clear>1.6&&(seed>>>10)%5===0;
      for(let side=0;side<4;side++){
        const angle=-a+side*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
        const width=side%2?d:w,depth=(side%2?w:d)/2;
        const street=side===front;
        const {bays,bw,door,entry}=entryBay(seed,width,multi,street);
        const part=(u,Y,v,W,H,D,color)=>detail.push([x+c*u+s*v,y+Y,z-s*u+c*v,angle,W,H,D,color]);
        for(let k=0;k<floors;k++)for(let b=0;b<bays;b++){
          // Tile 7 is a solid wall. Keep apartment entrances clear across
          // the entire ground floor and leave a vertical break above the door.
          let kind=7;
          if(street){
            if(!k&&b===door)kind=6;
            else if(multi){
              if(k>0&&b!==door)kind=balcony?4+(style===2?b%2:seed%2):[0,1,3][(seed+b)%3];
            }else if(b!==door||(k>0&&(dense||seed%4===0))){
              const column=style===1&&k>0?bays-b-1:b;
              kind=(seed+side*3+column+(style===3?0:k))%4;
            }
          }else if(side%2===front%2){
            if(dense||bays===1||(b+seed)%3!==1)kind=multi?1:(seed+side*3+b+k)%4;
          }else if(dense?(b+seed)%2===0:b===Math.floor(bays/2)&&(seed+side)%4<2){
            kind=2;
          }
          const offset=!multi&&kind<6?((seed>>>12)%3-1)*.095:0;
          const u=(b+.5+offset)*bw-width/2;
          quad(x,y+k*3.05,z,c,s,u,depth+.022,bw,3.05,kind+(k?8:0));
        }
        if(!street)continue;
        if(clear>.7)part(entry,2.64,depth+.17,Math.min(3,bw*.88),.16,.44,0xa8a8a8);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    g.setAttribute('uv1',new T.Float32BufferAttribute(lit,2));
    g.setIndex(indices);g.computeVertexNormals();
    cell.walls=new T.Mesh(g,material);root.add(cell.walls);
    if(detail.length){
      const extras=cell.extras=new T.InstancedMesh(box,trim,detail.length);
      detail.forEach(([x,y,z,a,w,h,d,color],i)=>{
        dummy.position.set(x,y,z);dummy.rotation.y=a;dummy.scale.set(w,h,d);dummy.updateMatrix();
        extras.setMatrixAt(i,dummy.matrix);extras.setColorAt(i,tint.set(color));
      });
      root.add(extras);
    }
  }
  let previous=null;
  return (camera,night)=>{
    material.emissiveIntensity=night ? .85 : 0;
    if(previous&&previous.distanceToSquared(camera.position)<16)return;
    if(!previous)previous=new T.Vector3();
    previous.copy(camera.position);
    const {x,y,z}=camera.position;
    for(const cell of cells.values()){
      const dist=(x-cell.x)**2+(z-cell.z)**2+y*y;
      if(dist<325**2&&!cell.walls)create(cell);
      if(cell.walls)cell.walls.visible=dist<325**2;
      if(cell.extras)cell.extras.visible=dist<225**2;
    }
  };
}

export function neighbourhoods(root, clusters, box, roads) {
  const silhouettes=[];
  const shell=box.clone();
  // The foundation extends two metres underground. Omit the buried -Y face.
  shell.setIndex(Array.from(box.index.array).filter((_,i)=>i<18||i>=24));
  const pitched = gable();
  const house = new T.MeshLambertMaterial();
  const metal = new T.MeshLambertMaterial({side: T.DoubleSide});
  const dummy = new T.Object3D();
  for (const group of clusters.values()) {
    const batches = [[],[],[]];
    for (const item of group) {
      const [x,,z,w,d,,h] = item;
      const seed = (Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0;
      const warehouse = w*d > 420 && h < 10 && (z < -500 || x > -1500 || seed%3 === 0);
      const special = (x > -4200 && x < -4080 || x === -1837.7) && blueGables.some(([X,Z])=>x===X/10 && z===Z/10);
      item.push(seed,warehouse,special);
      const ridge = special || !isPlainShop(x,z) && h < 8 && Math.min(w,d) < 17 && seed%5 < 2;
      batches[0].push(item);
      batches[ridge ? 2 : 1].push(item);
    }
    batches.forEach((items,j) => {
      if (!items.length) return;
      const top = j!==0, ridge = j===2;
      const batch = new T.InstancedMesh(ridge ? pitched : top ? box : shell, top ? metal : house,items.length);
      items.forEach(([x,y,z,w,d,a,h,seed,shed,special],i) => {
        const swap = ridge && d>w;
        dummy.rotation.y = -a + (swap ? Math.PI/2 : 0);
        dummy.position.set(x,top ? y+h+(special ? 0 : ridge ? -.03 : .14) : y+(h-2)/2,z);
        if (ridge) dummy.scale.set(Math.max(w,d)+.54,special ? h/2 : Math.min(2.25,Math.min(w,d)*.21),Math.min(w,d)+.54);
        else dummy.scale.set(top ? w+.45 : w,top ? .34 : h+2,top ? d+.45 : d);
        dummy.updateMatrix();
        batch.setMatrixAt(i,dummy.matrix);
        batch.setColorAt(i,isShrine(x,z) ? (top ? shrineRoof : shrineWall) : isPlainShop(x,z) ? (top ? shopRoof : cream) : top ? roofColour(seed,w*d,special,ridge) : wallColour(seed,shed));
      });
      batch.computeBoundingBox();
      silhouettes.push([batch,top]);
      root.add(batch);
    });
  }
  const details=residentialDetails(root,clusters,box,roads);
  return (camera,aerial,view,night)=>{
    details(camera,night);
    for(const [batch,roof] of silhouettes){
      const d=batch.boundingBox.distanceToPoint(camera.position);
      batch.visible=(aerial||d<(roof?370:960))&&(!view||view.intersectsBox(batch.boundingBox));
    }
  };
}

// Thin roadside details are batched separately from the building silhouettes.
export function roadside(root, marked, clear, height, blocked, recordPole, streets) {
  const lamps=[];
  const concrete = 0x898984, steel = 0x737c81, dark = 0x43494c;
  const white = 0xf2f1e4;
  const bins = new Map(), occupied = new Map();
  const id = (x,z) => Math.floor(x/24)*4096+Math.floor(z/24);
  const parts = [new T.CylinderGeometry(.5,.5,1,5,1,true),new T.BoxGeometry()];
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
  function open(x,z,gap=10) {
    if (!clear(x,z) || blocked(x,z,.65)) return false;
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const list=occupied.get(id(x,z)+4096*i+j);
      if (list?.some(([u,v])=>(x-u)**2+(z-v)**2<gap*gap)) return false;
    }
    return true;
  }
  const poles=[],nearby=new Map(),cables=new Map(),curb=streets.curb;
  // Utility poles taken out of the station forecourt, with their wires.
  // They still take part in the layout so every other pole keeps its place.
  const removed=[
    [-4149.57,-1986.3],[-4168.37,-1964.59],[-4181.24,-1935.4],[-4146.78,-1944.85],[-4164.52,-1920.23],
    [-4190.02,-1911.19],[-4196.05,-1924.07],[-4199.76,-1952.83],[-4201.53,-1984.83],
  ];
  // 丘の上の集落(指定された形)。電柱が多すぎたので、道沿いのぶんはなくす
  const bare=[[1621.5,514.5],[1753.75,562.75],[1834.75,656.75],[1753.25,767.75],[1607.5,713.5],[1571.25,608.5],[1595.5,543]];
  const inBare=(x,z)=>{
    if(x<1571||x>1835||z<514||z>768)return false;
    let hit=false;
    bare.forEach(([a,b],i)=>{const [c,d]=bare[(i+1)%bare.length];if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit});
    return hit;
  };
  const gone=p=>!p.keep&&inBare(p.x,p.z)||p.x>-4203&&p.x<-4145&&p.z>-1988&&p.z<-1910&&removed.some(([x,z])=>(p.x-x)**2+(p.z-z)**2<.25);
  // 警察署の出入口をふさいでいた電柱と街灯は、道に沿って塀の前へずらす。[元の位置, ずらす量 X・Z m]
  // 並べる計算には元の位置を使うので、ほかの電柱と街灯は動かない。
  const shifted=[[-3690.8,-28.7,5.93,4.66],[-3695.7,-29.4,-5.04,-3.26]];
  function settle(x,z){
    // 丸めた角の車道に入る柱は、歩道の上へ下げる
    if(x>-3685||x<-3700||z>-24||z<-35)return streets.round.back(x,z);
    const near=shifted.reduce((a,b)=>Math.hypot(x-a[0],z-a[1])<Math.hypot(x-b[0],z-b[1])?a:b);
    if(Math.hypot(x-near[0],z-near[1])>2.5)return [x,z];
    return [x+near[2],z+near[3]];
  }
  function reserve(u,v,candidate=false,[x,z]=[u,v]){
    const key=id(u,v);
    if(!occupied.has(key))occupied.set(key,[]);
    occupied.get(key).push([u,v]);
    if(candidate)return;
    recordPole(x,z);
    const k=Math.floor(x/256)*4096+Math.floor(z/256);
    if(!bins.has(k))bins.set(k,[[],[]]);
    bin=bins.get(k);
  }
  const edges=[];
  function fits(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz);
    if(dist>59||dist<6)return false;
    for(let i=1;i<dist/3;i++){
      const t=i*3/dist,x=a.x+dx*t,z=a.z+dz*t;
      if(blocked(x,z,.35)||height(x,z)>a.y+(b.y-a.y)*t+1.1)return false;
    }
    return true;
  }
  function link(a,b,cross=false){
    if(a.links.has(b)||!fits(a,b))return false;
    a.links.add(b);b.links.add(a);edges.push({a,b,cross});
    return true;
  }
  function string({a,b,cross}){
    const dist=Math.hypot(b.x-a.x,b.z-a.z);
    const k=Math.floor((a.x+b.x)/320)*4096+Math.floor((a.z+b.z)/320);
    if(!cables.has(k))cables.set(k,[]);
    const data=cables.get(k);
    const flip=a.nx*b.nx+a.nz*b.nz<0?-1:1;
    // Conductor, secondary and communication bundles have distinct sags.
    const strands=cross?[[0,8.62,.42],[0,7.35,.74]]:
      [[-.87,10.35,.48],[0,10.35,.51],[.87,10.35,.48],[-.48,8.62,.59],[.48,8.62,.59],
       [-.17,7.35,.78],[.17,7.12,.76]];
    for(const [offset,h,sag] of strands){
      const x=a.x+offset*a.nx,z=a.z+offset*a.nz;
      const u=b.x+offset*b.nx*flip,v=b.z+offset*b.nz*flip;
      let px=x,py=a.y+h,pz=z;
      for(let j=1;j<=6;j++){
        const t=j/6,qx=x+(u-x)*t,qz=z+(v-z)*t;
        const qy=a.y+h+(b.y-a.y)*t-4*t*(1-t)*sag*dist/36;
        data.push(px,py,pz,qx,qy,qz);
        px=qx;py=qy;pz=qz;
      }
    }
  }
  // Follow each polyline continuously, including unmarked residential lanes.
  // The second run on wide arterials is staggered by half a span.
  let order=0;
  for(const row of [0,1]){
    let prev,side,last,next;
    for(const r of streets.all){
      if(r.w>12||r.w<1.95||row&&r.w<5){prev=null;continue}
      const step=r.kind?32:29;
      if(prev!==r.a){
        next=row?24:poleStart(r.x,r.z);
        if(next===21)order++;   // 角で 1 本減った分
        last=null;
        side=(Math.abs(r.dx)>Math.abs(r.dz)?Math.sign(r.dx):Math.sign(r.dz))*(row?-1:1);
      }
      prev=r.b;
      const nx=r.dz*side,nz=-r.dx*side;
      for(;next<r.len;next+=step){
        const cx=r.x+r.dx*next,cz=r.z+r.dz*next;
        if(!curb.urban(cx,cz)){last=null;continue}
        for(const shift of [0,3,-3,6,-6]){
          if(next+shift<0||next+shift>r.len)continue;
          const offset=r.w+Math.max(1.03,r.walk-.38);
          const x=cx+nx*offset+r.dx*shift,z=cz+nz*offset+r.dz*shift;
          if(!open(x,z)||curb.drive(x,z))continue;
          const y=height(x,z);
          if(y<.55||Math.abs(y-height(cx,cz))>1.2)continue;
          const [px,pz]=settle(x,z);
          const p={x:px,z:pz,y:px===x?y:height(px,pz),nx,nz,links:new Set(),order,row,w:r.w};
          // 角の駐車場へ移した 1 本は数えない。変圧器と枝線の割り当てが町全体でずれるため。
          if(!onCornerLot(x,z)||z> -1816||z< -1822)order++;
          poles.push(p);
          const k=id(x,z);
          if(!nearby.has(k))nearby.set(k,[]);
          nearby.get(k).push(p);
          if(last)link(last,p);
          last=p;
          reserve(x,z,true);
          break;
        }
      }
      next-=r.len;
    }
  }
  // Join gaps at map-data seams and occasional branches across the road.
  for(const p of poles){
    const i=p.order;
    const branch=p.links.size>=2;
    if(branch&&i%5!==0)continue;
    let target,best=branch?32:48;
    const k=id(p.x,p.z);
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      const list=nearby.get(k+a*4096+b);
      if(!list)continue;
      for(const q of list){
        if(p===q||q.links.size>=3||p.links.has(q))continue;
        const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);
        if(d>=best||branch&&Math.abs(dx*p.nx+dz*p.nz)<d*.68)continue;
        let duplicate=false;
        for(const n of p.links)if((n.x-p.x)*dx+(n.z-p.z)*dz>d*Math.hypot(n.x-p.x,n.z-p.z)*.62)duplicate=true;
        if(!duplicate){best=d;target=q}
      }
    }
    if(target)link(p,target,branch||Math.abs((target.x-p.x)*p.nx+(target.z-p.z)*p.nz)>best*.65);
  }
  // 指定された線の角ごとに電柱を立て、span m を超える間には途中にも足す。線の始まりは、いちばん近い今の電柱につなぐ。
  function run(line,span){
    const [sx,sz]=line[0];
    const near=poles.filter(p=>p.links.size&&!gone(p)).reduce((a,b)=>
      Math.hypot(a.x-sx,a.z-sz)<Math.hypot(b.x-sx,b.z-sz)?a:b);
    const spots=[];
    if(Math.hypot(near.x-sx,near.z-sz)>7)spots.push(line[0]);   // すぐそばに電柱があれば、それを始まりにする
    for(let i=1;i<line.length;i++){
      const [a,b]=line[i-1],[u,v]=line[i],n=Math.ceil(Math.hypot(u-a,v-b)/span);
      for(let k=1;k<=n;k++)spots.push([a+(u-a)*k/n,b+(v-b)*k/n]);
    }
    let last=near;
    spots.forEach(([x,z],i)=>{
      const [u,v]=spots[i+1]??[x,z],dx=u-last.x,dz=v-last.z,run=Math.hypot(dx,dz);
      const p={x,z,y:height(x,z),nx:-dz/run,nz:dx/run,links:new Set(),order:i===spots.length-1?4:1,keep:true};
      poles.push(p);link(last,p,true);last=p;
    });
  }
  run(vending.line,42);   // 声問の浜の自動販売機へ。電柱から機械への引き込み線は wakkanai-vending.js
  run([[1887,747.75],[1775,647.25],[1734.25,624.5],[1677,630.5]],58);   // 丘の上の集落へは 1 本の線だけ
  // 集まりすぎた電柱を抜いてから、電線を張る
  thinPoles(poles,edges,streets.houses??[],gone,fits,p=>onCornerLot(p.x,p.z)||shifted.some(([x,z,u,v])=>Math.hypot(p.x-x-u,p.z-z-v)<3)).forEach(string);
  for(const p of poles){
    const i=p.order;
    if(!p.links.size||p.cut)continue;
    const {x,z,y,nx,nz}=p;
    if(!p.keep&&inBare(x,z))continue;
    recordPole(x,z);
    if(gone(p))continue;
    const cell=Math.floor(x/256)*4096+Math.floor(z/256);
    if(!bins.has(cell))bins.set(cell,[[],[]]);
    bin=bins.get(cell);
    const at=(h,d=0)=>new T.Vector3(x+nx*d,y+h,z+nz*d);
    beam(at(-.25),at(10.65),.265,concrete);
    for(const [h,w] of [[10.16,1.05],[8.53,.62],[7.23,.28]])beam(at(h,-w),at(h,w),.115,dark);
    for(const d of [-.87,0,.87])beam(at(10.16,d),at(10.4,d),.14,0xc2c6c4);
    if(i%4===0){
      beam(at(8.87,.48),at(9.7,.48),.54,0x929999);
      beam(at(8.84),at(8.84,.72),.14,dark);
    }
  }
  // Lines are one device pixel wide. Fade distant spans before the
  // parallel conductors converge into an opaque band on the horizon.
  const wireMat=new T.LineBasicMaterial({color:0x30353b,transparent:true,opacity:.50,depthWrite:false});
  wireMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <output_fragment>', `
      float wireDepth=1.0/gl_FragCoord.w;
      diffuseColor.a*= (1.0-smoothstep(35.0,155.0,wireDepth))/(1.0+.018*wireDepth);
      #include <output_fragment>
    `);
  };
  const overhead=streets.overhead=new T.Group();
  root.add(overhead);
  const wires=[];
  for(const data of cables.values()){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
    geo.computeBoundingBox();
    const lines=new T.LineSegments(geo,wireMat);
    overhead.add(lines);wires.push(lines);
  }
  let next=0, seq=0, previous;
  for (const r of marked) {
    if (r.w>12 || r.w<3) continue;
    if (previous !== r.a) {next=13; seq=0;}
    previous=r.b;
    const length=Math.hypot(r.u-r.x,r.v-r.z);
    const city = (r.x< -950 && r.x> -4650 && r.z<1460 && r.z> -2490) ||
      (r.x< -4650 && r.z< -2450) || (r.x>=-950 && r.x<1950 && r.z<950);
    const spacing=city ? 43 : 54;
    for (;next<length;next+=spacing,seq++) {
      const x=r.x+r.dx*next, z=r.z+r.dz*next;
      const dir = Math.abs(r.dx)>Math.abs(r.dz) ? Math.sign(r.dx) : Math.sign(r.dz);
      const side = city ? dir : seq%2 ? -1 : 1;
      let nx,nz,u,v,y,ok=false;
      search: for(const sign of [side,-side])for(const move of [0,4,-4,8,-8,12,-12]){
        nx=r.dz*sign;nz=-r.dx*sign;
        if(next+move<0||next+move>length)continue;
        u=x+nx*(r.w+1.04)+r.dx*move;v=z+nz*(r.w+1.04)+r.dz*move;
        y=height(u,v);
        if(y>.6&&Math.abs(y-height(x,z))<1&&open(u,v,3.6)&&!curb.drive(u,v)){ok=true;break search}
      }
      if(!ok)continue;
      const spot=settle(u,v);
      reserve(u,v,false,spot);
      if(spot[0]!==u){[u,v]=spot;y=height(u,v)}
      const point=(h,inset=0)=>new T.Vector3(u-nx*inset,y+h,v-nz*inset);
      const block=(h,inset,w,dy,d,color,type=1)=>{
        dummy.position.copy(point(h,inset));
        dummy.rotation.set(0,Math.atan2(-nz,nx),0);
        dummy.scale.set(w,dy,d);
        put(type,color);
      };
      if (city||curb.urban(x,z)) {
        // Dedicated lighting standard with swept neck on the carriageway side.
        beam(point(-.25),point(7.2),.155,steel);
        beam(point(7.16),point(7.85,.27),.13,steel);
        beam(point(7.81,.24),point(8.37,1.08),.12,steel);
        beam(point(8.34,1.04),point(8.66,2.42),.105,steel);
        block(8.65,2.65,.96,.19,.44,steel);
        block(8.54,2.65,.84,.065,.34,white);
        lamps.push(point(8.5,2.65));
      } else if(r.kind===2&&r.w>=3.4){
        // Rural standard: a plain post with one raking arm. Roads without
        // lighting keep the reserved spot but no post.
        beam(point(-.25),point(5.95),.145,steel);
        beam(point(5.9),point(8.1,2.25),.105,steel);
        block(8.1,2.4,1,.2,.42,steel);
        lamps.push(point(7.98,2.4));
      }
    }
    next-=length;
  }
  // Station forecourt: white standards with a short arm and one flat lantern,
  // each arm reaching over the nearest carriageway.
  const pearl=0xe9ecec;
  for(const [u,v,dx,dz] of [[-4185.75,-1923.25,.8,.6],[-4172.4,-1931.25,0,1],[-4155.7,-1933.1,.75,.66]]){
    const k=Math.floor(u/256)*4096+Math.floor(v/256);
    if(!bins.has(k))bins.set(k,[[],[]]);
    bin=bins.get(k);
    const y=height(u,v)+curb.lift(u,v);
    const point=(h,out=0)=>new T.Vector3(u+dx*out,y+h,v+dz*out);
    const block=(h,out,w,dy,d,color)=>{
      dummy.position.copy(point(h,out));
      dummy.rotation.set(0,Math.atan2(-dz,dx),0);
      dummy.scale.set(w,dy,d);
      put(1,color);
    };
    block(.08,0,.42,.16,.42,pearl);
    beam(point(-.25),point(4.4),.2,pearl);
    beam(point(4.35),point(8.75),.155,pearl);
    beam(point(8.7),point(8.95,.22),.125,pearl);
    beam(point(8.93,.17),point(9.12,1.35),.105,pearl);
    block(9.13,1.7,.86,.15,.34,pearl);
    block(9.045,1.72,.68,.05,.26,white);
    lamps.push(point(9,1.72));
  }
  const clusters=[],square=new T.BoxGeometry();
  const tint=new T.Color();
  for (const bucket of bins.values()) {
    const group=new T.Group();
    if(!bucket[0].length)continue;
    let poles=0;
    bucket.forEach((items,j)=>{
      if (!items.length) return;
      if(j===0){
        // Vertical posts survive longer than wires and hardware.
        const post=([m])=>Math.abs(m.elements[5])>4;
        items.sort((a,b)=>Number(post(b))-Number(post(a)));
        poles=items.filter(post).length;
      }
      const batch=new T.InstancedMesh(parts[j],mat,items.length);
      items.forEach(([matrix,color],i)=>{
        batch.setMatrixAt(i,matrix);
        batch.setColorAt(i,tint.set(color));
      });
      group.add(batch);
    });
    const beams=group.children[0];
    beams.computeBoundingBox();
    beams.computeBoundingSphere();
    clusters.push([group,beams,beams.count,poles]);
    root.add(group);
  }
  const bulbs=new T.InstancedMesh(new T.BoxGeometry(1,.16,.48),new T.MeshBasicMaterial({color:0xffedbe}),lamps.length);
  const matrix=new T.Matrix4();
  lamps.forEach((p,i)=>bulbs.setMatrixAt(i,matrix.makeTranslation(p.x,p.y,p.z)));
  root.add(bulbs);
  streets.bakeLights(lamps);
  return (camera,night)=>{
    for(const line of wires)line.visible=line.geometry.boundingBox.distanceToPoint(camera.position)<170;
    bulbs.visible=night;
    streets.lighting(night);
    for(const [group,beams,full,poles] of clusters){
      const d=beams.boundingBox.distanceToPoint(camera.position);
      group.visible=d<660;
      beams.geometry=d<120?parts[0]:square;
      beams.count=d<230?full:poles;
      for(let i=1;i<group.children.length;i++)group.children[i].visible=d<200;
    }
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
