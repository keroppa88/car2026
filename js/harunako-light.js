import * as T from '../lib/three.module.js';

// Preserve the full drawing buffer. Mipmapped detail is anchored to the
// scenery so a moving camera never drags a screen-space grain layer along.
function grainMap(){
  const bytes=new Uint8Array(256*256);
  let s=47;
  for(let i=0;i<bytes.length;i++)bytes[i]=(s=Math.imul(s,1664525)+1013904223|0)>>>24;
  const tex=new T.DataTexture(bytes,256,256,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.minFilter=T.LinearMipmapNearestFilter;tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

// One static projection covers the whole loop. Red is direct sunlight,
// green is contact darkening (also visible in the headlights).
function shadowMap(course,sun){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,2048,2048);
  ctx.translate(1024,1724);
  const dx=-sun.x/sun.y,dz=-sun.z/sun.y;
  const oval=(x,z,a,b,color)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,z,a,b,Math.atan2(dz,dx),0,Math.PI*2);ctx.fill();
  };
  for(const [x,,z,h] of course.treePts){
    oval(x,z,h*.27,h*.2,'#d0a7af');
    oval(x+dx*h*.63,z+dz*h*.63,h*.44,h*.32,'#60faff');
    oval(x+dx*h*.82,z+dz*h*.82,h*.28,h*.24,'#48efff');
  }
  course.scenery.traverse(o=>{
    if(o.name!=='harunako-bldg'||!o.isMesh)return;
    const p=o.geometry.attributes.position;
    ctx.fillStyle='#28fbff';
    for(let i=0;i<p.count;i+=3){
      ctx.beginPath();
      for(let j=i;j<i+3;j++){
        const x=p.getX(j),z=p.getZ(j),h=Math.max(0,p.getY(j)-course.groundHeightAt(x,z));
        ctx.lineTo(x+h*dx,z+h*dz);
      }
      ctx.closePath();ctx.fill();
    }
  });
  // Use the blue channel for shallow water and the shadow cast by piers.
  ctx.lineJoin='round';
  for(const lake of course.lakes){
    ctx.beginPath();
    for(const [x,z] of lake.pts)ctx.lineTo(x,z);
    ctx.closePath();
    for(const [width,alpha] of [[100,.09],[48,.14],[16,.18],[5,.24]]){
      ctx.lineWidth=width;ctx.strokeStyle='rgba(255,255,0,'+alpha+')';ctx.stroke();
    }
  }
  course.scenery.traverse(o=>{
    if(o.name!=='harunako-pier')return;
    const p=o.geometry.attributes.position;
    ctx.fillStyle=ctx.strokeStyle='#ffff28';ctx.lineWidth=1.1;
    for(let i=0;i<p.count;i+=3){
      ctx.beginPath();
      for(let j=i;j<i+3;j++)ctx.lineTo(p.getX(j)+dx*.55,p.getZ(j)+dz*.55);
      ctx.closePath();ctx.fill();ctx.stroke();
    }
  });
  const texture=new T.CanvasTexture(canvas);texture.flipY=false;
  return texture;
}

// Assign local facade coordinates only to the storey-high box faces. Avoid
// windows on gables, plinths, roof slopes and small outbuildings.
function facade(mesh){
  const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal;
  const uv=new Float32Array(p.count*3);
  for(let i=0;i+5<p.count;i+=6){
    if(Math.abs(n.getY(i))>.01)continue;
    const u=[],v=[];
    for(let j=i;j<i+6;j++){
      u.push(p.getX(j)*n.getZ(i)-p.getZ(j)*n.getX(i));v.push(p.getY(j));
    }
    const x=Math.min(...u),y=Math.min(...v),w=Math.max(...u)-x,h=Math.max(...v)-y;
    if(w<3||h<3.1||Math.abs(h/3.2-Math.round(h/3.2))>.01)continue;
    for(let j=0;j<6;j++)uv.set([(u[j]-x)*Math.max(1,Math.round(Math.round(w/3.6)*2/3))/w,(v[j]-y)/3.2,1+Math.abs(Math.floor(x*13)%251)],(i+j)*3);
  }
  g.setAttribute('lakeFacade',new T.BufferAttribute(uv,3));
}

