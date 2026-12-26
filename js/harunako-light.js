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
const hillside=`
  float variation=texture2D(lakeGrain,lkP.xz/1100.).r-.5;
  float trees=smoothstep(45.,170.,lkD);
  float green=smoothstep(.005,.05,diffuseColor.g-diffuseColor.b);
  vec3 needles=mix(vec3(.76,.86,.80),vec3(.38,.58,.57),trees);
  needles*=1.+.68*variation;
  diffuseColor.rgb*=mix(vec3(1.),needles,green);
`;
const water=`
  // Reuse the two ripples for glints and the moon path.
  float lkRange=length(swCam-swW);
  vec2 rippleUV=swW.xz*vec2(.008,.043)+swTime*vec2(.002,-.005);
  float ripple=texture2D(lakeGrain,rippleUV).r-.5;
  float wind=texture2D(lakeGrain,swW.xz/1140.+swTime*.001).r-.5;
  vec2 bankUv=(swW.xz+vec2(1024.,1724.)+vec2(wind,ripple)*1.1)/2048.;
  float bank=texture2D(lakeShade,bankUv).b;
  vec3 dayWater=mix(gl_FragColor.rgb*vec3(.74,.92,.91),vec3(.18,.33,.37),.22);
  dayWater*=.94+.34*ripple+.21*wind;
  vec3 V=(swCam-swW)/max(.01,lkRange);
  float shine=max(0.,dot(reflect(-V,normalize(vec3(.34*ripple,1.,.28*wind))),swSun));
  dayWater+=.24*pow(shine,16.)+.09*(1.-abs(V.y));
  float pathMoon=pow(max(0.,dot(normalize(swW.xz-swCam.xz+vec2(.001)),vec2(.85717,-.51504))),60.);
  vec3 darkWater=vec3(.043,.076,.106)+vec3(.042,.055,.071)*smoothstep(8.,350.,lkRange);
  darkWater+=vec3(.11,.14,.17)*pathMoon*(.56+ripple+.35*wind);
  gl_FragColor.rgb=mix(darkWater,dayWater,lakeDay)*mix(vec3(.43,.55,.51),vec3(1.),bank);
`;

// real: 実写風の画面(real-film.js)を使う時。影・かすみ・地面のむらは画面処理が付けるので、焼き付けた分は出さない
export function lightLake(course,sun,fog,real=false){
  const uniforms={lakeDay:{value:1},lakeGrain:{value:grainMap()},lakeShade:{value:shadowMap(course,sun)},lakeReal:{value:real?1:0}};
  const seen=new Set();
  function dress(o){
    if(!o.isMesh||!o.material?.isMeshLambertMaterial)return;
    const m=o.material;
    const kind=o.name==='AkagiFarLake'?'water':o.name==='harunako-bldg'?'house':
      o.name==='akagi-trees'||o.name==='harunako-sasa'?'tree':o.name.startsWith('AkagiFarGround')||o.name.startsWith('AkagiMidGround')?'ridge':
      m.name==='GunmaGrass'?'slope':/^Gunma(Road|Shoulder|EdgeLine|CenterLine)$/.test(m.name)?'road':null;
    if(!kind)return;
    if(kind==='house')facade(o);
    if(seen.has(m))return;
    seen.add(m);
    if(kind==='tree'&&!m.userData.art)m.color.setRGB(.51,.68,.53);
    const before=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-harunako-'+kind;
    m.onBeforeCompile=(sh,renderer)=>{
      before.call(m,sh,renderer);
      Object.assign(sh.uniforms,uniforms);
      sh.fragmentShader='uniform float lakeDay,lakeReal; uniform sampler2D lakeGrain,lakeShade;\n'+sh.fragmentShader;
      if(kind==='water'){
        // Replace the stock six-wave calculation with the ripple samples below.
        sh.fragmentShader=sh.fragmentShader.replace(/vec2 p = swW[.]xz;[\s\S]*?\(path \+ grain\);/, '')
          .replace('#include <fog_fragment>',water+'\n#include <fog_fragment>');
        return;
      }
      const vary='varying vec3 lkP; varying float lkD;\n'+(kind==='house'?'varying vec3 lkFace;\n':'');
      sh.vertexShader=vary+(kind==='house'?'attribute vec3 lakeFacade;\n':'')+sh.vertexShader.replace('#include <fog_vertex>',`
        #include <fog_vertex>
        lkD=length(mvPosition.xyz);
        lkP=(modelMatrix * vec4(transformed,1.)).xyz;
        ${kind==='house'?'lkFace=lakeFacade;':''}
      `);
      const surface=kind==='house'?building:kind==='tree'?m.userData.art?'':'diffuseColor.rgb*=.60+.44*smoothstep(.08,.86,vMapUv.y);':
        kind==='road'?asphalt:kind==='slope'?earth+hillside:hillside;
      sh.fragmentShader=vary+sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+surface)
        .replace('#include <dithering_fragment>',`
          #include <dithering_fragment>
          float veil=.11*smoothstep(44.,310.,lkD)+.31*smoothstep(180.,1450.,lkD);
          veil*=1.-lakeReal*lakeDay;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(.043,.063,.087),vec3(.56,.65,.72),lakeDay),veil);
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
  };
}
