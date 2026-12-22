import * as T from '../lib/three.module.js';
import {entryBay,streetSide,asphaltGrain,footprintShade} from './wakkanai-streets.js?v=14';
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
