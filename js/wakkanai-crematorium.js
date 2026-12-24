// Daytime activity at the crematorium: grey smoke that rises from the tall flue,
// spreads and thins out downwind, and the roar of the furnace in the car park.
import * as T from '../lib/three.module.js';

const RANGE=200,PUFFS=44,LIFE=13;
const carPark=[[-493,3243.75],[-468.5,3206],[-421.25,3239],[-445.25,3275.25]];

function puffTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const blob=(x,y,r,a)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  };
  blob(32,32,30,.7);blob(22,27,17,.45);blob(42,25,16,.4);blob(37,42,18,.45);
  return new T.CanvasTexture(canvas);
}

export function crematoriumActivity(root,[x,y,z],inside,audio){
  const time={value:0},strength={value:0};
  const geo=new T.PlaneGeometry(1,1);
  geo.setAttribute('phase',new T.InstancedBufferAttribute(Float32Array.from({length:PUFFS},(_,i)=>i/PUFFS),1));
  const material=new T.MeshBasicMaterial({color:0x4b4b50,map:puffTexture(),transparent:true,depthWrite:false});
  // Each puff leaves the flue, swells, leans downwind and thins out.
  material.onBeforeCompile=shader=>{
    shader.uniforms.smokeTime=time;shader.uniforms.smokeStrength=strength;
    shader.vertexShader='attribute float phase; uniform float smokeTime,smokeStrength; varying float smokeAlpha;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
        float turn=smokeTime/${LIFE.toFixed(1)}+phase,age=fract(turn);
        float seed=fract(sin(phase*91.7+floor(turn)*12.9898)*43758.5453),other=fract(seed*17.3);
        float size=2.3+13.*pow(age,.85);
        vec3 centre=vec3(modelMatrix[3])+vec3(
          19.*pow(age,1.4)+(seed-.5)*7.*age,24.*pow(age,.8)+(other-.5)*4.*age,6.*pow(age,1.4)+(other-.5)*7.*age);
        vec4 mvPosition=viewMatrix*vec4(centre,1.);
        float spin=seed*6.283+age*(other-.5)*2.;
        mvPosition.xy+=size*mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*position.xy;
        gl_Position=projectionMatrix*mvPosition;
        smokeAlpha=smokeStrength*smoothstep(0.,.03,age)*pow(1.-age,1.3)*.5;`);
    shader.fragmentShader='varying float smokeAlpha;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a*=smokeAlpha;');
  };
  const smoke=new T.InstancedMesh(geo,material,PUFFS),unit=new T.Matrix4();
  for(let i=0;i<PUFFS;i++)smoke.setMatrixAt(i,unit);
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