const building=`
  float stain=texture2D(lakeGrain,(lkP.xz+lkP.y*vec2(.37,1.))/71.).r;
  diffuseColor.rgb*=.85+.19*stain;
  if(lkFace.z>.5 && lkD<320.){
    vec2 cell=fract(lkFace.xy);
    vec2 pane=abs(cell-.5)*vec2(1.5,1.);
    float win=(1.-smoothstep(.22,.245,pane.x))*(1.-smoothstep(.19,.215,pane.y));
    float frame=step(.255,pane.x)+step(.233,pane.y);
    float room=texture2D(lakeGrain,(floor(lkFace.xy)+vec2(lkFace.z,lkFace.z*7.)+.5)/256.).r;
    float detail=1.-smoothstep(120.,320.,lkD);
    vec3 glass=mix(vec3(.034,.052,.065),vec3(.14,.21,.25),cell.y);
    float mullion=smoothstep(.005,.017,pane.x);
    diffuseColor.rgb*=1.-.47*detail*(1.-step(.5,frame));
    diffuseColor.rgb=mix(diffuseColor.rgb,glass,detail*win*mullion);
    diffuseColor.rgb*=.72+.28*smoothstep(.0,.73,lkFace.y);
    totalEmissiveRadiance+=vec3(.52,.32,.14)*step(.81,room)*win*mullion*detail*(1.-lakeDay);
  }`;
const earth=`
  vec2 shadeUv=(lkP.xz+vec2(1024.,1724.))/2048.;
  vec2 lkShade=texture2D(lakeShade,clamp(shadeUv,0.,1.)).rg;
  float inBounds=step(0.,min(shadeUv.x,shadeUv.y))*step(max(shadeUv.x,shadeUv.y),1.);
  float shadow=(1.-lkShade.r)*lakeDay*inBounds*(1.-lakeReal);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.35,.46,.61),shadow)*(1.-(1.-lkShade.g)*inBounds*.85*(1.-lakeReal*lakeDay*.6));
`;
const asphalt=earth+`
  float fine=texture2D(lakeGrain,lkP.xz/8.).r-.5;
  float worn=texture2D(lakeGrain,lkP.xz/183.).r-.5;
  diffuseColor.rgb*=.98+.52*fine+.20*worn;
`;
// 路肩の外側: 草地へぼかしてつなぐ(赤城山と同じく、利用者の指示)。先に土と落ち葉の色、その外は草地と同じ色。舗装(駐車場・脇道)へつながる所はそのまま
const verge=earth+`
  float fine=texture2D(lakeGrain,lkP.xz/8.).r-.5;
  vec3 kept=diffuseColor.rgb*(.98+.52*fine);
  vec2 lkOut=(lkP.xz+lkRim.yz*1.5-gpBox.xy)/gpBox.zw;
  float open=1.-smoothstep(.15,.6,max(texture2D(gpTex,lkOut).r,texture2D(gpMTex,lkOut).g));
  float ragged=(texture2D(lakeGrain,lkP.xz/31.).r-.5)*.62+(texture2D(lakeGrain,lkP.zx/97.).r-.5)*.75;
  float out1=lkRim.x+ragged*smoothstep(0.,.35,lkRim.x)*(1.-smoothstep(.86,1.,lkRim.x));
  float soil=smoothstep(.12,.62,out1)*open,turf=smoothstep(.48,.96,out1)*open;
  float variation=texture2D(lakeGrain,lkP.xz/1100.).r-.5;
  vec3 meadow=vec3(.17,.26,.08)*mix(vec3(.76,.86,.80),vec3(.38,.58,.57),smoothstep(45.,170.,lkD))*(1.+.68*variation)*(diffuseColor.rgb/max(diffuse,vec3(1e-4)));
  diffuseColor.rgb=mix(mix(kept,kept*vec3(1.02,.92,.62),soil*.75),meadow,turf);
`;
const hillside=`
  float variation=texture2D(lakeGrain,lkP.xz/1100.).r-.5;
  float trees=smoothstep(45.,170.,lkD);
  float green=smoothstep(.005,.05,diffuseColor.g-diffuseColor.b);
  vec3 needles=mix(vec3(.76,.86,.80),vec3(.38,.58,.57),trees);
  needles*=1.+.68*variation;
  diffuseColor.rgb*=mix(vec3(1.),needles,green);
`;
// 湖面に映る山の高さの表: いまの目の位置から見て、方角ごとに、逆さに映った山の先がどこまで手前へ来るか(下向きの傾き)を持つ。長さは本当の 2 割(山の先が手前まで来ないように: 利用者の指示)。
// 景色は描き直さない。山の形は大まかなまま(細かくは映さない: 利用者の指示)。目が 8m 動くたびに作り直す(1 回 0.2 ミリ秒くらい)
const RAYS=256,REACH=.7;
function mirrorTable(course){
  const C=48,X0=-3000,Z0=-3400,W=126,D=122,top=new Float32Array(W*D).fill(-1e3),lake=new Uint8Array(W*D),v=new T.Vector3();
  const cell=(x,z)=>{const i=Math.floor((x-X0)/C),j=Math.floor((z-Z0)/C);return i<0||j<0||i>=W||j>=D?-1:j*W+i};
  for(const root of [course.ground,course.scenery])root.traverse(o=>{
    if(!o.isMesh||!/^Akagi(Ground|MidGround|FarGround)/.test(o.name))return;
    const q=o.geometry.getAttribute('position');o.updateMatrixWorld(true);
    for(let i=0;i<q.count;i++){v.fromBufferAttribute(q,i).applyMatrix4(o.matrixWorld);const k=cell(v.x,v.z);if(k>=0&&v.y>top[k])top[k]=v.y}
  });
  const level=Math.max(...course.lakes.map(l=>l.y));
  for(let j=0;j<D;j++)for(let i=0;i<W;i++){
    const x=X0+(i+.5)*C,z=Z0+(j+.5)*C;
    for(const {pts} of course.lakes){let c=false;for(let a=0,b=pts.length-1;a<pts.length;b=a++){const [ax,az]=pts[a],[bx,bz]=pts[b];if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)c=!c}if(c)lake[j*W+i]=1}
  }
  const raw=new Float32Array(RAYS),bytes=new Uint8Array(RAYS),tex=new T.DataTexture(bytes,RAYS,1,T.RedFormat);
  tex.wrapS=T.RepeatWrapping;tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  let ox=1e9,oz=0,oy=0;
  return {tex,aim(eye){
    if(Math.hypot(eye.x-ox,eye.z-oz)<8&&Math.abs(eye.y-oy)<1.5)return;ox=eye.x;oz=eye.z;oy=eye.y;
    for(let a=0;a<RAYS;a++){
      const t=(a+.5)/RAYS*Math.PI*2-Math.PI,dx=Math.cos(t),dz=Math.sin(t);let wet=0,best=0;
      for(let d=24;d<3600;d+=Math.max(24,d*.04)){
        const k=cell(eye.x+dx*d,eye.z+dz*d);if(k<0)break;
        if(lake[k]){wet=1;best=0;continue}
        if(wet)best=Math.max(best,(eye.y-level+Math.max(0,top[k]-level)*.2)/d);
      }
      raw[a]=best;
    }
    for(let a=0;a<RAYS;a++){let m=0;for(let k=-3;k<=3;k++)m+=raw[(a+k+RAYS)%RAYS]*(4-Math.abs(k));bytes[a]=Math.min(255,m/16/REACH*255)}
    tex.needsUpdate=true;
  }};
}

