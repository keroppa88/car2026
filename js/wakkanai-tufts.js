// 草の株。榛名湖(akagi-map.js の akagi-grass-tufts)と同じ、交差した 3 枚の板に細い葉を描いた物。
// 近くに来た時だけ描く。
import * as T from '../lib/three.module.js';
import { nearbyInstances } from './wakkanai-nearby.js?v=3';

const RANGE=90;
// lamp: 夜に草を照らす明かり [x, z, 届く距離 m]
export function grassTufts(root,height,spots,lamp){
  let seed=20261225;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const c=canvas.getContext('2d');
  const tints=[[138,168,95],[138,168,95],[48,112,32],[62,138,40],[118,150,46]];
  for(let k=0;k<90;k++){
    const x=3+rnd()*122,h=40+rnd()*86,lean=(rnd()-.5)*18,v=.9+rnd()*.2;
    c.strokeStyle='rgb('+tints[Math.floor(rnd()*tints.length)].map(a=>Math.round(a*v))+')';
    c.lineWidth=.6+rnd()*.5;
    c.beginPath();c.moveTo(x,128);c.quadraticCurveTo(x+lean*.3,128-h*.6,x+lean,128-h);c.stroke();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const pos=[],uv=[];
  for(let k=0;k<3;k++){
    const a=k*Math.PI/3,x=Math.cos(a)*.5,z=Math.sin(a)*.5;
    pos.push(-x,0,-z,x,0,z,x,1,z,-x,0,-z,x,1,z,-x,1,-z);
    uv.push(0,0,1,0,1,1,0,0,1,1,0,1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('normal',new T.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));
  const mat=new T.MeshLambertMaterial({map,alphaTest:.3,side:T.DoubleSide,color:new T.Color().setScalar(.67)});
  const shine={value:0},spot={value:new T.Vector3(lamp[0],lamp[1],lamp[2])};
  mat.onBeforeCompile=sh=>{   // 裏から見ても上向きの法線のまま
    sh.uniforms.shine=shine;sh.uniforms.lampSpot=spot;
    sh.vertexShader='varying vec2 tuftAt;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n tuftAt=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;');
    sh.fragmentShader='varying vec2 tuftAt; uniform float shine; uniform vec3 lampSpot;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n float near=1.-clamp(distance(tuftAt,lampSpot.xy)/lampSpot.z,0.,1.);\n totalEmissiveRadiance+=diffuseColor.rgb*vec3(.88,.96,1.)*shine*near*near;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>',
      'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 geometryNormal = normal;');
  };
  mat.customProgramCacheKey=()=>'wakkanai-tuft';
  const mesh=new T.InstancedMesh(geo,mat,spots.length);
  const m=new T.Matrix4(),q=new T.Quaternion(),p=new T.Vector3(),s=new T.Vector3(),up=new T.Vector3(0,1,0),tint=new T.Color();
  spots.forEach(([x,z,tall=1],i)=>{
    const w=.7+rnd()*.7;
    mesh.setMatrixAt(i,m.compose(p.set(x,height(x,z)-.02,z),q.setFromAxisAngle(up,rnd()*Math.PI),s.set(w,(.35+rnd()*.45)*tall,w)));
    mesh.setColorAt(i,tint.setHSL(0,0,.95+rnd()*.05));
  });
  mesh.name='wakkanai-grass-tufts';mesh.renderOrder=.7;
  root.add(mesh);
  const update=nearbyInstances([mesh],RANGE);
  return (position,night)=>{shine.value=night?.75:0;update(position)};
}
