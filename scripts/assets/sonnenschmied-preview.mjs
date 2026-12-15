import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const canvas=document.querySelector("canvas");
const renderer=new T.WebGLRenderer({canvas,antialias:true, preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=.88;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.02,30);
scene.background=new T.Color(0x243b40);
const env=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
scene.environment=env.fromScene(room,.06).texture;scene.environmentIntensity=.48;room.dispose();env.dispose();
scene.add(new T.HemisphereLight(0xffefd7,0x6d7076,.63));
for(const [x,y,z,n] of [[3,5,4,1.9],[-3,3,-2,1.45]]){const l=new T.DirectionalLight(0xffe6bf,n);l.position.set(x,y,z);scene.add(l);}
const floor=new T.Mesh(new T.CylinderGeometry(.68,.72,.05,80),new T.MeshStandardMaterial({color:0x405253,roughness:.7,metalness:.2}));
floor.position.y=-.026;scene.add(floor);
const controls=new OrbitControls(camera,canvas);
controls.minPolarAngle=.25;controls.maxPolarAngle=Math.PI*.7;controls.enablePan=false;
const bytes=Uint8Array.from(atob(document.querySelector("#model-data").textContent),c=>c.charCodeAt(0));
const gltf=await new GLTFLoader().parseAsync(bytes.buffer,"");
const model=gltf.scene;scene.add(model);const mixer=new T.AnimationMixer(model);
const face=model.getObjectByName("Face"),head=model.getObjectByName("Head"),headPosition=new T.Vector3(),lastHead=new T.Vector3();
const clips=Object.fromEntries(gltf.animations.map(c=>[c.name,c]));
let active,focus=false,paused=matchMedia("(prefers-reduced-motion: reduce)").matches,previous=performance.now();
const select=document.querySelector("select"),pause=document.querySelector("#pause"),zoom=document.querySelector("#zoom"),glasses=document.querySelector("#glasses");
function play(name) {
  mixer.stopAllAction();active=mixer.clipAction(clips[name]).reset().play();select.value=name;
}
function pose(name,t=0){play(name);mixer.update(t);model.updateMatrixWorld(true);}
function aim(isFace=false,angle=.18){
  focus=isFace;head.getWorldPosition(headPosition);
  const high=select.value==="jump" || select.value==="cheer";
  const forward=["push","dash","punch"].includes(select.value);
  controls.target.copy(isFace?headPosition.clone().add(new T.Vector3(0,.138,.027)):new T.Vector3(0,high?1.13:.90,forward?.13:0));
  const dist=isFace?.84:high?5.15:forward?Math.max(4.65,4.0*canvas.clientHeight/canvas.clientWidth):4.15;
  camera.position.copy(controls.target).add(new T.Vector3(Math.sin(angle)*dist,isFace?.04:.14,Math.cos(angle)*dist));controls.update();
  lastHead.copy(headPosition);zoom.textContent=isFace?"Ganzfigur":"Gesicht";
}
function eyewear(show){for(const name of ["Frame","Glasses"])model.getObjectByName(name).visible=show;glasses.setAttribute("aria-pressed",String(show));}
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if (canvas.width!==Math.floor(w*renderer.getPixelRatio()) || canvas.height!==Math.floor(h*renderer.getPixelRatio())) renderer.setSize(w,h,false);
  camera.aspect=w/h;camera.updateProjectionMatrix();controls.update();renderer.render(scene,camera);
}
select.onchange=()=>{pose(select.value);if(!focus)aim(false,controls.getAzimuthalAngle());paused=false;pause.textContent="Pause";};
pause.onclick=()=>{paused=!paused;pause.textContent=paused?"Abspielen":"Pause";};
zoom.onclick=()=>aim(!focus);
glasses.onclick=()=>eyewear(glasses.getAttribute("aria-pressed")!=="true");
const labels={idle:"Stehen",walk:"Gehen",run:"Laufen",jump:"Springen",jumpStart:"Absprung",air:"In der Luft",land:"Landung",punch:"Schlagen",
  cheer:"Sonnenjubel",dance:"Schmiedetanz",push:"Stemmen",hit:"Abfangen",dash:"Vorstoß",present:"Sonnenwürfel zeigen"};
for(const [key,name] of Object.entries(labels)){const opt=new Option(name,key);select.add(opt);}
pose("idle");aim();pause.textContent=paused?"Abspielen":"Pause";
function frame(now){
  if(!paused)mixer.update(Math.min(.075,(now-previous)/1000));
  previous=now;
  if(focus){head.getWorldPosition(headPosition);const delta=headPosition.clone().sub(lastHead);camera.position.add(delta);controls.target.add(delta);lastHead.copy(headPosition);}
  draw();requestAnimationFrame(frame);
}
window.sonnenschmied={
  inspect(name,t,close,angle,withGlasses=true){paused=true;pose(name,t);aim(close,angle);eyewear(withGlasses);draw();},
  expression:()=>face.morphTargetInfluences, clips:Object.fromEntries(gltf.animations.map(c=>[c.name,c.duration]))
};
requestAnimationFrame(frame);
