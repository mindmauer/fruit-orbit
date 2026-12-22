import * as T from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { fillBasket, makeBasket } from './models.js';

const viewport=document.querySelector('#viewport');
const stage=document.querySelector('#stage');
const poster=document.querySelector('#poster');
const button=document.querySelector('#toggle');
const action=document.querySelector('#action');
const gesture=document.querySelector('#gesture');
const mode=document.querySelector('#mode');
const label=document.querySelector('#object-label');
const zoom=document.querySelector('#zoom');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const TAU=Math.PI*2;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const LERP=T.MathUtils.lerp;
let expanded=false;

function refreshButton() {
  button.setAttribute('aria-pressed',String(expanded));
  action.textContent=expanded?'Собрать корзину':'Открыть корзину';
}

function toggleFallback() {
  expanded=!expanded;
  poster.src=expanded?'./media/burst.webp':'./media/basket.webp';
  poster.alt=expanded?'Часть фруктов разлетелась вокруг плетёной корзины':'Белая плетёная корзина с фруктами и фиолетовым бантом';
  refreshButton();
}

function useFallback() {
  mode.textContent='Фотопревью';
  gesture.textContent='На этом устройстве доступно фотопревью.';
  zoom.hidden=true;
  viewport.hidden=true;
  poster.hidden=false;
  button.addEventListener('click',toggleFallback);
}

