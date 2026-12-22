import * as T from '../lib/three.module.js';
import {entryBay,streetSide,asphaltGrain,footprintShade} from './wakkanai-streets.js?v=16';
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

// Index oriented paved rectangles by 8 m cell. A fragment tests only
// the plots touching its cell, so diagonal edges keep their true bearing.
// Pack the cell offsets, plot references and rectangles in one lookup.
function pavingIndex(plots,x0,z0){
  const cells=new Map(),records=[];
  for(const {x,z,u,v,c,s,front,base,home,seed} of plots){
    if(base!==asphalt&&base!==concrete&&base!==gravel)continue;
    const pad=home?2.6+(seed%4)*.45:4.5;
    const id=records.length/4;
    const gain=.935+(seed%13)*.012;
    // The spare channel stores a verge width in metres, only for asphalt.
    const verge=base===asphalt?(seed%5===0 ? .01 : .35+.08*((seed>>>5)%5)):0;
    records.push(x-x0,z-z0,c,s,u,v,pad,front,base.r*gain,base.g*gain,base.b*gain,verge);
    const a=u+pad,b=v+(front+pad)/2;
    const cx=x-x0-s*(front-pad)/2,cz=z-z0+c*(front-pad)/2;
    const dx=Math.abs(c)*a+Math.abs(s)*b,dz=Math.abs(s)*a+Math.abs(c)*b;
    for(let j=Math.max(0,Math.floor((cz-dz)/8));j<200&&j*8<cz+dz;j++)
      for(let i=Math.max(0,Math.floor((cx-dx)/8));i<200&&i*8<cx+dx;i++){
        const X=8*i+4-cx,Z=8*j+4-cz,r=4*(Math.abs(c)+Math.abs(s));
        if(Math.abs(X*c+Z*s)>a+r||Math.abs(Z*c-X*s)>b+r)continue;
        const cell=i+200*j;
        if(!cells.has(cell))cells.set(cell,[]);
        cells.get(cell).push(id);
      }
  }
  // Crop each index to the built-up part of the tile.
  let left=200,top=200,right=-1,bottom=-1;
  for(const cell of cells.keys()){
    const x=cell%200,z=Math.floor(cell/200);
    left=Math.min(left,x);top=Math.min(top,z);
    right=Math.max(right,x);bottom=Math.max(bottom,z);
  }
  const width=Math.max(0,right-left+1),height=Math.max(0,bottom-top+1);
  const start=width*height,refs=[];
  for(const list of cells.values()){
    list.offset=start+(records.length+refs.length)/4;
    for(const id of list)refs.push(start+id);
    while(refs.length%4)refs.push(0);
  }
  const h=Math.max(1,Math.ceil((start+(records.length+refs.length)/4)/256));
  const data=new Float32Array(256*h*4);
  for(const [cell,list] of cells){
    const k=4*(cell%200-left+(Math.floor(cell/200)-top)*width);
    data[k]=list.offset;data[k+1]=list.length;
  }
  data.set(records,start*4);data.set(refs,start*4+records.length);
  const tex=new T.DataTexture(data,256,h,T.RGBAFormat,T.FloatType);
  tex.needsUpdate=true;
  return {tex,bounds:new T.Vector4(left,top,width,height)};
}