// 湖面。手前は深く暗い色と波、奥は細い筋につぶれて空の色。風の筋(ざらつく帯と鏡のような帯)がゆっくり流れ、山は暗い緑のかたまりとしてぼんやり映る
const water=`
  vec3 toEye=swCam-swW;float flat2=max(length(toEye.xz),.01),lkRange=length(toEye),down=toEye.y/flat2;
  vec2 ahead=-toEye.xz/flat2;
  // 波: 向きと大きさのちがう 2 枚を、別々の向きへ流す
  float r1=texture2D(lakeGrain,vec2(swW.x*.8+swW.z*.6,swW.z*.8-swW.x*.6)*vec2(.0125,.0200)+swTime*vec2(.0019,-.0035)).r-.5;
  float r2=texture2D(lakeGrain,vec2(swW.x*.5-swW.z*.87,swW.z*.5+swW.x*.87)*vec2(.0026,.0046)-swTime*vec2(.00085,.0014)).r-.5;
  // 風の筋: 100m くらいの大きな帯
  float gust=texture2D(lakeGrain,vec2(swW.x*.94+swW.z*.34,swW.z*.94-swW.x*.34)*vec2(.000022,.000075)+swTime*vec2(.000010,.0000055)+r2*.0016).r;
  float rough=smoothstep(.38,.60,gust);
  float wave=(r1+r2*.75)*mix(.55,1.,rough);
  float bank=texture2D(lakeShade,(swW.xz+vec2(1024.,1724.)+vec2(r2,r1)*1.1)/2048.).b;
  // 映る物: 波で上下に揺れた先が、山より下なら山、上なら空
  float look=max(down+wave*mix(.05,.13,rough)*(1.+down),0.),hill=texture2D(lakeHills,vec2(atan(ahead.y,ahead.x)/6.2831853+.5,.5)).r*`+REACH.toFixed(2)+`;
  float edge=max(down+wave*min(mix(.05,.13,rough),hill*.45),0.),peak=(1.-smoothstep(hill*.70,hill*1.10+.004,edge))*step(.004,hill);   // 波による揺れは影の長さに合わせて小さく(影の先が手前へ散らないように)
  vec3 skyIn=mix(vec3(.70,.80,.89),vec3(.33,.54,.75),smoothstep(.02,.45,look));
  vec3 seen=mix(skyIn,mix(vec3(.15,.28,.23),vec3(.24,.37,.35),smoothstep(250.,1300.,lkRange)),peak*mix(.45,.29,rough));
  float glance=pow(1.-toEye.y/lkRange,mix(5.,3.6,rough));
  vec3 deep=mix(vec3(.105,.255,.320),vec3(.135,.310,.390),rough);
  vec3 dayWater=mix(deep*(1.+wave*.55),seen,clamp(.24+.72*glance+wave*.30,.04,.93));
  dayWater=mix(dayWater*1.09+vec3(.012,.018,.022),dayWater*.90,rough);
  float shine=max(0.,dot(reflect(-toEye/lkRange,normalize(vec3(.30*r1,1.,.30*r2))),swSun));
  dayWater+=vec3(.30,.29,.25)*pow(shine,24.);
  float pathMoon=pow(max(0.,dot(normalize(swW.xz-swCam.xz+vec2(.001)),vec2(.85717,-.51504))),60.);
  vec3 darkWater=vec3(.043,.076,.106)+vec3(.042,.055,.071)*smoothstep(8.,350.,lkRange)*(1.-.28*peak);
  darkWater*=1.+wave*.5;
  darkWater+=vec3(.11,.14,.17)*pathMoon*(.56+r1*1.3+.35*(gust-.5));
  gl_FragColor.rgb=mix(darkWater,dayWater,lakeDay)*mix(vec3(.43,.55,.51),vec3(1.),bank);
`;

