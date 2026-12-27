import * as T from '../lib/three.module.js';
import { nearbyInstances } from './wakkanai-nearby.js?v=3';

// Pixel rectangles from the bottom left of the transparent spring atlas.
export const sprites = [
  [3,901,151,216], [227,909,104,208], [451,903,108,214],
  [675,897,69,220], [899,910,102,207], [1123,902,138,215],
  [3,680,125,213], [227,680,106,213], [451,680,155,213],
  [675,684,140,209], [899,678,154,215], [1123,680,156,213],
  [3,455,166,214], [227,458,138,211], [451,456,138,213],
  [675,460,138,209], [899,458,75,211], [1123,458,71,211],
  [3,233,85,212], [227,230,71,215], [451,230,70,215],
  [675,230,56,215], [899,235,79,210], [1123,234,76,211],
  [3,11,58,210], [227,8,78,213], [451,8,78,213],
  [675,9,49,212], [899,17,80,204], [1123,15,82,206],
];

// Height, front, back, side. Keep joined hands, pushchairs and shared
// props on a single card. Use the original pose if no other view exists.
export const poses = {
  father:[1.76,0],mother:[1.65,1],pram:[1.64,2],baby:[1.75,3],buggy:[1.74,4],
  child:[1.66,5,6,7],couple:[1.73,8,9,8],selfie:[1.78,10],
  map:[1.73,11,12,12],ice:[1.71,13],snack:[1.73,14],photo:[1.7,15],
  camera:[1.74,16,17,18],cap:[1.73,19,20,21],hat:[1.61,22,23,24],
  senior:[1.66,25,26,27],aqua:[1.6,28],rose:[1.58,29]
};

// Survey areas 1–27 in order. Coordinates checked against the shore,
// buildings, parked cars, trees and rails. Heading in degrees from +Z.
const sites = [
  [[346.5,-1525.75,'father',45],[353.5,-1525.75,'mother',55]],
  [[542,-1409.5,'child',-80],[543,-1415,'map',140]],
  [[545.75,-1387,'pram',110],[543.75,-1381,'baby',115]],
  [[639.75,-291.25,'snack',30]],
  [[585.5,-294.5,'buggy',80],[582.5,-288.5,'father',160]],
  [[620.75,-218.5,'couple',-35]],
  [[858.75,-257.25,'child',60],[863.25,-256.75,'selfie',-90]],
  [[904.25,-304.25,'senior',65],[914.75,-302.75,'rose',-105]],
  [[592.5,39,'mother',80],[592,43.5,'father',80]],
  [[538,47,'ice',125]],
  [[560.25,84.75,'map',-45],[565.75,81.75,'pram',170]],
  [[-231.75,-134.5,'child',155]],
  [[-244.75,-159.75,'camera',135]],
  [[-263,-152.5,'buggy',45]],
  [[-481,-209.75,'couple',90]],
  [[-517.25,-249.75,'father',60]],
  [[-467.75,-228.25,'hat',130]],
  [[-573.75,-311.75,'mother',-75]],
  [[-610.75,-417.75,'cap',100]],
  [[-578.75,-408,'photo',-90]],
  [[-591.75,-613.75,'baby',90],[-590.25,-618.75,'pram',90]],
  [[-561.75,-683,'selfie',-70]],
  [[-598,-712.75,'aqua',110],[-596,-717.25,'senior',125]],
  [[-546.25,-899.75,'child',-100]],
  [[618,-46,'mother',180],[622,-49,'buggy',165]],
  [[-555.25,-941.5,'father',-100]],
  [[-545.2,-947.5,'camera',95],[-546.05,-947.75,'cap',65]]   // 男性 2 人: 湖を撮る人と連れ
];

export function visitors(course,walk){
  const list=sites.flat(), n=list.length;
  const tex=new T.TextureLoader().load('picture/harunako-visitors.webp?v=1');
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  const mat=new T.MeshLambertMaterial({map:tex,alphaTest:.38});
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 rF; attribute vec4 rB; attribute vec4 rS; attribute vec3 asp; attribute vec2 hd;
`)
      .replace('#include <beginnormal_vertex>', `
vec3 ctr = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
vec3 camP = -transpose(mat3(viewMatrix)) * viewMatrix[3].xyz;
vec2 c = camP.xz - ctr.xz;
c = length(c) > 1e-4 ? normalize(c) : vec2(0., 1.);
vec2 f = vec2(sin(hd.x), cos(hd.x));
vec2 R = vec2(c.y, -c.x);
float d = dot(f, c);
vec4 rc; float a;
if (d > .7071) { rc = rF; a = asp.x; }
else if (d < -.7071) { rc = rB; a = asp.y; }
else { rc = rS; a = asp.z; if (dot(f, R) > 0.) { rc.x += rc.z; rc.z = -rc.z; } }
vMapUv = rc.xy + uv * rc.zw;
vec3 objectNormal = vec3(c.x, 0., c.y);`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(R.x, 0., R.y) * position.x * a * hd.y + vec3(0., position.y * hd.y, 0.);`);
  };
  const plane=new T.PlaneGeometry(1,1).translate(0,.5,0);
  const people=new T.InstancedMesh(plane,mat,n);
  const matrix=new T.Matrix4();
  const views=['rF','rB','rS'].map(name=>{
    const attr=new T.InstancedBufferAttribute(new Float32Array(n*4),4);
    plane.setAttribute(name,attr);
    return attr;
  });
  const asp=new T.InstancedBufferAttribute(new Float32Array(n*3),3);
  const hd=new T.InstancedBufferAttribute(new Float32Array(n*2),2);
  plane.setAttribute('asp',asp);
  plane.setAttribute('hd',hd);
  list.forEach(([x,z,pose,angle],i)=>{
    const [height,front,back=front,side=front]=poses[pose];
    [front,back,side].forEach((frame,j)=>{
      const [u,v,w,h]=sprites[frame];
      views[j].setXYZW(i,u/1344,v/1120,w/1344,h/1120);
      asp.array[i*3+j]=w/h;
    });
    hd.setXY(i,angle*Math.PI/180,height);
    people.setMatrixAt(i,matrix.makeTranslation(x,walk.heightAt(x,z)+.01,z));
  });
  people.name='Harunako visitors';
  course.scenery.add(people);
  return nearbyInstances([people],150,0,new Uint8Array(n));
}
