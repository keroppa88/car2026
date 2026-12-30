import * as T from '../lib/three.module.js';
import { VOX } from './vox.js';

const scale=1.76/65;
const number=i=>String(i).padStart(2,'0');
const sequence=(name,n)=>Array.from({length:n},(_,i)=>name+'_'+number(i+1));
const walk=sequence('walk',12);
const coffee=sequence('coffee',10), smoke=sequence('smoke',10);
// pack 01–22 includes taking a cigarette and putting the pack away.
const actions={
  r:{intro:sequence('open',10),loop:coffee,rest:'coffee_01'},
  t:{intro:[...sequence('pack',22),...sequence('light',10)],loop:[...smoke,...smoke,...smoke.slice(0,7)],rest:'smoke_07'}
};

export function walkingMode(scene,city,player,audio,{maxZoom=28,wide=false}={}){
  let effects;
  const samples=new Map();
  const loading=new Set();
  async function preload(kind){
    if(samples.has(kind)||loading.has(kind))return;
    loading.add(kind);
    try{
      const res=await fetch('sound/wak-'+kind+'.mp3');
      if(!res.ok)throw Error(res.status);
      const clip=await audio.decodeEffect(await res.arrayBuffer());
      for(let ch=0;ch<clip.numberOfChannels;ch++){
        const data=clip.getChannelData(ch);
        if(kind==='can')for(let i=0;i<data.length;i++)data[i]*=.46;
      }
      samples.set(kind,clip);
    }catch(err){console.warn('Walking sound unavailable',kind,err)}
    finally{loading.delete(kind)}
  }
  function play(kind){
    if(kind==='can'||kind==='lighter'){
      if(samples.has(kind))audio.playEffect(()=>samples.get(kind),kind==='lighter'?.11:0);
      return;
    }
    const variant=kind+Math.floor(Math.random()*4);
    audio.playEffect(ctx=>{
      if(!samples.has(variant))samples.set(variant,shoeStep(ctx));
      return samples.get(variant);
    });
  }
  const actor=new T.Group(), frames=new Map(), held=new Set();
  const material=new T.MeshLambertMaterial({vertexColors:true});
  actor.visible=false;
  scene.add(actor);
  let zoom=3.45;
  let orbit=0,pitch=0,firstPerson=false;
  // Resting elevation of the follow camera, and its centre's offset from the walker.
  const REST=.17,TOP=Math.PI/2-.02-REST;
  let panX=0,panZ=0;
  const smooth=(a,b,v)=>T.MathUtils.smoothstep(v,a,b);
  let yaw=0,action='',elapsed=0,stride=0,current=null,timeout;
  const help=document.getElementById('help');
  help.lastElementChild.insertAdjacentHTML('beforebegin','<div><b>H</b>車を降りる</div>');
  const driving=help.innerHTML;
  const music=Array.from(help.children).find(el=>el.textContent==='音楽');
  const walking='<div class="help-head">操作</div>'+
    [['W/S/A/D・矢印ボタン','移動'],['Shift＋移動','早歩き'],['マウス','視点移動'],['右ドラッグ','カメラの平行移動'],['ダブルクリック','平行移動を戻す'],['V','視点切り替え'],['R','缶コーヒーを飲む'],['T','タバコを吸う'],['G','操作案内の表示切替'],['H','乗車']]
    .map(([key,label])=>'<div><b>'+key+'</b>'+label+'</div>').join('')+
    Array.from(help.children).slice(Array.from(help.children).indexOf(music),-2).map(el=>el.outerHTML).join('')+
    help.lastElementChild.outerHTML;




  const notice=document.createElement('div');
  notice.style.cssText='position:fixed;bottom:13%;left:50%;transform:translateX(-50%);background:#101820cc;color:white;padding:8px 15px;border-radius:6px;z-index:15;pointer-events:none;display:none';
  const style=document.createElement('style');
  style.textContent='body.on-foot #meter,body.on-foot #mirror-frame{display:none!important}';
  document.body.append(style,notice);
  function tell(text){
    clearTimeout(timeout);
    notice.textContent=text;
    notice.style.display=text?'block':'none';
    timeout=setTimeout(()=>notice.style.display='none',2200);
  }
  async function load(key){
    const res=await fetch('vox/android/android_'+key+'.vox');
    if(!res.ok)throw Error(key+' '+res.status);
    const data=VOX.parse(await res.arrayBuffer());
    const mesh=VOX.buildMesh(data,{scale,material});
    // Keep the rig origin fixed even when a hand or a foot extends the bounds.
    const v=data.models[0].voxels;
    let x0=255,x1=0,y0=255,y1=0;
    for(let i=0;i<v.length;i+=4){
      x0=Math.min(x0,v[i]);x1=Math.max(x1,v[i]);
      y0=Math.min(y0,v[i+1]);y1=Math.max(y1,v[i+1]);
    }
    mesh.position.set(((x0+x1)/2-15.5)*scale,0,(29.5-(y0+y1)/2)*scale);
    mesh.castShadow=mesh.receiveShadow=false;
    mesh.renderOrder=1;   // 道の白線より後に描く
    mesh.name=key;
    if(/^(smoke_|light_(06|07|08|09|10))/.test(key)){
      // The two brightest inhalation frames use a different palette index.
      let tip=[16,19,55];
      for(let i=0;i<v.length;i+=4)if(v[i+3]===5){tip=[v[i],v[i+1],v[i+2]];break}
      mesh.userData.tip=[(tip[0]-15.5)*scale,(tip[2]+.5)*scale,(29.5-tip[1])*scale];
    }
    return mesh;
  }
  const pending=new Set();
  function request(key){
    if(frames.has(key)||pending.has(key))return;
    pending.add(key);
    load(key).then(mesh=>frames.set(key,mesh)).catch(err=>{
      console.warn(err);
      if(actor.visible){action='';tell('動作の読み込みに失敗しました');}
    }).finally(()=>pending.delete(key));
  }
  // Hold the last pose until the next file arrives. Never attach an
  // asynchronous result directly, since the action may have been cancelled.
  function show(key){
    if(!frames.has(key)){request(key);return false}
    const next=frames.get(key);
    if(current!==next){
      if(current)actor.remove(current);
      current=next;actor.add(next);
    }
    return true;
  }
  // Only the ten base poses are present in the repository. Animate the
  // neck on a copy of the resting frame for the 25 remaining time slots.
  function restPose(key,slot){
    const source=frames.get(key),id=key+'-rest';
    if(!source){request(key);return false}
    if(!frames.has(id)){
      const copy=source.clone();
      copy.geometry=source.geometry.clone();
      copy.name=id;
      frames.set(id,copy);
    }
    show(id);
    if(current.userData.slot===slot)return true;
    current.userData.slot=slot;
    const theta=Math.sin(Math.PI*slot/24)**2;
    const rotation=new T.Matrix4();
    if(action==='r')rotation.makeRotationY(-.32*theta);
    else{
      current.userData.tilt=.19*theta;
      rotation.makeRotationX(-current.userData.tilt);
    }
    const src=source.geometry.attributes,dst=current.geometry.attributes;
    const v=new T.Vector3(),pivot=new T.Vector3(0,51*scale,0).sub(source.position);
    for(let i=0;i<src.position.count;i++){
      v.fromBufferAttribute(src.position,i);
      if(v.y<51*scale)continue;
      v.sub(pivot).applyMatrix4(rotation).add(pivot);
      dst.position.setXYZ(i,v.x,v.y,v.z);
      v.fromBufferAttribute(src.normal,i).applyMatrix4(rotation);
      dst.normal.setXYZ(i,v.x,v.y,v.z);
    }
    dst.position.needsUpdate=dst.normal.needsUpdate=true;
    return true;
  }
  const pos=actor.position;
  function free(x,z){
    const a=x-player.pos.x,b=z-player.pos.z,s=Math.sin(player.heading),c=Math.cos(player.heading);
    return (Math.abs(a*c-b*s)>player.radius+.24||Math.abs(a*s+b*c)>2.75)
      && !city.isBlocked(x,z,.25);
  }
  function toggle(){
    const p=player.pos;
    if(actor.visible){
      if(Math.hypot(pos.x-p.x,pos.z-p.z)>3.8||Math.abs(pos.y-p.y)>1.7){
        tell('車の近くで H キーを押してください');return false;
      }
      city.setBlockFrom(p.x,p.z);
    }else{
      if(player.vel.length()>.06){tell('停車してから降車してください');return false}
      yaw=player.heading;orbit=pitch=panX=panZ=0;firstPerson=false;
      const s=Math.sin(yaw),c=Math.cos(yaw);
      const side=Math.max(1.65,player.radius+.62);
      const exit=[[-side,0],[side,0],[-side,-1],[side,-1],[0,-3.1]]
        .map(([r,f])=>[p.x+c*r+s*f,p.z-s*r+c*f])
        .find(([x,z])=>free(x,z)&&Math.abs(city.heightAt(x,z)-p.y)<1.6);
      if(!exit){tell('降りるスペースがありません');return false}
      pos.set(exit[0],city.heightAt(...exit),exit[1]);
      actor.rotation.y=yaw;
      player.vel.set(0,0,0);
      zoom=3.45;
      preload('can');preload('lighter');
      show('stand');
      walk.slice(0,3).forEach(request);
    }
    effects?.clear();
    actor.visible=!actor.visible;
    held.clear();action='';stride=elapsed=0;
    document.body.classList.toggle('on-foot',actor.visible);
    help.innerHTML=actor.visible?walking:driving;
    tell('');
    return true;
  }
  function key(k,shift=false){
    if(shift||k==='shift')held.add('shift');
    if(k==='v'){
      // Recenter an orbit first. From behind, toggle the eye-level view.
      if(firstPerson || (Math.abs(orbit)<.01 && Math.abs(pitch)<.01 && Math.hypot(panX,panZ)<.01))firstPerson=!firstPerson;
      orbit=pitch=panX=panZ=0;
      zoom=Math.min(zoom,18);
      return;
    }
    if(k==='r'||k==='t'){
      action=action===k?'':k;elapsed=0;
      stride=0;
      if(action)preload(action==='r'?'can':'lighter');
      if(action)actions[action].intro.slice(0,3).forEach(request);
    }else if(['a','w','d','s','arrowup','arrowdown','arrowleft','arrowright'].includes(k))held.add(k);
  }
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>held.clear());
  function update(dt,camera,animationDt=dt){
    const f=Number(held.has('w')||held.has('arrowup'))-Number(held.has('s')||held.has('arrowdown'));
    const l=Number(held.has('a')||held.has('arrowleft'))-Number(held.has('d')||held.has('arrowright'));
    yaw+=l*dt*2.15;
    actor.rotation.y=yaw;
    if(f&&dt){
      action='';
      const pace=held.has('shift')?1.6:1;
      const d=dt*1.58*f*pace;
      const dx=Math.sin(yaw)*d,dz=Math.cos(yaw)*d;
      city.setBlockFrom(pos.x,pos.z);
      let moved=false;
      for(const [x,z] of [[pos.x+dx,pos.z+dz],[pos.x+dx,pos.z],[pos.x,pos.z+dz]]){
        const y=city.heightAt(x,z);
        if(free(x,z)&&Math.abs(y-pos.y)<.28){pos.set(x,y,z);moved=true;break}
      }
      const i=Math.floor(stride)%walk.length;
      if(moved&&show(walk[i])){
        const next=stride+dt*12*pace;
        for(const step of [1,7]){
          if(stride<step&&next>=step)play(step===1?'left':'right');
        }
        stride=next%walk.length;
      }else if(!moved){show('stand');stride=0}
      request(walk[(i+1)%12]);request(walk[(i+2)%12]);
    }else if(action){
      const {intro,loop,rest}=actions[action];
      const t=elapsed-intro.length*.14;
      const seq=t<0?intro:loop;
      const tick=Math.floor(t/.2);
      // Finish the last puff with the hand down, then raise it after the pause.
      const phase=tick%(loop.length+25+(action==='t'?3:0));
      const i=t<0?Math.min(intro.length-1,Math.floor(elapsed/.14)):phase;
      if(i<seq.length){
        if(show(seq[i])&&animationDt>0){
          const cue=(action==='r'?4:22+5)*.14;
          if(elapsed<cue&&elapsed+animationDt>=cue)play(action==='r'?'can':'lighter');
          elapsed+=animationDt;
        }
        for(let j=1;j<=3;j++)request(seq[i+j]||loop[0]);
      }else if(i>=loop.length+25){
        const j=7+i-loop.length-25;
        if(show(smoke[j]))elapsed+=animationDt;
      }else if(restPose(rest,i-loop.length))elapsed+=animationDt;
    }else if(dt){show('stand');stride=0}
    if(current)current.visible=!firstPerson;
    if(action==='t'&&current?.userData.tip){
      effects??=smokingEffects(scene,actor);
      effects.update(current,animationDt,firstPerson);
    }else effects?.clear();
    const s=Math.sin(yaw+orbit),c=Math.cos(yaw+orbit);
    if(firstPerson){
      camera.position.set(pos.x,pos.y+1.59,pos.z);
      camera.lookAt(pos.x+s,camera.position.y-Math.tan(pitch),pos.z+c);
      return;
    }
    const rise=REST+pitch,full=zoom*Math.cos(rise),x=pos.x+panX,z=pos.z+panZ;
    // Low and close behind the walker, stop at walls. Raised, pulled back or
    // moved aside, the camera travels freely like the one behind the car.
    const freedom=Math.max(smooth(.4,.7,rise),smooth(9,16,zoom),smooth(0,2,Math.hypot(panX,panZ)));
    let distance=full;
    if(freedom<1)for(let d=.55;d<full;d+=.22){
      if(city.isBlocked(x-s*d,z-c*d,.12)){distance=Math.max(.55,d-.2);distance+=(full-distance)*freedom;break}
    }
    const height=freedom<1?distance*Math.tan(rise)*(1-freedom)+zoom*Math.sin(rise)*freedom:zoom*Math.sin(rise);
    camera.position.set(x-s*distance,pos.y+1.05+height,z-c*distance);
    camera.position.y=Math.max(camera.position.y,city.heightAt(camera.position.x,camera.position.z)+.45);
    camera.lookAt(x,pos.y+1.02,z);
    if(wide){
      const far=Math.max(3200,zoom*3+800,zoom>80?18000:0);
      if(Math.abs(camera.far-far)>1){camera.far=far;camera.updateProjectionMatrix()}
    }
  }
  return {get active(){return actor.visible},toggle,key,update,clear:()=>held.clear(),
    zoomBy(delta){
      if(!firstPerson)zoom=T.MathUtils.clamp(zoom*Math.exp(delta*.0015),1.25,maxZoom);
    },
    look(dx,dy){
      orbit=T.MathUtils.euclideanModulo(orbit-dx*.005+Math.PI,2*Math.PI)-Math.PI;
      pitch=T.MathUtils.clamp(pitch+dy*.004,firstPerson?-1.25:-.30,firstPerson?1.25:TOP);
    },
    // Slide the centre over the ground, faster from further away.
    pan(dx,dy){
      if(firstPerson)return;
      const k=Math.max(.01,zoom*.0044),s=Math.sin(yaw+orbit),c=Math.cos(yaw+orbit);
      panX+=(dx*c+dy*s)*k;panZ+=(-dx*s+dy*c)*k;
    },
    recentre(){panX=panZ=0},
    get position(){return pos}};
}

