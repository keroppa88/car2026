// Daytime activity at the crematorium: a thin black thread of smoke rising from
// the tall flue like incense, and the roar of the furnace inside the car park.
import * as T from '../lib/three.module.js';

const RANGE=200,HEIGHT=62,STEPS=72;
const carPark=[[-493,3243.75],[-468.5,3206],[-421.25,3239],[-445.25,3275.25]];

export function crematoriumActivity(root,[x,y,z],inside,audio){
  const time={value:0},strength={value:0};
  // Two strands share the flue and part slowly: x is the edge, y the height
  // along the thread, z the strand.
  const points=[],index=[];
  for(const strand of [-1,1])for(let i=0;i<=STEPS;i++){
    const n=points.length/3;
    points.push(-1,i/STEPS,strand,1,i/STEPS,strand);
    if(i<STEPS)index.push(n,n+1,n+3,n,n+3,n+2);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setIndex(index);
  const material=new T.MeshBasicMaterial({color:0x121214,transparent:true,depthWrite:false,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.smokeTime=time;shader.uniforms.smokeStrength=strength;
    shader.vertexShader='uniform float smokeTime,smokeStrength; varying vec2 thread; varying float smokeAlpha;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
        float t=position.y,s=position.z,rise=t*7.-smokeTime*.55;
        // Straight at the flue, then slow curls that travel upwards.
        float curl=t*t*(3.-2.*t);
        vec3 centre=vec3(modelMatrix[3])+vec3(
          curl*(2.6*sin(rise*1.3)+1.1*sin(rise*2.9+s))+5.*t*t+s*(.12+1.5*curl*sin(rise*.8+1.)),
          t*${HEIGHT.toFixed(1)},
          curl*(2.2*sin(rise*1.1+2.)+.9*sin(rise*2.3-s))+2.*t*t);
        vec3 across=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])+vec3(1e-5,0.,0.));
        vec4 mvPosition=viewMatrix*vec4(centre+across*position.x*(.42+1.15*t),1.);
        gl_Position=projectionMatrix*mvPosition;
        thread=vec2(position.x,t);
        smokeAlpha=smokeStrength*(1.-smoothstep(.3,1.,t))*(.9-.25*t);`);
    shader.fragmentShader='varying vec2 thread; varying float smokeAlpha;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a*=smokeAlpha*(1.-smoothstep(.25,1.,abs(thread.x)));');
  };
  const smoke=new T.Mesh(geo,material);
  smoke.position.set(x,y-.3,z);
  smoke.frustumCulled=false;smoke.visible=false;smoke.name='Crematorium smoke';
  smoke.raycast=()=>{};
  root.add(smoke);
  return (dt,camera,player,night)=>{
    const near=!night&&(player.x-x)**2+(player.z-z)**2<RANGE**2;
    strength.value=Math.max(0,Math.min(1,strength.value+(near?dt:-dt)/2.5));
    smoke.visible=strength.value>0;
    if(smoke.visible)time.value+=dt;
    // The camera counts too, for the walking view.
    const eye=camera.position;
    audio?.setFurnace(near&&(inside(player.x,player.z,carPark)||eye.y<y&&inside(eye.x,eye.z,carPark)));
  };
}