function setupOrbit() {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=1.06;
  renderer.setClearColor(0x100b1d,0);
  viewport.append(renderer.domElement);
  viewport.tabIndex=0;
  viewport.setAttribute('role','region');
  renderer.domElement.setAttribute('aria-hidden','true');

  const scene=new T.Scene();
  scene.add(new T.HemisphereLight(0xfff1dc,0x977fa9,1.18));
  const light=new T.DirectionalLight(0xffead6,2.85);
  light.position.set(-3.5,4.4,4.0);
  scene.add(light);
  const rim=new T.DirectionalLight(0xc19eff,1.75);
  rim.position.set(3,2.9,-4.8);
  scene.add(rim);
  const fill=new T.DirectionalLight(0xffc7aa,.57);
  fill.position.set(-.2,-3,1);
  scene.add(fill);

  const camera=new T.PerspectiveCamera(34,1,.05,55);
  const focus=V(0,.24,0);
  const viewDirection=V(.21,.21,1).normalize();
  camera.position.copy(focus).addScaledVector(viewDirection,5.65);
  const controls=new OrbitControls(camera,viewport);
  controls.target.copy(focus);
  controls.enableDamping=true;
  controls.dampingFactor=.10;
  controls.enablePan=false;
  controls.rotateSpeed=.53;
  controls.zoomSpeed=.60;
  controls.minDistance=2.55;
  controls.maxDistance=16;
  controls.minPolarAngle=.06;
  controls.maxPolarAngle=Math.PI-.06;
  controls.update();

  const basket=makeBasket();
  const {retained,orbitFruit}=fillBasket();
  basket.add(...retained);
  scene.add(basket,...orbitFruit.map(fruit=>fruit.mesh));

  const planes=[
    {radius:2.12,y:.26,tilt:.23,speed:.43,z:1},
    {radius:2.54,y:.33,tilt:-.52,speed:-.29,z:1},
    {radius:2.89,y:.37,tilt:.76,speed:.24,z:1},
  ];
  function orbitPoint(lane,angle) {
    const {radius,y,tilt}=planes[lane];
    const x=radius*Math.cos(angle), z=radius*Math.sin(angle);
    return V(x*Math.cos(tilt),y+x*Math.sin(tilt),z);
  }
  const ringMaterials=[];
  for(let lane=0;lane<planes.length;lane++){
    const points=Array.from({length:128},(_,i)=>orbitPoint(lane,i/128*TAU));
    const ring=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
      new T.LineBasicMaterial({color:[0xffc690,0xd8abff,0xecb1de][lane],opacity:0,transparent:true,depthWrite:false}));
    ringMaterials.push(ring.material);
    scene.add(ring);
  }

  const sparkCount=122;
  const sparkDirections=Array.from({length:sparkCount},(_,i)=>{
    const vertical=1-2*(i+.5)/sparkCount;
    const radius=Math.sqrt(1-vertical*vertical);
    const a=i*2.399963;
    return V(radius*Math.cos(a),vertical,radius*Math.sin(a));
  });
  const sparkPositions=new Float32Array(sparkCount*3);
  const sparkColors=new Float32Array(sparkCount*3);
  for(let i=0;i<sparkCount;i++) new T.Color([0xffd191,0xf08cfa,0xfffcdd][i%3]).toArray(sparkColors,i*3);
  const sparkGeometry=new T.BufferGeometry();
  sparkGeometry.setAttribute('position',new T.BufferAttribute(sparkPositions,3));
  sparkGeometry.setAttribute('color',new T.BufferAttribute(sparkColors,3));
  const sparkMat=new T.ShaderMaterial({
    uniforms:{uOpacity:{value:0},uScale:{value:1}},
    vertexShader:`uniform float uScale; varying vec3 tint; attribute vec3 color;
      void main(){tint=color;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(uScale*21./-p.z,1.4,8.);}`,
    fragmentShader:`uniform float uOpacity; varying vec3 tint;
      void main(){vec2 uv=gl_PointCoord-.5;float d=length(uv)*2.;
      float alpha=pow(max(0.,1.-d),2.1);gl_FragColor=vec4(tint,alpha*uOpacity);}`,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  });
  const sparks=new T.Points(sparkGeometry,sparkMat);
  sparks.frustumCulled=false;
  scene.add(sparks);
  const pulse=new T.Mesh(new T.TorusGeometry(1,.014,6,80),
    new T.MeshBasicMaterial({color:0xffce9e,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
  pulse.rotation.x=Math.PI/2.6;
  pulse.position.y=.1;
  scene.add(pulse);

  function framing(open) {
    const wide=Math.max(.59,Math.min(camera.aspect,1.5));
    return open ? Math.max(9.1,8.6/wide) : Math.max(5.50,4.45/wide);
  }

  function resize() {
    const width=stage.clientWidth, height=stage.clientHeight;
    if(!width||!height) return;
    const oldFrame=framing(expanded);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    const delta=framing(expanded)-oldFrame;
    const offset=camera.position.clone().sub(controls.target);
    const distance=T.MathUtils.clamp(offset.length()+delta,2.55,15.9);
    camera.position.copy(controls.target).addScaledVector(offset.normalize(),distance);
    controls.update();
  }
  // Size immediately so the first photo replacement is properly framed.
  camera.aspect=stage.clientWidth/stage.clientHeight;
  camera.position.copy(focus).addScaledVector(viewDirection,framing(false));
  resize();
  new ResizeObserver(resize).observe(stage);

  let last=performance.now();
  let lastInteraction=-Infinity;
  let interacting=false;
  let phase=0;
  let transition=null;
  let visibleOrbits=0;
  let labelTimer;
  let frontPhoto=true;
  const orbitHint='Свайп или прокрутка вращают корзину';
  function showPhoto(show) {
    frontPhoto=show;
    stage.classList.toggle('photo-front',show);
  }
  const startPosition=V(0,0,0);
  const distanceVector=V(0,0,0);
  const idle=ms=>!interacting&&ms-lastInteraction>1250;
  controls.addEventListener('start',()=>{interacting=true;lastInteraction=performance.now();});
  controls.addEventListener('end',()=>{interacting=false;lastInteraction=performance.now();});

  function toggle() {
    expanded=!expanded;
    showPhoto(false);
    clearTimeout(labelTimer);
    label.hidden=true;
    refreshButton();
    gesture.textContent=expanded?'Свайп или прокрутка вращают сцену · Нажмите на фрукт':orbitHint;
    transition={at:performance.now(),duration:reduced.matches?1:expanded?955:765,
      from:orbitFruit.map(f=>({p:f.mesh.position.clone(),q:f.mesh.quaternion.clone()})),
      retained:retained.map(f=>f.scale.x),camera:camera.position.distanceTo(controls.target),alpha:visibleOrbits};
    lastInteraction=performance.now();
  }
  button.addEventListener('click',toggle);

  function render(ms) {
    const dt=Math.min((ms-last)/1000,.035);
    last=ms;
    if(expanded&&idle(ms)&&!reduced.matches) phase+=dt;
    const progress=transition?Math.min(1,(ms-transition.at)/transition.duration):1;
    const ease=expanded?1-(1-progress)**3:progress*progress*(3-2*progress);
    visibleOrbits=transition?LERP(transition.alpha,expanded?1:0,ease):Number(expanded);
    ringMaterials.forEach((material,i)=>{ material.opacity=visibleOrbits*[.23,.24,.17][i]; });

    for(const fruit of orbitFruit){
      const destination=expanded?orbitPoint(fruit.lane,fruit.phase+phase*planes[fruit.lane].speed):fruit.base;
      const origin=transition?.from[fruit.index];
      if(origin){
        fruit.mesh.position.copy(origin.p).lerp(destination,ease);
        const arc=expanded&&!reduced.matches?Math.sin(progress*Math.PI):0;
        fruit.mesh.position.y+=arc*(.18+.065*fruit.index);
        const target=new T.Quaternion().setFromEuler(new T.Euler(expanded?.32:0,expanded?fruit.phase:0,expanded?.28:0));
        fruit.mesh.quaternion.copy(origin.q).slerp(target,ease);
      }else{
        fruit.mesh.position.copy(destination);
        if(expanded&&!reduced.matches&&idle(ms)){
          fruit.mesh.rotation.y+=dt*(.24+fruit.index*.045);
          fruit.mesh.rotation.x+=dt*.11;
        }
      }
    }
    // Secondary fruits settle in the wicker bowl throughout both states.
    retained.forEach((fruit,index)=>{
      const restScale=fruit.userData.restScale??=fruit.scale.x;
      fruit.scale.setScalar(transition?LERP(transition.retained[index],restScale*(expanded?1.04:1),ease):restScale*(expanded?1.04:1));
    });

    if(transition&&!interacting){
      distanceVector.copy(camera.position).sub(controls.target).normalize();
      camera.position.copy(controls.target).addScaledVector(distanceVector,LERP(transition.camera,framing(expanded),ease));
    }
    if(transition&&expanded&&!reduced.matches){
      const age=(ms-transition.at)/1000;
      sparks.visible=age<1.03;
      sparkMat.uniforms.uOpacity.value=Math.max(0,(1-age/1.03)*1.25);
      for(let i=0;i<sparkCount;i++){
        const d=sparkDirections[i], rate=.43+(i%19)/18;
        startPosition.copy(d).multiplyScalar(.16+Math.min(2.9,age*3.45)*rate);
        startPosition.y+=.16+age*.37;
        startPosition.toArray(sparkPositions,i*3);
      }
      sparkGeometry.attributes.position.needsUpdate=true;
      pulse.scale.setScalar(.33+age*3.1);
      pulse.material.opacity=.60*Math.max(0,1-age/.65);
    }else{
      sparks.visible=false;
      pulse.material.opacity=0;
    }
    if(transition&&progress>=1) transition=null;
    controls.update();
    renderer.render(scene,camera);
  }

  function zoomBy(factor) {
    showPhoto(false);
    distanceVector.copy(camera.position).sub(controls.target);
    const distance=T.MathUtils.clamp(distanceVector.length()*factor,2.55,15.9);
    camera.position.copy(controls.target).addScaledVector(distanceVector.normalize(),distance);
    controls.update();
    lastInteraction=performance.now();
  }
  document.querySelector('#zoom-in').addEventListener('click',()=>zoomBy(.81));
  document.querySelector('#zoom-out').addEventListener('click',()=>zoomBy(1.23));
  document.querySelector('#reset').addEventListener('click',()=>{
    camera.position.copy(focus).addScaledVector(viewDirection,framing(expanded));
    controls.target.copy(focus);
    controls.update();
    lastInteraction=performance.now();
    if(!expanded) showPhoto(true);
  });

  function rotate(yaw,pitch) {
    showPhoto(false);
    const view=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    view.theta+=yaw;
    view.phi=T.MathUtils.clamp(view.phi+pitch,controls.minPolarAngle,controls.maxPolarAngle);
    camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(view));
    controls.update();
    lastInteraction=performance.now();
  }
  viewport.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const scale=e.deltaMode===1?15:e.deltaMode===2?130:1;
    const dx=T.MathUtils.clamp(e.deltaX*scale,-300,300);
    const dy=T.MathUtils.clamp(e.deltaY*scale,-300,300);
    rotate((Math.abs(dx)>1?dx:dy)*.005,Math.abs(dx)>1?dy*.005:e.shiftKey?dy*.003:0);
  },{passive:false,capture:true});

  viewport.addEventListener('keydown',e=>{
    const turns={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1};
    if(e.key==='Enter'||e.key===' '){ e.preventDefault();toggle();return; }
    if(!(e.key in turns)) return;
    e.preventDefault();
    const turn=turns[e.key]*.18;
    const horizontal=e.key==='ArrowLeft'||e.key==='ArrowRight';
    rotate(horizontal?turn:0,horizontal?0:turn);
  });

  const ray=new T.Raycaster(), pointer=new T.Vector2();
  const objects=[basket,...orbitFruit.map(f=>f.mesh)];
  const pointers=new Set();
  let tap=null;
  viewport.addEventListener('pointerdown',e=>{
    pointers.add(e.pointerId);
    tap=pointers.size===1&&e.button===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
  });
  viewport.addEventListener('pointermove',e=>{
    if (pointers.size>1||tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>7) showPhoto(false);
  });
  viewport.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);tap=null;});
  viewport.addEventListener('pointerup',e=>{
    pointers.delete(e.pointerId);
    const start=tap;
    tap=null;
    if(!start||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>9) return;
    if(frontPhoto){
      const photo=poster.getBoundingClientRect();
      if(e.clientX>=photo.left&&e.clientX<=photo.right&&e.clientY>=photo.top&&e.clientY<=photo.bottom) toggle();
      return;
    }
    const rect=viewport.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(objects,true)[0];
    if(!hit) return;
    let object=hit.object;
    while(object.parent&&object!==basket&&!object.userData.fruit) object=object.parent;
    if(object===basket||!expanded){ toggle();return; }
    if(!object.userData.fruit) return;
    clearTimeout(labelTimer);
    label.textContent=object.userData.fruit;
    label.hidden=false;
    labelTimer=setTimeout(()=>{label.hidden=true;},3600);
  });
  renderer.domElement.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    renderer.setAnimationLoop(null);
    stage.classList.remove('ready','photo-front');
    button.removeEventListener('click',toggle);
    useFallback();
  },{once:true});

  render(performance.now());
  stage.classList.add('ready');
  showPhoto(true);
  zoom.hidden=false;
  gesture.textContent=orbitHint;
  stage.dataset.ready='true';
  renderer.setAnimationLoop(render);
}

try{setupOrbit();}catch(error){console.warn('3D unavailable:',error);useFallback();}