// Rubber sole: a soft heel landing, followed by the weight rolling forward.
// All noise passes through four low-pass stages, with no direct click layer.
function shoeStep(ctx){
  const rate=ctx.sampleRate;
  const buffer=ctx.createBuffer(1,Math.ceil(rate*.26),rate);
  const out=buffer.getChannelData(0);
  const roll=.047+Math.random()*.025;
  const alpha=hz=>1-Math.exp(-2*Math.PI*hz/rate);
  const soft=alpha(340+Math.random()*65),sole=alpha(680+Math.random()*90);
  const rumble=alpha(62);
  let a=0,b=0,c=0,d=0,e=0,f=0,low=0,peak=0;
  for(let i=0;i<out.length;i++){
    const t=i/rate,u=Math.max(0,t-roll);
    a+=sole*(Math.random()*2-1-a);
    b+=sole*(a-b);
    c+=sole*(b-c);
    d+=sole*(c-d);
    e+=soft*(d-e);
    f+=soft*(e-f);
    low+=rumble*(f-low);
    const heel=(1-Math.exp(-t/.008))**2*Math.exp(-t/.031);
    const toe=(1-Math.exp(-u/.012))**2*Math.exp(-u/.033);
    const fade=Math.min(1,(out.length-1-i)/(.025*rate));
    out[i]=((f-low)*heel+(.46*(f-low)+.12*(d-low))*toe)*fade;
    peak=Math.max(peak,Math.abs(out[i]));
  }
  const gain=(.13+Math.random()*.024)/Math.max(.001,peak);
  for(let i=0;i<out.length;i++)out[i]*=gain;
  return buffer;
}

