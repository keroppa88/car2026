// The western waterfront: one harbour concrete finish inside the drawn outline,
// from the port round the cape. The terrain only stores colours every 16 m, so
// the outline is kept as a mask and applied per pixel.
import * as T from '../lib/three.module.js';

const outline=[
  [-6686,-5276],[-6713,-5336],[-6717,-5353.25],[-6715,-5369.5],[-6706,-5417],[-6693.75,-5437],
  [-6698.75,-5443.5],[-6664.75,-5513],[-6641.5,-5525.5],[-6615,-5534.5],[-6589,-5523.75],[-6461.75,-5460.75],
  [-6372.5,-5364.5],[-6202.5,-5191],[-6181.75,-5174.25],[-6121.25,-5100.5],[-6069,-5048.5],[-6041.75,-4993.75],
  [-6036,-4969.25],[-5973.75,-4853.5],[-5930.25,-4810.75],[-5884.25,-4764.75],[-5792,-4636.25],[-5723,-4547],
  [-5653,-4474.25],[-5604,-4429.25],[-5446,-4290.5],[-5397.25,-4333.5],[-5364.25,-4298.25],[-5223,-4143],
  [-5207,-4124],[-5207.5,-4115],[-5212.5,-4109.5],[-5221.75,-4100.25],[-5231.5,-4091],[-5093.75,-3932.5],
  [-4978,-3809.5],[-4925.25,-3721],[-4863.25,-3619.25],[-4791,-3542.5],[-4749.5,-3484.75],[-4693.5,-3367],
  [-4574.5,-3095.5],[-4497.5,-2937],[-4416.75,-2740.5],[-4369,-2597.75],[-4342.75,-2496],[-4314,-2408],
  [-4288.25,-2351.75],[-4283.5,-2327.5],[-4255,-2321.5],[-4221.25,-2375.5],[-4320.5,-2948.25],[-4653.25,-3528],
  [-5059.5,-4314.5],[-5335,-4523.75],[-5794,-4919.25],[-6352.25,-5532.25],[-6618,-5653.25],[-6747,-5544.5],
  [-6837,-5404],[-6957.75,-4965.75],[-6777.25,-4907.25],[-6727,-4910.75],[-6710.5,-4969.25],[-6660.25,-5059],
  [-6648.5,-5108],[-6639.25,-5189.75],[-6660.5,-5201],[-6662,-5230.5]
];
export const quayConcrete=new T.Color(0x75797b);
const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1]);
const x0=Math.min(...xs)-8,z0=Math.min(...zs)-8,x1=Math.max(...xs)+8,z1=Math.max(...zs)+8;
const SCALE=2; // metres per texel

function maskTexture(){
  const w=Math.ceil((x1-x0)/SCALE),h=Math.ceil((z1-z0)/SCALE);
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';
  ctx.beginPath();
  for(const [x,z] of outline)ctx.lineTo((x-x0)/SCALE,(z-z0)/SCALE);
  ctx.fill();
  const rgba=ctx.getImageData(0,0,w,h).data,data=new Uint8Array(w*h);
  for(let i=0;i<data.length;i++)data[i]=rgba[4*i+3];
  const tex=new T.DataTexture(data,w,h,T.RedFormat);
  tex.unpackAlignment=1;
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return [tex,new T.Vector4(x0,z0,w*SCALE,h*SCALE)];
}

export function concreteShore(inside){
  let mask;
  return {
    touches:(x,z,size)=>x<x1&&x+size>x0&&z<z1&&z+size>z0,
    inside:(x,z)=>x>x0&&x<x1&&z>z0&&z<z1&&inside(x,z,outline),
    shade(material){
      mask??=maskTexture();
      const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.customProgramCacheKey=()=>key+'-shore';
      material.onBeforeCompile=shader=>{
        previous.call(material,shader);
        shader.uniforms.shoreMask={value:mask[0]};
        shader.uniforms.shoreBounds={value:mask[1]};
        shader.uniforms.shoreConcrete={value:quayConcrete};
        shader.vertexShader='varying vec2 shorePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n shorePos=position.xz;');
        shader.fragmentShader='varying vec2 shorePos; uniform sampler2D shoreMask; uniform vec4 shoreBounds; uniform vec3 shoreConcrete;\n'+
          shader.fragmentShader.replace('#include <alphamap_fragment>',`
            #include <alphamap_fragment>
            vec2 shoreUv=(shorePos-shoreBounds.xy)/shoreBounds.zw;
            if(all(greaterThan(shoreUv,vec2(0.)))&&all(lessThan(shoreUv,vec2(1.)))){
              float level=texture2D(shoreMask,shoreUv).r,soft=max(fwidth(level),.02);
              diffuseColor.rgb=mix(diffuseColor.rgb,shoreConcrete,smoothstep(.5-soft,.5+soft,level));
            }`);
      };
      return material;
    },
  };
}