// real: 実写風の画面(real-film.js)を使う時。影・かすみ・地面のむらは画面処理が付けるので、焼き付けた分は出さない
export function lightLake(course,sun,fog,real=false){
  const uniforms={lakeDay:{value:1},lakeGrain:{value:grainMap()},lakeShade:{value:shadowMap(course,sun)},lakeReal:{value:real?1:0},lakeSun:{value:sun.clone().normalize()}};
  let hills=null;
  const seen=new Set();
  // 路肩の帯: x = 道の側 0 → 草地の側 1、yz = 外向き
  function rim(o){
    const g=o.geometry,p=g.getAttribute('position'),P=course.route,N=course.tangents;
    if(g.getAttribute('lakeRim'))return true;if(p.count!==P.length*2)return false;
    const a=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){const q=P[i>>1],t=N[i>>1],s=(p.getX(i)-q.x)*t.x+(p.getZ(i)-q.z)*t.z,k=Math.sign(s);a[i*3]=Math.abs(s)>course.roadHalf+.4?1:0;a[i*3+1]=t.x*k;a[i*3+2]=t.z*k}
    g.setAttribute('lakeRim',new T.BufferAttribute(a,3));return true;
  }
  function dress(o){
    if(!o.isMesh||!o.material?.isMeshLambertMaterial)return;
    const m=o.material;
    const kind=o.name==='AkagiFarLake'?'water':o.name==='harunako-bldg'?'house':
      o.name==='akagi-trees'||o.name==='harunako-sasa'?'tree':o.name.startsWith('AkagiFarGround')||o.name.startsWith('AkagiMidGround')?'ridge':
      m.name==='GunmaGrass'?'slope':m.name==='GunmaShoulder'&&course.paintU?.gpMTex&&rim(o)?'verge':/^Gunma(Road|Shoulder|EdgeLine|CenterLine)$/.test(m.name)?'road':null;
    if(!kind)return;
    if(kind==='house')facade(o);
    if(seen.has(m))return;
    seen.add(m);
    if(kind==='water'){
      hills||=mirrorTable(course);const draw=o.onBeforeRender,eye=new T.Vector3();
      o.onBeforeRender=function(renderer,scene,camera){draw.apply(this,arguments);hills.aim(camera.getWorldPosition(eye))};
    }
    if(kind==='tree'&&!m.userData.art)m.color.setRGB(.51,.68,.53);
    const before=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-harunako-'+kind;
    m.onBeforeCompile=(sh,renderer)=>{
      before.call(m,sh,renderer);
      Object.assign(sh.uniforms,uniforms);if(kind==='verge')for(const k of ['gpTex','gpMTex','gpBox'])sh.uniforms[k]=course.paintU[k];
      sh.fragmentShader='uniform vec3 lakeSun; uniform float lakeDay,lakeReal; uniform sampler2D lakeGrain,lakeShade;\n'+sh.fragmentShader;
      if(kind==='water'){
        sh.uniforms.lakeHills={value:hills.tex};sh.fragmentShader='uniform sampler2D lakeHills;\n'+sh.fragmentShader;
        // Replace the stock six-wave calculation with the ripple samples below.
        sh.fragmentShader=sh.fragmentShader.replace(/vec2 p = swW[.]xz;[\s\S]*?\(path \+ grain\);/, '')
          .replace('#include <fog_fragment>',water+'\n#include <fog_fragment>');
        return;
      }
      // 脇道・駐車場(地面に塗った舗装)のふちも、まっすぐ切らずに草とまぜる。ふちにかかる所だけ計算する(軽さのため)。遠くは元のまま
      if(kind==='slope')sh.fragmentShader=sh.fragmentShader
        .replace('vec4 p = texture2D(gpTex, uv);',`vec4 p = texture2D(gpTex, uv); float gpLow=.35,gpTop=.65;
              vec4 gpEdge=p*(1.-p); float gpNear=length(vViewPosition);
              if(gpNear<110.&&max(max(gpEdge.x,gpEdge.y),max(gpEdge.z,gpEdge.w))>.02){
                float gpWob=((texture2D(lakeGrain,gpW.xz/41.).r-.5)*1.5+(texture2D(lakeGrain,gpW.zx/113.).r-.5)*1.3)*(1.-smoothstep(40.,110.,gpNear));
                p=clamp(p+gpEdge*gpWob*3.2,0.,1.); gpLow=.22; gpTop=.72;
              }`)
        .replace('gpLo = mix(0.35, 0.08, gpFar), gpHi = mix(0.65, 0.5, gpFar);','gpLo = mix(gpLow, 0.08, gpFar), gpHi = mix(gpTop, 0.5, gpFar);');
      const vary='varying vec3 lkP; varying float lkD;\n'+(kind==='house'?'varying vec3 lkFace;\n':kind==='verge'?'varying vec3 lkRim;\n':'');
      sh.vertexShader=vary+(kind==='house'?'attribute vec3 lakeFacade;\n':kind==='verge'?'attribute vec3 lakeRim;\n':'')+sh.vertexShader.replace('#include <fog_vertex>',`
        #include <fog_vertex>
        lkD=length(mvPosition.xyz);
        lkP=(modelMatrix * vec4(transformed,1.)).xyz;
        ${kind==='house'?'lkFace=lakeFacade;':kind==='verge'?'lkRim=lakeRim;':''}
      `);
      const surface=kind==='house'?building:kind==='tree'?m.userData.art?'':'diffuseColor.rgb*=.60+.44*smoothstep(.08,.86,vMapUv.y);':
        kind==='road'?asphalt:kind==='verge'?verge:kind==='slope'?earth+hillside:hillside;
      sh.fragmentShader=vary+(kind==='verge'?'uniform sampler2D gpTex,gpMTex; uniform vec4 gpBox;\n':'')+sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+surface)
        .replace('#include <dithering_fragment>',`
          #include <dithering_fragment>
          float veil=.11*smoothstep(44.,310.,lkD)+.31*smoothstep(180.,1450.,lkD);
          veil*=1.-lakeReal*lakeDay;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(.043,.063,.087),vec3(.56,.65,.72),lakeDay),veil);
          ${kind==='slope'?'gl_FragColor.a=.05+.8*max(0.,dot(normalize((vec4(normal,0.)*viewMatrix).xyz),lakeSun));':''}   // なめらかな日当たりを画面処理(real-film.js)へ渡す
        `);
    };
    m.needsUpdate=true;
  }
  dress(course.ground);course.group.traverse(dress);course.scenery.traverse(dress);
  // 地面は木・建物・道のあとに描く(隠れた所の計算を省く)
  if(real){for(const root of [course.ground,course.group,course.scenery])root.traverse(o=>{if(o.isMesh&&/^Akagi(Ground|MidGround|FarGround)/.test(o.name)&&!o.renderOrder)o.renderOrder=o.name.startsWith('AkagiGround')?.5:.6})}
  // Retain the drifting lakeside mist but remove its constant white night tint.
  return dusk=>{
    uniforms.lakeDay.value=1-dusk;
    fog.mesh.material.uniforms.tint.value.copy(course.mistColor).multiplyScalar(1-.45*dusk);
    if(real)fog.mesh.material.uniforms.lakeMist.value.set(1-.05*(1-dusk),1,1+.045*(1-dusk),1-.45*(1-dusk));   // 実写風の昼: 湖のモヤは薄く、少し空の色に(湖面で黄色っぽいしみに見えないように)
  };
}
