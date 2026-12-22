import * as T from '../lib/three.module.js';
import {entryBay,streetSide,asphaltGrain,footprintShade} from './wakkanai-streets.js?v=15';
import {roadsideLandmarks} from './wakkanai-shops.js?v=16';

// Linear albedo. Keep pavement close to the 0x515559 carriageway.
const colours=[0x585c60,0xadaba3,0x977962,0xc1aa82,0x778b50,0x89857c].map(hex=>new T.Color(hex));
const [asphalt,concrete,soil,sand,grass,gravel]=colours;
const gardens=[soil,sand,grass,soil,sand,concrete,concrete];
const retail=[asphalt,asphalt,gravel,gravel,sand,sand,asphalt,asphalt];
function buildingSeed(x,z){
  return (Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0;
}
function hash(x,z){
  let n=buildingSeed(x,z);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return (n^(n>>>16))>>>0;
}
// Market and civic clusters also used in wakkanai-people. Named stores win
// over nearby generic parking. Positions and radii are in map metres.
const anchors=[
  [-2959,264,96],[-4282,-1243,42],[-4182,-921,49],[-4239,-1865,38],
  [-2516,630,56],[-3318,133,36],[-2134,1627,55],[-1027,1120,60],[-2312,1565,60],
  [-4420,-1570,48],[-4420,-1695,63],[-4415,-1934,40],[-4420,-1470,65],
  [-4148,-1886,79],[-4015,-2117,66],[-2625,1431,55],[-3219,1056,55]
].map(([x,z,r])=>({x,z,r,hard:true}));
for(const site of roadsideLandmarks){
  if(!site.d)continue;
  anchors.push({...site,r:Math.max(site.edge+6,site.w*.78,site.d*.7),
    hard:site.name==='稚内警察署'});
}
for(const [x,z] of [[-2134,512],[-2729.7,421.2],[-2611.5,441.3],[-2357,490],[-2308,489],[-2395,421],[-2592,399]])
  anchors.push({x,z,r:36});
function siteAt(x,z){
  let best=null,min=Infinity;
  for(const site of anchors){
    const d=(site.x-x)**2+(site.z-z)**2;
    if(d<min&&d<site.r**2){best=site;min=d}
  }
  return best;
}
function finish(site,seed){
  if(site)seed=hash(site.x,site.z);
  if(site?.hard)return [seed%3?asphalt:concrete,null];
  const k=seed%retail.length;
  return [retail[k],k===3?grass:k===5?gravel:null];
}

// Bake parcels into the terrain mask once. Densely built tiles get 2 m
// samples, sparse outskirts retain the original 4 m sampling.
export function parcelPainter(houses,roads){
  const facing=streetSide(roads),grain=asphaltGrain(),tiles=new Map();
  for(const house of houses){
    const [X,Z,L,D,A,levels]=house;
    const x=X/10,z=Z/10,w=L/10,d=D/10,a=A/100,seed=hash(x,z);
    const home=w*d<200&&Math.max(w,d)<22&&levels<=2;
    const site=home?null:siteAt(x,z);
    const [side,clear]=facing(x,z,a,w,d);
    const theta=a-side*Math.PI/2, c=Math.cos(theta),s=Math.sin(theta);
    const u=(side%2?d:w)/2,v=(side%2?w:d)/2;
    const style=seed%7;
    const [base,mix]=home?[gardens[style],[3,4,6].includes(style)?grass:null]
      :site?finish(site,seed):[levels>=3||w*d<420?(seed%2?concrete:asphalt):(seed%2?gravel:asphalt),null];
    const front=Math.max(2,Math.min(home?8:14,clear+.6));
    const radius=Math.hypot(u+5,v+front+3);
    const plot={house,x,z,u,v,c,s,front,base,mix,home,seed,radius};
    for(let i=Math.floor((x-radius)/1600)+6;i<=Math.floor((x+radius)/1600)+6;i++)
      for(let j=Math.floor((z-radius)/1600)+4;j<=Math.floor((z+radius)/1600)+4;j++){
        const id=i+j*12;
        if(!tiles.has(id))tiles.set(id,[]);
        tiles.get(id).push(plot);
      }
  }
  function paint(runs,col,row){
    const plots=tiles.get(col/100+12*row/100)||[];
    const step=plots.length>60?2:4,N=1600/step;
    const pixels=new Uint8Array(N*N*4),shade=new Uint8Array(400*400*4);
    const nearest=new Float32Array(N*N).fill(Infinity);
    const x0=(col-600)*16,z0=(row-400)*16;
    footprintShade(plots.map(p=>p.house),shade,col,row);
    let left=N,top=N,right=-1,bottom=-1;
    function set(i,j,base,second,t,gain){
      left=Math.min(left,i);top=Math.min(top,j);
      right=Math.max(right,i);bottom=Math.max(bottom,j);
      const k=(i+j*N)*4;
      gain*=255*(1-.46*shade[4*(Math.floor(i*step/4)+400*Math.floor(j*step/4))+1]/255);
      pixels[k]=gain*(base.r+(second.r-base.r)*t);
      pixels[k+1]=gain*(base.g+(second.g-base.g)*t);
      pixels[k+2]=gain*(base.b+(second.b-base.b)*t);
      pixels[k+3]=255;
    }
    for(let n=0;n<runs.length;n+=2)for(let k=runs[n];k<runs[n+1];k++){
      const i=k%400*4/step,j=Math.floor(k/400)*4/step;
      for(let a=i;a<i+4/step;a++)for(let b=j;b<j+4/step;b++)set(a,b,asphalt,asphalt,0,1.16);
    }
    for(const {x,z,u,v,c,s,front,base,mix,home,seed,radius} of plots){
      const pad=home?2.6+(seed%4)*.45:4.5;
      const lane=mix?entryBay(buildingSeed(x,z),2*u,home&&u*v>44&&Math.max(u,v)>7.5).entry:0;
      for(let j=Math.max(0,Math.floor((z-z0-radius)/step));j<N&&j*step<z-z0+radius;j++)
        for(let i=Math.max(0,Math.floor((x-x0-radius)/step));i<N&&i*step<x-x0+radius;i++){
          const dx=x0+(i+.5)*step-x,dz=z0+(j+.5)*step-z;
          const a=dx*c+dz*s,b=dz*c-dx*s,side=Math.abs(a)-u;
          if(side>pad||b>v+front||b< -v-pad)continue;
          const dist=Math.max(side,Math.abs(b)-v);
          if(dist>=nearest[i+j*N])continue;
          nearest[i+j*N]=dist;
          const noise=(hash(x+dx,z+dz)%101)/100;
          // Keep a continuous approach from the street to the entrance.
          const edge=Math.max(side+1,-b-v+1,Math.abs(a-lane)-2.4);
          const amount=mix?T.MathUtils.smoothstep(edge+noise*1.8,-.4,3.6):0;
          set(i,j,base,mix||base,amount,.9+(seed%13)*.012+noise*.07);
        }
    }
    // Upload only occupied texels, with an empty border for clamp-to-edge.
    if(right<0)return new T.MeshLambertMaterial({vertexColors:true});
    left=Math.max(0,left-1);top=Math.max(0,top-1);
    const width=Math.min(N,right+2)-left,height=Math.min(N,bottom+2)-top;
    const cropped=new Uint8Array(width*height*4);
    for(let j=0;j<height;j++){
      const from=((j+top)*N+left)*4;
      cropped.set(pixels.subarray(from,from+width*4),j*width*4);
    }
    const mask=new T.DataTexture(cropped,width,height);
    mask.minFilter=mask.magFilter=T.LinearFilter;mask.needsUpdate=true;
    const mat=new T.MeshLambertMaterial({vertexColors:true});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.yardMask={value:mask};
      shader.uniforms.yardGrain={value:grain};
      shader.uniforms.yardOrigin={value:new T.Vector4(x0+left*step,z0+top*step,width*step,height*step)};
      shader.vertexShader='varying vec2 yardPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n yardPos=position.xz;');
      shader.fragmentShader='varying vec2 yardPos; uniform vec4 yardOrigin; uniform sampler2D yardMask,yardGrain;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 texel=(yardPos-yardOrigin.xy)/yardOrigin.zw;
          vec4 surface=texture2D(yardMask,texel);
          float grain=texture2D(yardGrain,yardPos/11.).r;
          diffuseColor.rgb=diffuseColor.rgb*(1.-surface.a)+surface.rgb*(1.+1.3*(grain-.875));
        `);
    };
    mat.addEventListener('dispose',()=>mask.dispose());
    return mat;
  }
  paint.tiles=tiles;
  return paint;
}

// Classify each complete outline before subdivision so every clipped triangle
// shares the same finish. The existing parking batches keep their draw order.
export function lotFinish(poly,publicLot){
  let x=0,z=0;
  for(const p of poly){x+=p[0];z+=p[1]}
  x/=poly.length;z/=poly.length;
  const site=siteAt(x,z),seed=hash(x,z);
  const [base,mix]=site?finish(site,seed):publicLot?finish(null,seed):[seed%3?asphalt:concrete,null];
  const a=site?.yaw??-Math.atan2(poly[1][1]-poly[0][1],poly[1][0]-poly[0][0]);
  const c=Math.cos(a),s=Math.sin(a);
  let w=1,d=1;
  for(const [u,v] of poly){
    w=Math.max(w,Math.abs((u-x)*c-(v-z)*s));
    d=Math.max(d,Math.abs((u-x)*s+(v-z)*c));
  }
  return {base,mix,x,z,c,s,w,d};
}
export function parkingFinish(geo,mat,cell,finishes){
  const rgb=[],local=[];
  for(let i=0;i<cell.length;i+=9){
    const {base,mix,x,z,c,s,w,d}=finishes[i/9];
    for(let j=i;j<i+9;j+=3){
      const u=cell[j]-x,v=cell[j+2]-z;
      rgb.push(base.r,base.g,base.b);
      local.push((u*c-v*s)/w,(u*s+v*c)/d,mix===grass?1:mix===gravel?2:0,base===gravel?1:0);
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setAttribute('lot',new T.Float32BufferAttribute(local,4));
  mat.color.set(0xffffff);mat.vertexColors=true;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.edgeGrass={value:grass};shader.uniforms.stones={value:gravel};
    shader.vertexShader='attribute vec4 lot; varying vec4 parcel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n parcel=lot;');
    shader.fragmentShader='varying vec4 parcel; uniform vec3 edgeGrass,stones;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float speck=texture2D(map,vMapUv*.34).r-.875;
      float loose=parcel.w;
      if(parcel.z>.5){
        float rim=max(abs(parcel.x),-parcel.y);
        float blend=smoothstep(.55,.98,rim+speck*1.65);
        if(parcel.z>1.5){
          blend=smoothstep(.25,.84,abs(parcel.x)+speck*2.);
          loose=blend;
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,(parcel.z>1.5?stones:edgeGrass)*.875,blend);
      }
      diffuseColor.rgb*=1.+speck*(.5+loose*2.9);
    `);
  };
}