// Only natural cover uses filtered colour. Hard finishes are resolved
// independently, even where the grass mask partially covers concrete.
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
    function set(i,j,base,second,t,gain,opacity){
      if(opacity>0){
        left=Math.min(left,i);top=Math.min(top,j);
        right=Math.max(right,i);bottom=Math.max(bottom,j);
      }
      const k=(i+j*N)*4;
      gain*=255*opacity;
      pixels[k]=gain*(base.r+(second.r-base.r)*t);
      pixels[k+1]=gain*(base.g+(second.g-base.g)*t);
      pixels[k+2]=gain*(base.b+(second.b-base.b)*t);
      pixels[k+3]=255*opacity;
    }
    for(let n=0;n<runs.length;n+=2)for(let k=runs[n];k<runs[n+1];k++){
      shade[k*4]=255;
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
          const hard=base===asphalt||base===concrete||base===gravel;
          const natural=hard?(mix===grass?amount:0):1;
          set(i,j,hard?grass:base,hard?grass:(mix||base),amount,.9+(seed%13)*.012+noise*.07,natural);
        }
    }
    // Upload only occupied texels, with an empty border for clamp-to-edge.
    if(right<0)left=top=right=bottom=0;
    left=Math.max(0,left-1);top=Math.max(0,top-1);
    const width=Math.min(N,right+2)-left,height=Math.min(N,bottom+2)-top;
    const cropped=new Uint8Array(width*height*4);
    for(let j=0;j<height;j++){
      const from=((j+top)*N+left)*4;
      cropped.set(pixels.subarray(from,from+width*4),j*width*4);
    }
    const mask=new T.DataTexture(cropped,width,height);
    mask.minFilter=mask.magFilter=T.LinearFilter;mask.needsUpdate=true;
    const {tex:pavement,bounds}=pavingIndex(plots,x0,z0);
    // Most outer tiles contain only a small patch of inferred pavement.
    let xMin=399,xMax=0,zMin=399,zMax=0;
    for(let k=0;k<160000;k++){
      if(!shade[4*k]&&!shade[4*k+1])continue;
      const x=k%400,z=Math.floor(k/400);
      xMin=Math.min(xMin,x);xMax=Math.max(xMax,x);
      zMin=Math.min(zMin,z);zMax=Math.max(zMax,z);
    }
    if(xMin>xMax)xMin=zMin=0;
    xMin=Math.max(0,xMin-1);zMin=Math.max(0,zMin-1);
    const cw=Math.min(400,xMax+2)-xMin,ch=Math.min(400,zMax+2)-zMin;
    const patch=new Uint8Array(cw*ch*4);
    for(let z=0;z<ch;z++){
      const from=((z+zMin)*400+xMin)*4;
      patch.set(shade.subarray(from,from+cw*4),z*cw*4);
    }
    const coverage=new T.DataTexture(patch,cw,ch);
    coverage.magFilter=coverage.minFilter=T.LinearFilter;coverage.needsUpdate=true;
    const mat=new T.MeshLambertMaterial({vertexColors:true});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.paving={value:pavement};
      shader.uniforms.pavingBounds={value:bounds};
      shader.uniforms.coverage={value:coverage};
      shader.uniforms.coverBounds={value:new T.Vector4(xMin*4,zMin*4,cw*4,ch*4)};
      shader.uniforms.tileInfo={value:new T.Vector3(x0,z0,1/pavement.image.height)};
      shader.uniforms.vergeGrass={value:grass};
      shader.uniforms.townGround={value:new T.Color(0x858880)};
      shader.uniforms.quayGround={value:new T.Color(0x75797b)};
      shader.uniforms.pavedBase={value:asphalt.clone().multiplyScalar(1.16)};
      shader.uniforms.yardMask={value:mask};
      shader.uniforms.yardGrain={value:grain};
      shader.uniforms.yardOrigin={value:new T.Vector4(x0+left*step,z0+top*step,width*step,height*step)};
      shader.vertexShader='attribute vec2 built; varying vec2 vBuilt; varying vec2 yardPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n yardPos=position.xz; vBuilt=built;');
      shader.fragmentShader=`
        varying vec2 vBuilt; varying vec2 yardPos;
        uniform vec4 yardOrigin,pavingBounds,coverBounds;
        uniform vec3 tileInfo,pavedBase,townGround,quayGround,vergeGrass;
        uniform highp sampler2D paving;
        uniform sampler2D yardMask,yardGrain,coverage;
        vec4 recordAt(float i){
          return texture2D(paving,(vec2(mod(i,256.),floor(i/256.))+.5)*vec2(1./256.,tileInfo.z));
        }
        vec3 plotColour(vec2 p,vec3 base,float textureGain,float natural){
          vec2 cell=clamp(floor(p/8.),vec2(0.),vec2(199.))-pavingBounds.xy;
          if(any(lessThan(cell,vec2(0.)))||any(greaterThanEqual(cell,pavingBounds.zw)))return base;
          vec2 range=recordAt(cell.x+cell.y*pavingBounds.z).xy;
          float best=1e5,margin=0.,front=0.;
          vec4 chosen=vec4(0.);
          bool overlaps=false;
          vec4 ids=vec4(0.);
          for(int i=0;i<12;i++){
            if(float(i)>=range.y)break;
            if(mod(float(i),4.)==0.)ids=recordAt(range.x+floor(float(i)/4.));
            float id=ids.x;
            ids=ids.yzwx;
            vec4 pose=recordAt(id),size=recordAt(id+1.);
            vec2 d=p-pose.xy;
            vec2 q=vec2(dot(d,pose.zw),dot(d,vec2(-pose.w,pose.z)));
            float side=abs(q.x)-size.x;
            float distanceToHouse=max(side,abs(q.y)-size.y);
            float backOrSide=min(size.z-side,size.y+size.z+q.y);
            float approach=size.y+size.w-q.y;
            if(min(backOrSide,approach)<0.)continue;
            overlaps=best<1e5;
            if(distanceToHouse>=best)continue;
            best=distanceToHouse;
            chosen=recordAt(id+2.);
            margin=backOrSide;
            front=approach;
          }
          if(best==1e5)return base;
          vec3 colour=chosen.rgb*textureGain;
          if(chosen.a<=0.||overlaps)return colour;
          // Preserve the straight cadastral edge. Feather just the last
          // few decimetres on bare ground, never between hard finishes.
          float noise=textureGain-1.;
          float edge=min(front,margin);
          colour=mix(colour,base,natural*(1.-smoothstep(0.,.38,edge)));
          float strip=1.-smoothstep(chosen.a-.18,chosen.a+.17,margin+.6*noise);
          strip*=smoothstep(.35,1.4,front)*step(.1,chosen.a);
          return mix(colour,vergeGrass*textureGain,strip*.86);
        }
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 p=yardPos-tileInfo.xy;
          vec2 cover=texture2D(coverage,(p-coverBounds.xy)/coverBounds.zw).rg;
          vec4 nature=texture2D(yardMask,(yardPos-yardOrigin.xy)/yardOrigin.zw);
          float grain=texture2D(yardGrain,yardPos/11.).r;
          float textureGain=1.+1.3*(grain-.875);
          // Remove the interpolated greys, then pick one finish for the
          // paved fraction. Keep continuous weights for the natural ground.
          float builtArea=clamp(vBuilt.x+vBuilt.y,0.,1.);
          vec3 terrain=diffuseColor.rgb-townGround*vBuilt.x-quayGround*vBuilt.y;
          // Limit the 4 m survey blend to a thin grassy margin.
          float coverWeight=smoothstep(.43,.57,cover.r);
          float fill=(1.-builtArea)*coverWeight;
          vec3 finish=vBuilt.y>vBuilt.x?quayGround:townGround;
          if(fill>builtArea)finish=pavedBase*textureGain;
          vec3 groundColour=terrain*(1.-coverWeight)+finish*(builtArea+fill);
          float rim=1.-smoothstep(.015,.11,abs(cover.r-.5)+.11*(grain-.875));
          float border=1.-smoothstep(.012,.045,abs(fill-builtArea));
          float grassWeight=max(.76*rim*(1.-builtArea),.68*border*step(.85,coverWeight));
          groundColour=mix(groundColour,vergeGrass*textureGain,grassWeight);
          vec3 hard=plotColour(p,groundColour,textureGain,1.-builtArea-fill);
          diffuseColor.rgb=(hard*(1.-nature.a)+nature.rgb*textureGain)*(1.-.46*cover.g);
        `);
    };
    mat.addEventListener('dispose',()=>{mask.dispose();coverage.dispose();pavement.dispose()});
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
  return {base,mix,x,z,c,s,w,d,outline:base===asphalt&&publicLot?poly:null};
}
// Choose long outer edges only. Distances to their supporting lines
// interpolate exactly across the original triangulation and DEM cuts.
function lotEdges(poly,streets,adjoining){
  const edges=[];
  for(let i=0;i<poly.length;i++){
    const [x,z]=poly[i],[u,v]=poly[(i+1)%poly.length];
    const len=Math.hypot(u-x,v-z);
    if(len<6)continue;
    const nx=(v-z)/len,nz=(x-u)/len;
    const along=(a,b)=>(a-x)*nx+(b-z)*nz;
    const offsets=poly.map(([a,b])=>along(a,b));
    if(Math.min(...offsets)<-.05&&Math.max(...offsets)>.05)continue;
    // Keep access clear even if the mapped frontage sits behind a sidewalk.
    let access=false;
    for(let j=1;j<len;j+=2){
      const a=x+(u-x)*j/len,b=z+(v-z)*j/len;
      if(adjoining(poly,a+nx*.65,b+nz*.65)||adjoining(poly,a-nx*.65,b-nz*.65)||
         streets.curb.drive(a,b)||!streets.clear(a,b,true)||
         !streets.clear(a+nx*4,b+nz*4,true)||!streets.clear(a-nx*4,b-nz*4,true)){
        access=true;break;
      }
    }
    if(!access)edges.push({along,len});
  }
  return edges.sort((a,b)=>b.len-a.len).slice(0,4);
}
export function parkingFinish(geo,mat,cell,finishes,streets,adjoining){
  const rgb=[],local=[],distances=[];
  for(let i=0;i<cell.length;i+=9){
    const lot=finishes[i/9],{base,mix,x,z,c,s,w,d}=lot;
    const edges=lot.edges??=(lot.outline?lotEdges(lot.outline,streets,adjoining):[]);
    for(let j=i;j<i+9;j+=3){
      const u=cell[j]-x,v=cell[j+2]-z;
      rgb.push(base.r,base.g,base.b);
      for(let k=0;k<4;k++)distances.push(edges[k]?Math.abs(edges[k].along(cell[j],cell[j+2])):100);
      local.push((u*c-v*s)/w,(u*s+v*c)/d,mix===grass?1:mix===gravel?2:0,base===gravel?1:0);
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setAttribute('edgeDistances',new T.Float32BufferAttribute(distances,4));
  geo.setAttribute('lot',new T.Float32BufferAttribute(local,4));
  mat.color.set(0xffffff);mat.vertexColors=true;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.edgeGrass={value:grass};shader.uniforms.stones={value:gravel};
    shader.vertexShader='attribute vec4 lot,edgeDistances; varying vec4 parcel,edgeMetres;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n parcel=lot;edgeMetres=edgeDistances;');
    shader.fragmentShader='varying vec4 parcel,edgeMetres; uniform vec3 edgeGrass,stones;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float speck=texture2D(map,vMapUv*.34).r-.875;
      float loose=parcel.w;
      float rimDist=min(min(edgeMetres.x,edgeMetres.y),min(edgeMetres.z,edgeMetres.w));
      float verge=1.-smoothstep(.24,.63,rimDist+speck*.75);
      diffuseColor.rgb=mix(diffuseColor.rgb,edgeGrass*.88,.84*verge);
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
