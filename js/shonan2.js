import * as T from '../lib/three.module.js';
import {treeBillboards} from './osm-city.js?v=20261219-st1';

// Both carriageways, markings, traffic and starts use one smoothed coastal axis.
export async function coast(root,cfg){
  const source=await (await fetch(cfg.routeData)).json();
  const west=source.west.slice().reverse(),east=source.east;
  function sample(path,x){
    let i=0,j=path.length-1;
    while(j-i>1){const m=(i+j)>>1;if(path[m][0]<x)i=m;else j=m}
    const [a,b]=path[i],[c,d]=path[j];
    return b+(d-b)*(x-a)/(c-a);
  }
  const min=-9780,max=9920,step=4;
  const axis=[];
  for(let x=min;x<=max;x+=step){
    let z=0;
    for(let k=-12;k<=12;k++){
      const u=x+k*step;
      z+=(sample(west,u)+sample(east,u))*(13-Math.abs(k))/338;
    }
    axis.push(z);
  }
  function center(x){
    const t=(x-min)/step,i=T.MathUtils.clamp(Math.floor(t),0,axis.length-2);
    return axis[i]+(t-i)*(axis[i+1]-axis[i]);
  }
  const direction=x=>Math.atan2(center(x+6)-center(x-6),12);
  const wide=x=>1-T.MathUtils.smoothstep(x,6060,6260);
  const width=x=>3.9+3.45*wide(x);
  const river=x=>x>=-4060&&x<-3452;
  const trainZone=x=>x>=7132&&x<9440;
  const routes={east:[],west:[]},chunks=[],trees=[],blocks=new Map();
  let seed=134;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const white=0xf2efe3,glass=0x405762,steel=0x7b8589;
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  let parts=new Map(),X=0,Z=0,C=1,S=0;
  function frame(x,z,a=0){X=x;Z=z;C=Math.cos(a);S=Math.sin(a)}
  const pt=(x,y,z)=>[X+C*x-S*z,y,Z+S*x+C*z];
  function at(x,v,y=0){
    const a=direction(x);
    return [x-Math.sin(a)*v,y,center(x)+Math.cos(a)*v];
  }
  const color=new T.Color();
  function face(a,b,c,d,tint,light=false){
    const id=Math.floor(X/180)*2+Number(light);
    if(!parts.has(id))parts.set(id,{p:[],c:[],i:[],light});
    const q=parts.get(id),i=q.p.length/3;
    q.p.push(...a,...b,...c,...d);color.set(tint);
    for(let j=0;j<4;j++)q.c.push(color.r,color.g,color.b);
    q.i.push(i,i+1,i+2,i,i+2,i+3);
  }
  function box(x,y,z,w,h,d,col,light=false){
    const l=x-w/2,r=x+w/2,f=z-d/2,b=z+d/2;
    const A=pt(l,y,f),B=pt(r,y,f),D=pt(l,y,b),E=pt(r,y,b);
    const a=pt(l,y+h,f),b1=pt(r,y+h,f),d1=pt(l,y+h,b),e=pt(r,y+h,b);
    face(B,A,a,b1,col,light);face(D,E,e,d1,col,light);face(A,D,d1,a,col,light);
    face(E,B,b1,e,col,light);face(a,d1,e,b1,col,light);
  }
  function flush(target=root){
    for(const q of parts.values()){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(q.p,3));
      g.setAttribute('color',new T.Float32BufferAttribute(q.c,3));
      g.setIndex(q.i);g.computeVertexNormals();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,q.light?lit:material);target.add(mesh);
      if(target===root)chunks.push(mesh);
    }
    parts.clear();
  }
  function block(x,z,w,d){
    const [u,,v]=pt(x,0,z),r=Math.hypot(w,d)/2+4;
    for(let k=Math.floor((u-r)/32);k<=Math.floor((u+r)/32);k++){
      if(!blocks.has(k))blocks.set(k,[]);
      blocks.get(k).push({u,v,C,S,w:w/2,d:d/2});
    }
  }
  const lateral=(x,z)=>(z-center(x))*Math.cos(direction(x));
  function isBlocked(x,z,r=.8){
    const v=lateral(x,z),w=width(x);
    if(x<min+2||x>max-2||v>w+2.4-r||v<-(river(x)?w+2:trainZone(x)&&!crossings.some(t=>Math.abs(x-t)<6)?w+3:60)+r)return true;
    return blocks.get(Math.floor(x/32))?.some(o=>{
      const a=x-o.u,b=z-o.v;
      return Math.abs(a*o.C+b*o.S)<o.w+r&&Math.abs(b*o.C-a*o.S)<o.d+r;
    })||false;
  }
  // Simplified footprints and junction candidates from the original Shonan map.
  const {lots,side:entries}=await (await fetch('map/shonan2-frontage.json')).json();
  const streets=[];
  for(const x of entries){
    if(x< -8200||trainZone(x)&&![7308,8508].includes(x)||Math.abs(x-6160)<155||x> -4230&&x< -3360||x-(streets.at(-1)??min)<83)continue;
    streets.push(x);
  }
  const major=streets.filter((t,i)=>i%4===1&&!trainZone(t));
  const lamps=[],crossings=[7308,8508];
  const beach=x=>x>6500?10+2*Math.sin(x*.01):Math.max(18,28+9*Math.sin(x*.004)+7*Math.cos(x*.008));
  // The beach and water use vertical slices so even tight bends cannot fold the horizon.
  let previous=null;
  for(let x=min;x<=max;x+=step){
    for(const side of [-1,1]){
      const [u,,v]=at(x,side*(1.84+3.46*wide(x)));
      routes[side<0?'east':'west'].push([u,v]);
    }
    if(x===max)break;
    const b=x+step,m=x+2,a=direction(m),w=width(m),bridge=river(x);
    frame(m,center(m),a);
    const line=(l,r,y,c)=>face(at(x,l,y),at(x,r,y),at(b,r,y),at(b,l,y),c);
    const band=(f,g,y,c)=>face(at(x,f(x),y),at(x,g(x),y),at(b,g(b),y),at(b,f(b),y),c);
    const strip=(l,r,y,c)=>face([x,y,center(x)+l(x)],[x,y,center(x)+r(x)],[b,y,center(b)+r(b)],[b,y,center(b)+l(b)],c);
    const junction=major.some(t=>Math.abs(t-m)<16);
    const street=streets.some(t=>Math.abs(t-m)<(major.includes(t)?8:4));

    if(!bridge){
      strip(()=>-210,()=>0,-.04,0x87916a);
      strip(()=>0,beach,-.045,0xc7b694);
      strip(beach,t=>beach(t)+1.8,-.06,0xd9e7df);
    }
    strip(()=>bridge?-350:0,t=>2200-center(t),-.18,0x287c99);
    for(let k=0;k<4;k++){
      const z=beach(m)+4+rnd()*180;
      frame(m,center(m)+z);
      const l=1+rnd()*2.5,d=.07+rnd()*.175;
      face(pt(-l,-.15,d),pt(l,-.15,d),pt(l,-.15,-d),pt(-l,-.15,-d),0x64a9ba);
    }
    frame(m,center(m),a);
    band(t=>-width(t),width,.018,0x545a60);
    if(wide(m)>.98&&!junction&&!street&&x> -8100&&!bridge){
      line(-.38,.38,.066,0x9a988b);
      line(-.29,.29,.082,0x64804b);
      line(-.6,-.48,.06,white);line(.48,.6,.06,white);
    }else if(!junction)line(-.075,.075,.045,wide(m)>.5?white:0xe6a240);
    for(const side of [-1,1]){
      if(side<0&&street){
        band(t=>-width(t)-2.68,t=>-width(t),.025,0x555b60);
        continue;
      }
      const off=v=>t=>side*(width(t)+v);
      band(off(-.5),off(-.36),.05,white);
      const curb=streets.some(t=>Math.abs(t-m)<14)?.055:.16;
      band(off(0),off(2.65),curb,0xb3b0a6);
      band(off(0),off(.18),curb+.017,0xdad7cb);
      face(at(x,off(0)(x),0),at(b,off(0)(b),0),at(b,off(0)(b),curb+.017),at(x,off(0)(x),curb+.017),0x999992);
      if(side<0&&!bridge&&!trainZone(m)&&!junction&&m<3600)
        box(0,.56,-w-.21,step/Math.cos(a)+.03,.29,.11,white);
      if(side<0&&!bridge&&!trainZone(m)&&!junction&&m<3600)
        box(0,.12,-w-.21,.13,.75,.12,steel);
      if(!junction&&x%12===0&&wide(m)>.65)line(side*3.48,side*3.62,.046,white);
      if(side>0||bridge||trainZone(m)){
        const len=step/Math.cos(a);
        const edge=side>0&&!bridge?2.38:.22;
        box(0,.06,side*(w+edge),.16,.89,.16,steel);
        for(const h of [.34,.59,.84]){
          const left=at(x,off(edge)(x),h),right=at(b,off(edge)(b),h);
          face(left,right,[right[0],h+.046,right[2]],[left[0],h+.046,left[2]],steel);
        }
        if(bridge)box(0,.06,side*(w+2.4),len+.08,1.06,.23,0x879697);
      }
    }
    if(x%32===0&&!bridge&&!street&&!junction&&!trainZone(x)){
      const v=-w-2.14;
      box(0,.1,v,.23,8.96,.23,0x828080);block(0,v,.24,.24);
      box(0,8.08,v,.14,.14,1.82,steel);
      const ends=[-.64,0,.64].map(t=>pt(0,8.24,v+t));
      if(previous&&ends[0][0]-previous[0][0]<70)ends.forEach((q,i)=>{
        const p=previous[i];let A=p;
        for(let j=1;j<=5;j++){
          const t=j/5,B=[p[0]+t*(q[0]-p[0]),8.24-1.72*t*(1-t),p[2]+t*(q[2]-p[2])];
          face(A,B,[B[0],B[1]+.04,B[2]],[A[0],A[1]+.04,A[2]],0x363943);A=B;
        }
      });
      previous=ends;
    }
    if(x%40===0&&!street&&!junction){
      lamps.push(at(x,-w+1,.12));
      box(0,.05,-w-.65,.18,7.9,.18,steel);block(0,-w-.65,.2,.2);
      box(0,7.8,-w+.55,.15,.15,2.55,steel);
      box(0,7.65,-w+1.72,.44,.19,.92,0xffedbf,true);
    }
    if(trainZone(x)){
      line(-11.6,-7,street?.028:.08,0x756f64);
      for(const r of [-10,-8.9])line(r,r+.12,.14,steel);
      if(x%32===0&&!street){box(0,0,-11.3,.18,5.25,.18,steel);box(0,5,-10,.12,.12,2.7,steel)}
      line(-9.5,-9.45,5,0x414649);
    }
    if(!bridge&&x%12===0){
      const [gx,,gz]=at(x,-68);
      frame(gx,gz,a);
      const rise=5+2.6*Math.sin(x*.024)+1.3*Math.cos(x*.046);
      box(0,0,0,17,rise,11,0x486346);
      frame(m,center(m),a);
      if(!lots.some(([t,y])=>Math.abs(t-m)<12&&y>center(m)-55)&&!streets.some(t=>Math.abs(t-x)<14)){
        for(let j=0;j<3;j++){
          const [px,,pz]=at(x+j*4,-(trainZone(x)?17:12)-rnd()*10);
          trees.push([px,0,pz,7+rnd()*7]);
        }
      }
      const [u,,v]=at(x,-80-rnd()*20);
      trees.push([u,0,v,12+rnd()*11]);
      if(x< -8200||x> -2900&&x<2100){
        const [p,,q]=at(x,-w-4-rnd()*3);
        if(!streets.some(t=>Math.abs(t-x)<12))trees.push([p,0,q,6+rnd()*4]);
      }
    }
    if(x>4100&&x<6030&&x%20===0){
      const y=6+1.5*Math.sin(x);
      box(0,0,w+4,.31,y,.31,0x715842);
      for(let j=0;j<13;j++){
        const ang=j*2.4,L=2.2+.7*Math.sin(j);
        const p=(r,h,da=0)=>pt(Math.cos(ang+da)*r,y+h,w+4+Math.sin(ang+da)*r);
        face(p(0,0),p(1.4,.64,.25),p(L,-.65+.8*Math.cos(j)),p(1.4,.64,-.25),j%2?0x44672e:0x527b38);
      }
    }
    if(x%1000===0)flush();
  }
  for(const lane of Object.values(routes)){lane.splice(0,3);lane.splice(-3)}
  routes.west.reverse();
  const lane=cfg.startKey==='oiso'?routes.east:routes.west;
  const idx=lane.reduce((best,p,i)=>Math.abs(p[0]-cfg.spawnReferenceX)<Math.abs(lane[best][0]-cfg.spawnReferenceX)?i:best,0);
  const [sx,sz]=lane[idx],next=lane[idx+1];
  Object.assign(cfg,{spawnReferenceX:sx,spawnReferenceZ:sz,spawnHeading:Math.atan2(next[0]-sx,next[1]-sz)});
  // Junctions are drawn in road coordinates, including the curved curb returns.
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=512;
  const pen=canvas.getContext('2d');pen.fillStyle='white';pen.font='bold 114px sans-serif';pen.textAlign='center';
  ['止','ま','れ'].forEach((v,i)=>pen.fillText(v,64,128+i*162));
  const paint=new T.MeshLambertMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  const stamp=new T.PlaneGeometry(1.12,4.6).rotateX(-Math.PI/2);
  for(const [i,x] of streets.entries()){
    const w=width(x),big=major.includes(x),H=big?4:2.6;
    frame(x,center(x),direction(x));
    const pavement=0x555b60;
    box(0,-.01,-(w+41)/2,2*H,.043,42-w,pavement);
    const extent=(big?8:4)/C,r=extent-H;
    if(trainZone(x))box(0,.034,-9.4,2*H,.03,4.2,pavement);
    for(const s of [-1,1]){
      const corner=(a,l,y)=>pt(s*(extent-(r+l)*Math.sin(a)),y,-w-r+(r+l)*Math.cos(a));
      for(let k=0;k<10;k++){
        const a=k*Math.PI/20,b=(k+1)*Math.PI/20;
        face(corner(a,0,.038),corner(b,0,.038),pt(s*H,.038,-w),pt(s*H,.038,-w),pavement);
        face(corner(a,.24,.059),corner(b,.24,.059),corner(b,.38,.059),corner(a,.38,.059),white);
        const anchor=pt(s*extent,.071,-w-r);
        face(corner(a,0,.071),corner(b,0,.071),anchor,anchor,0xaaa9a0);
      }
      box(s*(H-.31),.041,-(w+r+35)/2,.14,.016,35-w-r,white);
      if(big){
        const n=Math.floor(w*2);
        for(let j=0;j<n;j++)box(s*10,.055,j-(n-1)/2,3,.015,.47,white);
        box(s*13,.055,s*w/2,.37,.018,w-.48,white);
        box(s*12,0,-s*(w+1),.2,5.9,.2,steel);
        box(s*12,5.62,-s*(w-.7),.13,.14,3.54,steel);
        box(s*12,5,-s*(w-2),.38,.67,1.87,0x273034);
        box(s*12-s*.21,5.14,-s*(w-2.54),.06,.36,.36,0x37dca0,true);
      }
    }
    if(big){
      for(let j=-3.5;j<4;j++)box(j,.048,-w-r-1.7,.45,.02,2.8,white);
      box(2,.05,-w-r-4.2,3.6,.02,.34,white);
      box(0,.05,-(w+r+39)/2,.12,.02,30-w-r,white);
      box(0,5,w+1,1.9,.7,.45,0x273034);box(.54,5.15,w+.76,.35,.36,.05,0xff3527,true);
      box(0,0,w+1,.18,5.1,.18,steel);
    }else{
      box(1.22,.05,-w-r-.55,2.34,.015,.32,white);
      const mark=new T.Mesh(stamp,paint);
      mark.position.set(...pt(1.2,.069,trainZone(x)?-16:-w-r-3.55));mark.rotation.y=Math.PI-direction(x);
      root.add(mark);
    }
  }
  for(let x=min;x<max;x+=4){
    if(river(x)||x<streets[0]||x>=streets.at(-1))continue;
    frame(x,center(x));
    face(at(x,-36,.016),at(x,-41,.016),at(x+4,-41,.016),at(x+4,-36,.016),0x666967);
  }
  for(const x of streets){
    frame(x,center(x),direction(x));
    if(trainZone(x)){
      for(const side of [-1,1]){
        box(side*3.24,.06,-25,.2,1.17,19,0xaaa99f);
        box(side*3.24,1.19,-25,.38,.47,19,0x496640);
        block(side*3.24,-25,.25,19);
      }
    }
    const [u,,v]=at(x,-49);
    trees.push([u,0,v,9.2],[u+4,0,v-5,12]);
  }
  for(const x of crossings){
    frame(x,center(x),direction(x));
    for(const side of [-1,1]){
      const z=side>0?-12.7:-6.7;
      for(let k=0;k<12;k++)box(3.4*side,k*.31,z,.16,.31,.16,k%2?0x222226:0xffbd16);
      for(const sign of [-1,1]){
        box(3.4*side+sign*.32,2.35,z,.52,.48,.22,0x1d2329);
        box(3.4*side+sign*.32,2.46,z,.27,.29,.25,0xcb392b);
        for(let k=-5;k<=5;k++)box(3.4*side+k*.13,3.54+sign*k*.13,z,.18,.17,.18,k%3?0xffcc25:0x161a20);
      }
    }
  }
  // Low coastal houses, cafes and apartments, with a shallow second row.
  const wall=[0xf5eedc,0xe3e4df,0x9faaa9,0xc8bbab,0xeee9dd,0xaca599];
  const accepted=[];
  for(const [cx,cz,W,D,angle,height] of lots){
    const t=cx;
    if(t<min+12||t>max-12||t> -4095&&t< -3415)continue;
    const a=direction(t),v=-lateral(cx,cz);
    const rear=v>38;
    const w=Math.min(W*.94,32),d=Math.min(D*.93,17);
    if(w<5||d<5||v>74||streets.some(p=>Math.abs(t-p)<w/2+9))continue;
    const yaw=a+T.MathUtils.clamp(angle-a,-.32,.32);
    const reach=d/2+w*Math.abs(Math.sin(yaw-a))/2;
    const setback=rear?Math.max(43+reach,v):Math.max(width(t)+(trainZone(t)?10:5)+reach,v);
    if(!rear&&setback+reach>35)continue;
    const shift=setback-v,u=cx+Math.sin(a)*shift,z=cz-Math.cos(a)*shift;
    const c=Math.cos(yaw),sn=Math.sin(yaw);
    const overlap=accepted.some(o=>{
      const dx=u-o.u,dz=z-o.z;
      if(Math.abs(dx)>40)return false;
      const dot=Math.abs(c*o.c+sn*o.sn),cross=Math.abs(c*o.sn-sn*o.c);
      return Math.abs(dx*c+dz*sn)<(w+dot*o.w+cross*o.d)/2+.7&&Math.abs(dz*c-dx*sn)<(d+dot*o.d+cross*o.w)/2+.7&&
        Math.abs(dx*o.c+dz*o.sn)<(o.w+dot*w+cross*d)/2+.7&&Math.abs(dz*o.c-dx*o.sn)<(o.d+dot*d+cross*w)/2+.7;
    });
    if(overlap)continue;
    accepted.push({u,z,c,sn,w,d});
    frame(u-sn*d/2,z+c*d/2,yaw);
    const house=w<14&&height<10,shop=!rear&&!house&&rnd()<.48;
    const levels=height?T.MathUtils.clamp(Math.round(height/3.25),1,9):house?(rnd()<.26?1:2):shop?pick([1,2,3]):pick([3,4,5,6]);
    const h=levels*3.25,body=pick(wall);
    block(0,-d/2,w,d);box(0,0,-d/2,w,h,d,body);
    box(0,h,-d/2,w+.3,.29,d+.3,steel);
    if(rear){
      for(let f=0;f<levels;f++)for(const k of [-1,1])box(k*w*.24,f*3.25+1,.03,w*.23,1.13,.08,glass);
      continue;
    }
    if(house&&rnd()<.74){
      const roof=pick([0x3e5159,0x895848,0x52585d]);
      for(const s of [-1,1]){
        const e=-d/2+s*(d/2+.6);
        face(pt(-w/2-.4,h+.3,e),pt(w/2+.4,h+.3,e),pt(w/2+.4,h+2.25,-d/2),pt(-w/2-.4,h+2.25,-d/2),roof);
        const g=s*w/2;
        face(pt(g,h,0),pt(g,h,-d),pt(g,h+2.25,-d/2),pt(g,h,0),body);
      }
    }
    if(shop){
      for(let f=1;f<levels;f++)for(let j=-w/2+2.4;j<w/2-1;j+=4.7)
        box(j,f*3.25+.97,.07,2.44,1.52,.17,glass);
      box(0,.13,.06,w-1.4,2.52,.14,0x536d77);
      for(const k of [-1,1]){
        box(k*.63,.12,.18,1.2,2.37,.07,0x344955);
        box(k*1.22,.12,.24,.07,2.45,.06,white);
        box(k*.12,.93,.27,.05,.6,.06,white);
      }
      box(0,.88,.23,w-1.43,.072,.04,white);
      box(0,.12,.24,.065,2.42,.06,steel);
      for(let j=-w/2+1;j<w/2;j+=2.6)if(Math.abs(j)>1.45)box(j,.24,.17,.1,2.5,.09,white);
      box(0,2.65,.63,w,.44,1.55,pick([0x337577,0xac5638,0x315374,0x986c45]));
      for(let j=-w/2;j<w/2;j+=3)box(j,.015,2,.11,.016,3.8,white);
    }else{
      const n=house?2:Math.floor(w/4.6),balcony=!house&&rnd()<.47;
      box(0,0,.1,1.58,2.4,.23,0x51473e);box(0,2.5,.42,2.4,.17,1.12,steel);
      for(let f=0;f<levels;f++){
        for(let i=0;i<n;i++){
          const p=(i-(n-1)/2)*w/n;
          if(!f&&Math.abs(p)<3.8)continue;
          const y=f*3.25+1.05;
          box(p,y,.05,house?1.68:2.16,1.35,.13,pick([glass,0x52636b,0x617580]),Math.sin(t*27+f*7+i*51)>.94);
          box(p,y,.13,.07,1.35,.05,steel);
        }
        if(f&&balcony){box(0,f*3.25,.55,w-.8,.2,1.3,body);box(0,f*3.25+.18,1.16,w-.8,.91,.12,0x81969a)}
        for(const s of [-1,1])box(s*w/2,f*3.25+1.22,-d*.55,.08,1.04,1.28,glass);
      }
      if(house){
        const fence=pick([0xbab8b0,0x99968c,0xafa18e]);
        for(const s of [-1,1]){
          box(s*w*.48,.05,(3-d)/2,.17,.96,d+3,fence);
          block(s*w*.48,(3-d)/2,.18,d+3);
          box(s*1.05,0,2.85,.24,1.22,.3,fence);
        }
        box(0,0,-d,w,.97,.18,fence);
        const len=w*.48-1.05;
        if(w<9||rnd()<.4){
          box(-1.05-len/2,0,2.85,len,1,.27,fence);block(-1.05-len/2,2.85,len,.28);
        }
        block(w*.29,2.85,w*.39,.3);
        box(w*.29,0,2.85,w*.39,1.05,.28,0xbab8b0);
        box(w*.29,.96,2.74,w*.4,.57,.67,0x486143);
      }
    }
  }
  flush();
  // Enoshima silhouette, lighthouse, access pier and sailboats.
  frame(6350,1150);
  const island=new T.Group();root.add(island);
  for(let j=0;j<16;j++){
    const hill=new T.Mesh(new T.SphereGeometry(1,16,9),new T.MeshLambertMaterial({color:pick([0x476646,0x537550,0x385942]),fog:false}));
    hill.scale.set(135,45+rnd()*28,149);hill.position.set(6140+j*26,-11,1050+rnd()*130);island.add(hill);
  }
  for(let j=0;j<30;j++){
    const tree=new T.Mesh(new T.IcosahedronGeometry(1,0),island.children[j%16].material);
    tree.position.set(6105+(j*83)%485,35+18*Math.sin(j*.83),969+52*Math.sin(j*3));
    tree.scale.set(34,19,40);island.add(tree);
  }
  box(0,47,0,10,69,10,white);box(0,103,0,24,9,24,glass);box(0,114,0,21,3,21,white);
  for(let k=-6;k<=6;k++){
    box(k*36,0,-216,35,6+4*Math.sin(k*22),13,white);
    box(k*36,3,-209,22,1.5,.3,glass);
  }
  flush(island);
  const beacon=material.clone();beacon.fog=false;for(const m of island.children.slice(46))m.material=beacon;
  for(let j=0;j<12;j++){frame(6275,center(6275)+42+j*60);box(0,-.12,0,13,2,60.1,0x989492)}
  for(let j=0;j<52;j++){
    const t=min+rnd()*(max-min);
    frame(t,center(t)+140+rnd()*270);
    box(0,0,0,10,1.2,3,white);
    face(pt(-4,1,0),pt(0,14,0),pt(0,1,0),pt(-4,1,0),0xeee8d9);
  }
  flush();
  const train=new T.Group();root.add(train);frame(0,0);
  box(0,.45,0,16,3,2.72,0x24614d);box(0,1.52,0,16.05,1.65,2.77,0xe9dabc);
  box(0,3.45,0,16,.26,2.83,steel);
  for(let i=-7;i<=7;i+=2)box(i,1.83,0,1.42,1.06,2.8,glass);
  for(const s of [-1,1])box(s*8,1.8,0,.14,1.1,2.24,glass);
  flush(train);
  // Keep the tree instances in short strips for frustum culling.
  const groves=new Map();
  for(const p of trees){
    const k=Math.floor(p[0]/500);
    if(!groves.has(k))groves.set(k,[]);
    groves.get(k).push(p);
  }
  for(const list of groves.values())for(const m of treeBillboards(list,'coastal-pines')){
    m.computeBoundingSphere();chunks.push(m);root.add(m);
  }
  const skyline=new T.Group();root.add(skyline);
  frame(0,0);
  for(let i=-180;i<180;i++){
    const ridge=j=>T.MathUtils.smoothstep(180-Math.abs(j),0,48)*(120+39*Math.sin(j*.078)+17*Math.sin(j*.227));
    const peak=j=>Math.max(0,470*Math.exp(-(Math.abs(j/21)**1.46)));
    const summit=j=>Math.max(ridge(j),peak(j));
    const p=(j,h)=>[-5400,h,j*34-110];
    const snow=j=>Math.min(summit(j),336+Math.sin(j*12)*32);
    face(p(i,-20),p(i+1,-20),p(i+1,summit(i+1)),p(i,summit(i)),0x718da4);
    if(summit(i)>300)face(p(i,snow(i)),p(i+1,snow(i+1)),p(i+1,summit(i+1)),p(i,summit(i)),0xe2e5e2);
  }
  flush(skyline);
  const farMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  for(const m of skyline.children)m.material=farMat;
  const lightMap=document.createElement('canvas');lightMap.width=lightMap.height=64;
  const ctx=lightMap.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#ffe4b4');g.addColorStop(1,'#ffe4b400');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const pools=new T.InstancedMesh(new T.PlaneGeometry(34,17).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(lightMap),transparent:true,opacity:.48,blending:T.AdditiveBlending,depthWrite:false}),lamps.length);
  const mat=new T.Matrix4();
  lamps.forEach(([x,y,z],i)=>pools.setMatrixAt(i,mat.makeRotationY(-direction(x)).setPosition(x,y,z)));
  pools.frustumCulled=false;root.add(pools);
  const floor=new T.Mesh(new T.PlaneGeometry(19700,4200).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({visible:false,side:T.DoubleSide,name:'M06_Steel_Smoke'}));
  floor.position.x=70;root.add(floor);
  let clock=0;
  return {routes,isBlocked,center,streets,buildingCount:accepted.length,onTerrain:f=>f([floor]),setNight(n){lit.color.setRGB(n?2.4:.78,n?1.6:.78,n? .88:.78);pools.visible=n;farMat.color.setScalar(n?.045:1)},
    update(dt,camera){
      skyline.position.set(camera.position.x,0,camera.position.z);
      clock+=dt;
      const x=8286+1138*Math.sin(clock*.011);
      train.position.set(...at(x,-9.4));train.rotation.y=-direction(x);
      for(const m of chunks){
        const b=m.boundingSphere||m.geometry.boundingSphere;
        m.visible=camera.position.y>160||Math.abs(camera.position.x-b.center.x)<1060+b.radius;
      }
    }};
}