// Surveyed shared boundaries. Breaks in the frontage are driveways.
const boundaries=[
  [[-3467.25,133.25],[-3462.5,121.5],[-3481.75,113.25],[-3504,169],[-3507.5,178],[-3488.5,185.75]],
  [[-3494.25,146.25],[-3475.25,154],[-3469.75,140.5]],
  [[-3475.25,154],[-3483.25,173.5]],
  [[-3485.75,180.5],[-3488.5,185.75]],
  [[-3319.5,220.75],[-3338,213],[-3351.5,245]],
  [[-3344,248.25],[-3331.25,253.5],[-3319.5,220.75]],
  [[-3377,233.5],[-3363.75,202.25],[-3383,194],[-3396.75,225.5],[-3393.75,226.5]],
  [[-3389.5,229],[-3377,233.5]]
];

export function plotWalls(root,tiles,ground,streets,occupied){
  const bins=new Map(),groups=new Map();
  const key=(i,j)=>i+4096*j;
  function blocked(x,z,r=0){
    const pad=r+.12;
    for(let i=Math.floor((x-pad)/16);i<=Math.floor((x+pad)/16);i++)
      for(let j=Math.floor((z-pad)/16);j<=Math.floor((z+pad)/16);j++){
        const lines=bins.get(key(i,j));
        if(!lines)continue;
        for(const line of lines){
          const a=x-line.x,b=z-line.z;
          const t=Math.max(0,Math.min(line.len,a*line.c+b*line.s));
          if((a-t*line.c)**2+(b-t*line.s)**2<pad*pad)return true;
        }
      }
    return false;
  }
  function add([x,z],[X,Z],height){
    const len=Math.hypot(X-x,Z-z),c=(X-x)/len,s=(Z-z)/len;
    const line={x,z,len,c,s};
    for(let i=Math.floor(Math.min(x,X)/16);i<=Math.floor(Math.max(x,X)/16);i++)
      for(let j=Math.floor(Math.min(z,Z)/16);j<=Math.floor(Math.max(z,Z)/16);j++){
        const id=key(i,j);
        if(!bins.has(id))bins.set(id,[]);
        bins.get(id).push(line);
      }
    const id=key(Math.floor(x/256),Math.floor(z/256));
    if(!groups.has(id))groups.set(id,[]);
    const list=groups.get(id),n=Math.ceil(len/4),w=len/n;
    let y=ground(x,z);
    for(let i=0;i<n;i++){
      const a=x+c*w*(i+.5),b=z+s*w*(i+.5),end=ground(x+c*w*(i+1),z+s*w*(i+1));
      const top=(y+end)/2+height;
      // Shear the coping and blockwork together along sloping lots.
      for(const [h,d,mid] of [[height+.32,.16,top-(height+.32)/2],[.085,.22,top+.04]]){
        list.push(new T.Matrix4().set(c*(w+.06),0,-s*d,a,end-y,h,0,mid,s*(w+.06),0,c*d,b,0,0,0,1));
      }
      y=end;
    }
  }
  const free=(x,z)=>streets.clear(x,z,true)&&!occupied(x,z,.24);
  function fence(path,manual,height){
    const spans=[];
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[X,Z]=path[i],len=Math.hypot(X-x,Z-z);
      const n=Math.ceil(len/.65);
      let start=null,last=null;
      for(let j=0;j<=n;j++){
        const a=x+(X-x)*j/n,b=z+(Z-z)*j/n;
        const ok=free(a,b)&&(manual||!blocked(a,b,1.3));
        if(!ok&&!manual)return false;
        if(ok){start??=[a,b];last=[a,b]}
        if(start&&(!ok||j===n)){
          if(Math.hypot(last[0]-start[0],last[1]-start[1])>=1.25)spans.push([start,last]);
          start=null;
        }
      }
    }
    for(const [a,b] of spans)add(a,b,height);
    return spans.length>0;
  }
  for(const path of boundaries)fence(path,true,1.12);
  const plots=[...new Set([...tiles.values()].flat())];
  const shops=[...anchors,...plots.filter(p=>!p.home&&p.u*p.v>=100)];
  for(const {x,z,u,v,c,s,home,front,seed} of plots){
    if(!home||front<4.8||u*v<11||blocked(x,z,12))continue;
    const nearby=shops.some(p=>{
      const dx=p.x-x,dz=p.z-z;
      if(dx*dx+dz*dz>(p.r?78:50)**2)return false;
      const steps=Math.ceil(Math.hypot(dx,dz)/2);
      for(let j=1;j<steps;j++)if(!streets.clear(x+dx*j/steps,z+dz*j/steps))return false;
      return true;
    });
    if(!nearby)continue;
    const door=entryBay(buildingSeed(x,z),2*u,u*v>44&&Math.max(u,v)>7.5).entry;
    const point=(a,b)=>[x+c*a-s*b,z+s*a+c*b];
    const side=u+2.6,back=-v-2.4,face=v+front-1.65;
    fence([point(door-2.2,face),point(-side,face),point(-side,back),
      point(side,back),point(side,face),point(door+2.2,face)],false,.94+.1*(seed%4));
  }
  const box=new T.BoxGeometry(),material=new T.MeshLambertMaterial();
  const colours=[new T.Color(0x999792),new T.Color(0x696b69)],meshes=[];
  for(const list of groups.values()){
    const mesh=new T.InstancedMesh(box,material,list.length);
    list.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,colours[i%2])});
    mesh.computeBoundingSphere();
    root.add(mesh);
    meshes.push(mesh);
  }
  return {blocked,update(eye){
    for(const mesh of meshes){
      const {center,radius}=mesh.boundingSphere;
      mesh.visible=center.distanceToSquared(eye)<(radius+240)**2;
    }
  }};
}