// One small point cloud, allocated only after the first cigarette is lit.
function smokingEffects(scene,actor){
  const ember=new T.Mesh(new T.BoxGeometry(scale*1.08,scale*1.08,scale*1.08),
    new T.MeshBasicMaterial({color:0xff3615,toneMapped:false}));
  ember.name='Cigarette tip';
  actor.add(ember);
  const count=28,g=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(count*3),3);
  const cloud=new T.BufferAttribute(new Float32Array(count*2),2);
  g.setAttribute('position',position);
  g.setAttribute('cloud',cloud);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{pixels:{value:450}},
    vertexShader:`
      attribute vec2 cloud;
      varying float opacity;
      uniform float pixels;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(cloud.x*pixels*projectionMatrix[1][1]/max(.1,-p.z),1.,240.);
        opacity=cloud.y;
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float a=max(0.,1.-dot(q,q));
        gl_FragColor=vec4(.84,.87,.9,a*a*opacity);
        #include <encodings_fragment>
      }`
  });
  const mist=new T.Points(g,mat);
  mist.name='Exhaled smoke';
  mist.frustumCulled=false;
  const size=new T.Vector2();
  mist.onBeforeRender=renderer=>{mat.uniforms.pixels.value=renderer.getDrawingBufferSize(size).y*.5};
  scene.add(mist);
  const particles=[];
  let delay=0;
  function clear(){
    particles.length=0;delay=0;
    mist.visible=ember.visible=false;
  }
  clear();
  function update(frame,dt,eye){
    const tip=frame?.userData.tip;
    if(!tip){clear();return}
    const inhale=/^smoke_0[123]$/.test(frame.name);
    ember.position.fromArray(tip);
    ember.visible=!eye;
    ember.material.color.setHex(inhale?0xff6a23:0xed260e);
    // One breath at the crest of the head lift after all three puffs.
    const {slot,tilt}=frame.userData;
    const exhale=frame.name===actions.t.rest+'-rest' && slot>=10 && slot<15;
    if(!exhale)delay=0;
    else if(dt>0){
      // Follow the mouth around the same neck pivot as the resting mesh.
      const reach=.16*Math.cos(tilt)-4.5*scale*Math.sin(tilt);
      const height=51*scale+4.5*scale*Math.cos(tilt)+.16*Math.sin(tilt);
      delay-=dt;
      while(delay<=0&&particles.length<count){
        const speed=.78+Math.random()*.25,angle=actor.rotation.y+(Math.random()-.5)*.26;
        const dx=Math.sin(angle),dz=Math.cos(angle);
        particles.push({x:actor.position.x+dx*reach,y:actor.position.y+height,
          z:actor.position.z+dz*reach,dy:speed*Math.sin(tilt),dx:dx*speed,dz:dz*speed,age:0,life:1.25+Math.random()*.38});
        delay+=.078;
      }
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];
      p.age+=dt;
      if(p.age>=p.life){particles.splice(i,1);continue}
      const t=p.age;
      p.x+=dt*(p.dx*Math.exp(-1.7*t)+.09*Math.sin(7*t));
      p.z+=dt*p.dz*Math.exp(-1.7*t);
      p.y+=dt*(p.dy*Math.exp(-1.7*t)+.06+.55*t);
    }
    particles.forEach((p,i)=>{
      const f=p.age/p.life;
      position.setXYZ(i,p.x,p.y,p.z);
      cloud.setXY(i,.075+.64*f,Math.min(1,f*14)*(1-f)**1.6*(eye?.16:.4));
    });
    position.needsUpdate=cloud.needsUpdate=true;
    g.setDrawRange(0,particles.length);
    mist.visible=particles.length>0;
  }
  return {update,clear};
}
