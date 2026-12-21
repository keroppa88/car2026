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

export function walkingMode(scene,city,player){
  const actor=new T.Group(), frames=new Map(), held=new Set();
  const material=new T.MeshLambertMaterial({vertexColors:true});
  actor.visible=false;
  scene.add(actor);
  let orbit=0,pitch=0,firstPerson=false;
  let yaw=0,action='',elapsed=0,stride=0,current=null,timeout;
  const help=document.getElementById('help');
  const music=Array.from(help.children).find(el=>el.querySelector('b')?.textContent==='I/O');
  if(music)music.firstElementChild.textContent='Shift+I/O';
  help.children[0].insertAdjacentHTML('afterend','<div><b>I</b>停車中に降車</div>');
  const panel=document.createElement('div');
  panel.className='panel';
  panel.style.cssText='position:fixed;left:16px;bottom:16px;font-size:13px;line-height:1.9;pointer-events:none;display:none';
  panel.innerHTML='<strong>降車モード</strong><br>マウスドラッグ　見回す<br>V　背後に戻す / 主観切替<br>A / D　左旋回 / 右旋回<br>W / S　前進 / 後退<br>R　缶コーヒーを飲む / やめる<br>T　タバコを吸う / やめる<br>I　車のそばで乗車';
  const notice=document.createElement('div');
  notice.style.cssText='position:fixed;bottom:13%;left:50%;transform:translateX(-50%);background:#101820cc;color:white;padding:8px 15px;border-radius:6px;z-index:15;pointer-events:none;display:none';
  const style=document.createElement('style');
  style.textContent='body.on-foot #help,body.on-foot #meter,body.on-foot #mirror-frame{display:none!important}';
  document.body.append(style,panel,notice);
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
    mesh.name=key;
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
    else rotation.makeRotationX(-.19*theta);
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
        tell('車の近くで I キーを押してください');return false;
      }
      city.setBlockFrom(p.x,p.z);
    }else{
      if(player.vel.length()>.06){tell('停車してから降車してください');return false}
      yaw=player.heading;orbit=pitch=0;firstPerson=false;
      const s=Math.sin(yaw),c=Math.cos(yaw);
      const side=Math.max(1.65,player.radius+.62);
      const exit=[[-side,0],[side,0],[-side,-1],[side,-1],[0,-3.1]]
        .map(([r,f])=>[p.x+c*r+s*f,p.z-s*r+c*f])
        .find(([x,z])=>free(x,z)&&Math.abs(city.heightAt(x,z)-p.y)<1.6);
      if(!exit){tell('降りるスペースがありません');return false}
      pos.set(exit[0],city.heightAt(...exit),exit[1]);
      actor.rotation.y=yaw;
      player.vel.set(0,0,0);
      show('stand');
      walk.slice(0,3).forEach(request);
    }
    actor.visible=!actor.visible;
    held.clear();action='';stride=elapsed=0;
    document.body.classList.toggle('on-foot',actor.visible);
    panel.style.display=actor.visible?'block':'none';
    tell('');
    return true;
  }
  function key(k){
    if(k==='v'){
      // Recenter an orbit first. From behind, toggle the eye-level view.
      if(firstPerson || (Math.abs(orbit)<.01 && Math.abs(pitch)<.01))firstPerson=!firstPerson;
      orbit=pitch=0;
      return;
    }
    if(k==='r'||k==='t'){
      action=action===k?'':k;elapsed=0;
      if(action)actions[action].intro.slice(0,3).forEach(request);
    }else if(['a','w','d','s'].includes(k))held.add(k);
  }
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>held.clear());
  function update(dt,camera,animationDt=dt){
    const f=Number(held.has('w'))-Number(held.has('s'));
    const l=Number(held.has('a'))-Number(held.has('d'));
    yaw+=l*dt*2.15;
    actor.rotation.y=yaw;
    if(f&&dt){
      action='';
      const d=dt*1.58*f;
      const dx=Math.sin(yaw)*d,dz=Math.cos(yaw)*d;
      city.setBlockFrom(pos.x,pos.z);
      for(const [x,z] of [[pos.x+dx,pos.z+dz],[pos.x+dx,pos.z],[pos.x,pos.z+dz]]){
        const y=city.heightAt(x,z);
        if(free(x,z)&&Math.abs(y-pos.y)<.28){pos.set(x,y,z);break}
      }
      const i=Math.floor(stride)%walk.length;
      if(show(walk[i]))stride+=dt*12;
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
        if(show(seq[i]))elapsed+=animationDt;
        for(let j=1;j<=3;j++)request(seq[i+j]||loop[0]);
      }else if(i>=loop.length+25){
        const j=7+i-loop.length-25;
        if(show(smoke[j]))elapsed+=animationDt;
      }else if(restPose(rest,i-loop.length))elapsed+=animationDt;
    }else if(dt){show('stand');stride=0}
    if(current)current.visible=!firstPerson;
    const s=Math.sin(yaw+orbit),c=Math.cos(yaw+orbit);
    if(firstPerson){
      camera.position.set(pos.x,pos.y+1.59,pos.z);
      camera.lookAt(pos.x+s,camera.position.y-Math.tan(pitch),pos.z+c);
      return;
    }
    let distance=3.45*Math.cos(.17+pitch);
    for(let d=.55;d<distance;d+=.22){
      if(city.isBlocked(pos.x-s*d,pos.z-c*d,.12)){distance=Math.max(.55,d-.2);break}
    }
    camera.position.set(pos.x-s*distance,pos.y+1.05+3.45*Math.sin(.17+pitch),pos.z-c*distance);
    camera.position.y=Math.max(camera.position.y,city.heightAt(camera.position.x,camera.position.z)+.45);
    camera.lookAt(pos.x,pos.y+1.02,pos.z);
  }
  return {get active(){return actor.visible},toggle,key,update,clear:()=>held.clear(),
    look(dx,dy){
      orbit=T.MathUtils.euclideanModulo(orbit-dx*.005+Math.PI,2*Math.PI)-Math.PI;
      pitch=T.MathUtils.clamp(pitch+dy*.004,firstPerson?-1.25:-.30,firstPerson?1.25:.98);
    }};
}
