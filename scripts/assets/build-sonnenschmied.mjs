// From the repository root: node scripts/assets/build-sonnenschmied.mjs [output directory]
// The portable GLB carries its own materials, skin, expressions and animation library.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { compactGlb } from "./compact-glb.mjs";
import { join } from "node:path";
import * as T from "three";
import { PNG } from "pngjs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { heroicPunch } from "./sonnenschmied-motion.mjs";
import { forgeActions } from "./sonnenschmied-actions.mjs";
import { quaterniusHead } from "./max-quaternius-head.mjs";

globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend(); }); }
};
const output = process.argv[2] || "public/models";
mkdirSync(output, { recursive: true });
const load = async path => {
  const b = readFileSync("public/models/" + path + ".glb");
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
};
const v = p => new T.Vector3(...p);
const unit = (a,b,x) => T.MathUtils.smoothstep(x,a,b);
const bell = (x,c,r) => Math.exp(-(((x-c)/r)**2));
const source = await load("lab/max_claude_q"), body = await load("body_m");
const rig = source.scene.getObjectByName("Max_Rig").clone(true);
const scene = new T.Scene(); scene.add(rig); scene.updateMatrixWorld(true);
const bones=[]; rig.traverse(b => { if(b.isBone) bones.push(b); });
const rootOf = name => bones.find(b=>b.name===name);
const clothBone = (name,parent,y,z) => {
  const bone=new T.Bone(); bone.name=name; const p=rootOf(parent);
  p.add(bone); bone.position.copy(p.worldToLocal(v([.173,y,z]))); bone.updateMatrixWorld();
  bones.push(bone);
};
clothBone("DrapeUpper","UpperChest",1.43,-.088);
clothBone("DrapeHem","DrapeUpper",1.05,-.135);

const materials = {};
function mat(name,color,roughness=.74,metalness=0,more={}) {
  materials[name]=new T.MeshStandardMaterial({name,color,roughness,metalness,...more});
}
mat("Skin",0xd3a080); mat("FaceAtlas",0xf4d9c6); mat("Hair",0x624638,.73,0,{vertexColors:true});
mat("CastGold",0xd39b43,.31,.70); mat("Teal",0x124349); mat("DeepTeal",0x102e34);
mat("Silk",0x22585c); mat("Ivory",0xf4ddae,.85); mat("LinenEdge",0xb69765);
mat("Leather",0x49332b); mat("Stitch",0x95764e); mat("Gold",0xd5a047,.33,.62);
mat("Polished",0xffcf72,.25,.68);mat("Bronze",0x986029,.49,.5); mat("Sole",0x292524);
mat("Lens",0xf9aa41,.22,.07,{transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide});
mat("Sun",0xffe491,.32,.12,{emissive:0xff9a22,emissiveIntensity:1.6});mat("Teeth",0xf2e5ce);
mat("Mouth",0x562927);
const parts=new Map(), tags=new Map();
const fixed = name => [[name,1]];
const blend = (a,b,t) => [[a,1-t],[b,t]];
function torso(x,y) {
  if(y<1.10)return blend("Hips","Spine",unit(.87,1.10,y));
  if(y<1.27)return blend("Spine","Chest",unit(1.10,1.27,y));
  return blend("Chest","UpperChest",unit(1.27,1.40,y));
}
function attach(name,material,geometry,weights,tag=name) {
  if(tag===name && !["Face","EyeL","EyeR","Frame","Glasses"].includes(name))tag=material;
  if(!geometry.index) geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
  for(const a of Object.keys(geometry.attributes)) if(!["normal","position","uv","color"].includes(a))geometry.deleteAttribute(a);
  const pos=geometry.attributes.position, joints=[], values=[];
  for(let i=0;i<pos.count;i++){
    const w=typeof weights==="string"?fixed(weights):weights(pos.getX(i),pos.getY(i),pos.getZ(i),i);
    const entries=w.filter(([,a])=>a>0).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=entries.reduce((s,e)=>s+e[1],0);
    for(let k=0;k<4;k++) {
      const idx=entries[k]?bones.indexOf(rootOf(entries[k][0])):0;
      if(idx<0)throw Error("Unknown joint: "+entries[k][0]);
      joints.push(idx);values.push(entries[k]?entries[k][1]/sum:0);
    }
  }
  if(!geometry.attributes.uv)geometry.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(pos.count*2),2));
  geometry.setAttribute("skinIndex",new T.Uint16BufferAttribute(joints,4));
  geometry.setAttribute("skinWeight",new T.Float32BufferAttribute(values,4));
  if(!parts.has(tag))parts.set(tag,[]); parts.get(tag).push(geometry);tags.set(tag,material);
}
function surface(rows,wrap=true){
  const pos=rows.flat(2), index=[],n=rows[0].length;
  for(let j=1;j<rows.length;j++)for(let i=0;i<(wrap?n:n-1);i++){
    const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;index.push(a,b,a+n,b,b+n,a+n);
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(rows.flatMap((row,j)=>row.flatMap((_,i)=>[i/(n-1),j/(rows.length-1)])),2));
  g.setIndex(index);g.computeVertexNormals();return g;
}
function orb(name,mat,c,r,w,tag=name) {
  const g=new T.SphereGeometry(1,name==="Rivets"?6:12,name==="Rivets"?4:7);g.scale(...r).translate(...c);attach(name,mat,g,w,tag);
}
function box(name,mat,c,size,w,rot=[0,0,0],rad=.006) {
  const g=new RoundedBoxGeometry(...size,1,rad);g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...c);attach(name,mat,g,w);
}
function line(name,mat,points,r,w,closed=false){
  const curve=new T.CatmullRomCurve3(points.map(v),closed);
  attach(name,mat,new T.TubeGeometry(curve,Math.max(6,points.length),r,5,closed),w);
}
const ring=(n,fn)=>Array.from({length:n},(_,i)=>fn(i*2*Math.PI/n));
function yloft(name,mat,rows,w,n=36) {
  const circles=rows.map(([y,rx,rz,cx=0,cz=0,fold=0])=>ring(n,a=>{
    const f=1+fold*Math.cos(7*a+.7*y)*Math.sin(3*a+5*y);
    return [cx+rx*Math.sin(a)*f,y,cz+rz*Math.cos(a)*f];
  }));
  attach(name,mat,surface(circles),w);
}
function cuff(side,x1,x2,ry1,ry2,rz1,rz2,mat,name) {
  const pt=(x,ry,rz,a)=>[side*x,1.417+ry*Math.sin(a)*side,.007+rz*Math.cos(a)];
  const xs=[[x1,ry1*.96,rz1*.96],[x1+.005,ry1,rz1],[x2-.005,ry2,rz2],[x2,ry2*.97,rz2*.97]];
  // A positive section normal points from the forearm to the outside.
  const g=surface(xs.map(([x,ry,rz])=>ring(24,a=>pt(x,ry,rz,-a))));
  attach(name,mat,g,"LowerArm"+(side>0?"L":"R"));
}

// Shoulder and hand vertices retain the anatomy and skinning of the CC0 base.
const male=body.scene.getObjectByName("SuperHero_Male");
function boneName(q){
  const core={root:"Root",pelvis:"Hips",spine_01:"Spine",spine_02:"Chest",spine_03:"UpperChest",neck_01:"Neck",Head:"Head"};
  if(core[q])return core[q];const side=q.endsWith("_l")?"L":"R",p=q.split("_")[0];
  return ({clavicle:"Shoulder",upperarm:"UpperArm",lowerarm:"LowerArm",hand:"Hand",thumb:"Thumb",thigh:"UpperLeg",calf:"LowerLeg",foot:"Foot",ball:"Toes"}[p]||"Fingers")+side;
}
const bodyGeom=male.geometry, indices=[],p=bodyGeom.attributes.position;
for(let t=0;t<bodyGeom.index.count;t+=3){
  const tri=[0,1,2].map(k=>bodyGeom.index.getX(t+k));const y=tri.reduce((s,i)=>s+p.getY(i)/3,0);
  const arm=tri.some(i=>Math.abs(p.getX(i))>.168);
  const ax=tri.reduce((sum,i)=>sum+Math.abs(p.getX(i))/3,0);
  if(y>1.28 && arm && (ax<.51 || ax>.681) && tri.every(i=>Math.abs(p.getX(i))>.126))indices.push(...tri);
}
function subset(g,indices,transform,weight){
  const geom=new T.BufferGeometry(),remap=new Map(),idx=[],pos=[],uv=[],orig=[];
  for(const i of indices){
    if(!remap.has(i)){
      remap.set(i,orig.length);orig.push(i);
      pos.push(...transform(...[0,1,2].map(k=>g.attributes.position.getComponent(i,k))));
      uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i));
    }idx.push(remap.get(i));
  }
  geom.setIndex(idx);geom.setAttribute("position",new T.Float32BufferAttribute(pos,3));geom.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geom.computeVertexNormals();
  return {geom,w:(x,y,z,i)=>weight(orig[i])};
}
const armPos=(x,y,z)=>{
  const hand=unit(.67,.92,Math.abs(x)),neck=(1-unit(.10,.19,Math.abs(x)))*unit(1.49,1.59,y);
  return [x*(1-.07*hand),y-.038+.013*neck,z+.066-.055*neck];
};
const skin=subset(bodyGeom,indices,armPos,i=>{
  const w=new Map();
  for(let k=0;k<4;k++){const a=bodyGeom.attributes.skinWeight.getComponent(i,k);if(a){
    const j=bodyGeom.attributes.skinIndex.getComponent(i,k),n=boneName(male.skeleton.bones[j].name);
    w.set(n,(w.get(n)||0)+a);
  }}return [...w];
});
// Bend the four fingers around the palm only for the striking hand. The other
// hand remains open for its articulated armour and the cube presentation.
const fistDelta = [];
const armVertices = skin.geom.attributes.position;
for (let i=0; i<armVertices.count; i++) {
  const x = armVertices.getX(i), y = armVertices.getY(i), z = armVertices.getZ(i);
  const reach = -x - .776;
  const thumb = skin.w(0,0,0,i).find(([name]) => name === "ThumbR")?.[1] ?? 0;
  let dx=0, dy=0, dz=0;
  if (reach>0) {
    const radius=.019, bend=Math.min(4.15,reach/radius), offset=y-1.414;
    dx=(reach-(radius+offset)*Math.sin(bend))*(1-thumb);
    dy=((radius+offset)*(Math.cos(bend)-1))*(1-thumb);
  }
  if (thumb>0) {
    const fold=thumb*unit(.712,.784,-x);
    dx-=.018*fold; dy+=.040*fold; dz-=.059*fold;
  }
  const clench=unit(.696,.765,-x);
  dy+=.32*clench*(y+dy-1.406);
  dz+=.15*clench*(z+dz-.007);
  fistDelta.push(dx,dy,dz);
}
const fist=new T.Float32BufferAttribute(fistDelta,3); fist.name="Fist_R";
skin.geom.morphAttributes.position=[fist]; skin.geom.morphTargetsRelative=true;
attach("CastGold","CastGold",skin.geom,skin.w);
yloft("Neck","Skin",[[1.445,.061,.061,0,.011],[1.505,.058,.06,0,.008],[1.549,.056,.06,0,.005],[1.58,.056,.06,0,.005],[1.609,.052,.054,0,.008]],(x,y)=>blend("Neck","Head",unit(1.51,1.55,y)));
const faceAt=[0,1.674,.107];
const q=await quaterniusHead({eyeAt:faceAt,scale:[1.035,1.05,1.02],
  faceUV:(u,v)=>[u,2*v],cellUV:n=>n==="mouth"?[.895,.014]:[.524,.014]});
function headPart(piece,eye=false){
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(piece.position,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(piece.normal,3));g.setIndex(piece.index);
  if(!eye)g.setAttribute("uv",new T.Float32BufferAttribute(piece.uvs,2));return g;
}
const head=headPart(q.head), neutral=head.attributes.position;
const expressions=["Blink_L","Blink_R","Smile_L","Smile_R","JawOpen"];
const shapes=expressions.map(()=>[]);
for(let i=0;i<neutral.count;i++){
  const [x,y,z]=q.head.source.slice(i*3,i*3+3),ax=Math.abs(x),front=unit(.045,.075,z);
  const local=bell(ax,.022,.021)*bell(y,1.622,.014)*front, lower=y<1.622+.002*unit(0,.01,ax);
  const lid=bell(ax,.033,.014)*bell(y,1.706,.0065)*front;
  // Lengthen the chin and soften the squared jaw. Neutral mouth rests over the teeth.
  const raw=q.toModel([x,y,z]),mouthZone=front*bell(y,1.62,.026)*bell(ax,0,.035);
  neutral.setXYZ(i,neutral.getX(i)*(1-.035*bell(y,1.605,.039)),T.MathUtils.lerp(neutral.getY(i),raw[1],mouthZone)-.004*bell(y,1.582,.018)+(lower?.001:-.001)*local-.0005*lid,neutral.getZ(i)+.002*bell(y,1.65,.018)*front);
  const nape=(1-unit(1.603,1.646,y))*(1-unit(.007,.048,z));
  const radius=Math.hypot(neutral.getX(i),neutral.getZ(i)-.005);
  const taper=T.MathUtils.lerp(1,Math.min(1,.052/Math.max(radius,.001)),nape);
  neutral.setX(i,neutral.getX(i)*taper);
  neutral.setZ(i,.005+(neutral.getZ(i)-.005)*taper);
  const chin=front*(1-unit(1.584,1.598,y));
  neutral.setY(i,T.MathUtils.lerp(neutral.getY(i),1.547+4.4*x*x+.10*(.09-z),chin));
  for(let k=0;k<5;k++){
    const side=k%2===0?1:-1,share=unit(-.009,.009,x*side);
    if(k<2)shapes[k].push(0,-.0135*lid*share,.0020*lid*share);
    else if(k<4)shapes[k].push(side*.007*local*share,(.0035*bell(ax,.024,.016)*local+(lower?-.002:.002)*local+.003*bell(y,1.647,.016)*bell(ax,.04,.018)*front)*share, -.002*local*share);
    else shapes[k].push(0,lower?-.007*front*bell(y,1.609,.029):0,lower?-.002*front*bell(y,1.608,.029):0);
  }
}
head.setIndex(q.head.index.filter((_,i,ids)=>{
  const t=i-i%3;
  return [ids[t],ids[t+1],ids[t+2]].every(k=>q.head.source[k*3+1]>=1.583 || (q.head.source[k*3+2]>.038 && q.head.source[k*3+1]>=1.577));
}));
head.morphAttributes.position=shapes.map((a,i)=>{const attr=new T.Float32BufferAttribute(a,3);attr.name=expressions[i];return attr;});
head.morphTargetsRelative=true;attach("Face","FaceAtlas",head,"Head");
for(const side of [1,-1]){
  const suffix=side>0?"L":"R",eyeName="EyeJoint"+suffix,eyeBone=new T.Bone();
  eyeBone.name=eyeName;rootOf("Head").add(eyeBone);
  const c=q.eye.centre;eyeBone.position.copy(rootOf("Head").worldToLocal(v(q.toModel([side*c[0],c[1],c[2]]))));
  eyeBone.updateMatrixWorld(true);bones.push(eyeBone);
  const g=headPart(q.eyes,true),coords=q.eyes.source;
  const ids=g.index.array.filter(i=>coords[i*3]*side>0);
  g.setIndex(Array.from(ids)); const uvs=[];
  for(let i=0;i<coords.length;i+=3){
    const a=T.MathUtils.clamp((Math.abs(coords[i])-q.eye.centre[0])/q.eye.radius,-1,1);
    const b=T.MathUtils.clamp((coords[i+1]-q.eye.centre[1])/q.eye.radius,-1,1);
    uvs.push((528+64*(a+1))/1024,(24+64*(1-b))/512);
  }
  g.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));attach("Eye"+suffix,"FaceAtlas",g,eyeName);
}
for(const side of [1,-1])for(let i=0;i<6;i++) {
  const x=side*(.0026+.0047*i);const pt=q.toModel([x,1.6239+.001*(x/.026)**2,.0912-18*x*x-.0055]);
  box("Teeth","Teeth",pt,[.0048,.009,.003],"Head",[0,x*5,0],.0012);
}
const scalp=new T.Mesh(head,new T.MeshBasicMaterial({side:T.DoubleSide}));
const centre=v(q.toModel([0,1.707,-.012])),ray=new T.Raycaster();
function scalpAt(angle,polar) {
  const direction=v([Math.sin(polar)*Math.sin(angle),Math.cos(polar),Math.sin(polar)*Math.cos(angle)]);
  ray.set(centre.clone().addScaledVector(direction,.26),direction.clone().negate());
  const point=ray.intersectObject(scalp,false)[0]?.point ?? centre.clone().addScaledVector(direction,.091);
  return point.addScaledVector(direction,.004);
}
function shadedHair(rows,shade) {
  const geometry=surface(rows);
  const colors=rows.flatMap((row,j)=>row.flatMap((_,i)=>{
    const value=T.MathUtils.clamp(shade(j/(rows.length-1),2*Math.PI*i/row.length),0,1);
    return [value,value*.97,value*.91];
  }));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  attach("Hair","Hair",geometry,"Head");
}
const hairRows=Array.from({length:16},(_,j)=>ring(72,angle=>{
  const front=(1+Math.cos(angle))*.5,t=j/15;
  const temple=bell(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle))),.89,.23);
  const border=2.06-.99*front**1.25+.245*temple-.13*bell(Math.cos(angle),0,.23)+.018*Math.sin(13*angle);
  const polar=.002+(1-t)*(border-.002);
  const point=scalpAt(angle,polar);
  const crest=unit(.02,.58,t)*(.007+.020*front**2);
  point.y+=crest;
  point.x*=1+.047*Math.sin(Math.PI*t);
  return point.toArray();
}));
shadedHair(hairRows,(t,a)=>.34+.16*t+.042*Math.cos(29*a+5*t));
// Stagger the short front strands between the broader swept locks.
const hairLayers = [
  {layer:-.35, count:12, arc:1.68, rootPolar:1.075},
  {layer:0, count:15, arc:1.82, rootPolar:1.045},
  {layer:1, count:14, arc:2.50, rootPolar:.825},
  {layer:2, count:11, arc:3.40, rootPolar:.52}
];
for (const {layer,count,arc,rootPolar} of hairLayers) {
  const fringe=layer<0;
  for(let n=0;n<count;n++) {
    const u=n/(count-1),angle=(u-.5)*arc+.043*Math.sin(n*8.7+layer);
    const polar=rootPolar+.16*(1-Math.cos(angle))+.047*Math.cos(n*4.9);
    const base=scalpAt(angle,polar);
    const lift=bell(u,.39,.39), variation=Math.sin(n*4.3+layer);
    const tip=v([base.x*.83-.008-.022*lift+.010*Math.cos(5*n+layer),
      1.783+.050*lift-.009*layer+.008*variation-(fringe ? .013 : 0),
      base.z-.038-.019*layer+.010*Math.sin(13*n+layer)]);
    base.z-=.006;
    const sweep=new T.CubicBezierCurve3(base,
      base.clone().add(v([.009*variation,.033,.019-.006*layer])),
      tip.clone().add(v([.010+.006*variation,-.019+.004*variation,.015])),tip);
    const width=(.012+.004*Math.cos(angle)+.003*variation)*(fringe ? .45 : 1);
    const thickness=fringe ? .004 : .008;
    const rows=Array.from({length:10},(_,k)=>{
      const t=k/9,point=sweep.getPoint(t),axis=sweep.getTangent(t).normalize();
      const depth=new T.Vector3().crossVectors(v([1,0,0]),axis).normalize();
      const across=new T.Vector3().crossVectors(axis,depth).normalize();
      const envelope=(.54+.65*Math.sin(Math.PI*t))*(1-.98*unit(.47,1,t));
      return ring(8,a=>point.clone()
        .addScaledVector(across,width*envelope*Math.cos(a))
        .addScaledVector(depth,-thickness*envelope*Math.sin(a)).toArray());
    });
    shadedHair(rows,(t,a)=>.28+.43*t+.19*(1+Math.cos(3*a+.7*t))+.12*Math.sin(4*n+layer));
  }
}
// Aviators, double bridge and curved temples. The lens rims follow the cheek.
for(const s of [-1,1]){
  const lensPoint=a=>{const h=Math.sin(a),w=.032*(1+.16*h);
    const x=s*(.038+w*Math.cos(a));return [x,1.675+.024*h+.0025*Math.cos(a),.118-.019*(Math.abs(x)/.074)**2+.002*h];};
  const frame=ring(46,lensPoint);
  line("Frame","Polished",frame,.0017,"Head",true);
  const center=v([s*.038,1.675,.118]),lg=new T.BufferGeometry();
  lg.setAttribute("position",new T.Float32BufferAttribute([...center.toArray(),...frame.flat()],3));
  lg.setIndex(frame.flatMap((_,i)=>[0,i+1,(i+1)%frame.length+1]));lg.computeVertexNormals();attach("Glasses","Lens",lg,"Head");
  line("Frame","Polished",[[s*.069,1.683,.103],[s*.078,1.685,.065],[s*.083,1.676,-.013],[s*.083,1.657,-.036]],.00155,"Head");
}
for(const h of [.006,.015])line("Frame","Polished",[[-.012,1.673+h,.117],[0,1.678+h,.123],[.012,1.673+h,.117]],.0016,"Head");


// Rings are cross sections in metres, with the fabric grain folded around the waist.
const chest=[[.91,.158,.113,0,.013],[1.02,.16,.117,0,.020],[1.14,.176,.129,0,.025],
  [1.24,.205,.152,0,.032],[1.33,.232,.160,0,.034],[1.41,.222,.149,0,.023],
  [1.455,.192,.125,0,.016],[1.493,.158,.094,0,.007],[1.512,.086,.073,0,.009]];
chest.push([1.511,.046,.045,0,.012]);
yloft("Tunic","Teal",chest,torso,56);
function clothAt(y,x){
  const k=chest.findIndex(r=>r[0]>=y),a=chest[Math.max(0,k-1)],b=chest[k<0?chest.length-1:k];
  const t=a===b?0:T.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1);
  const [rx,rz,cz]=[1,2,4].map(i=>T.MathUtils.lerp(a[i],b[i],t));
  return cz+rz*Math.sqrt(Math.max(.04,1-(x/rx)**2));
}
for(let stripe=0;stripe<4;stripe++){
  const rows=[];
  for(let i=0;i<=24;i++){const t=i/24,y=1.006+.458*t;
    const edge=-.126+t*.252+(.038*stripe-.051)*(1-.45*t),row=[];
    for(let j=0;j<=4;j++){const x=edge+.046*(j/4-.5),f=Math.sin(j/4*Math.PI);
      row.push([x,y,clothAt(y,x)+.005+.005*f]);}rows.push(row);}
  attach("Wrap","Silk",surface(rows,false),torso);
  line("Seam",stripe===0?"Stitch":"DeepTeal",rows.map(r=>r[0]),stripe===0?.0021:.0017,torso);
}
// Draped collar, high on the nape, descending to the centre of the breast.
for(const s of [-1,1]){
  const rows=[];
  for(let i=0;i<=24;i++){
    const a=i/24*Math.PI, x=s*.069*Math.sin(a),z=.013-.065*Math.cos(a);
    const y=1.508-.019*(i/24)**2;
    rows.push([[x,y,z],[x*1.12,y+.025,z*1.09],[x*1.19,y+.038,z*1.15]]);
  }
  materials.Ivory.side=T.DoubleSide;attach("Collar","Ivory",surface(rows,false),torso);line("Welt","Stitch",rows.map(r=>r[2]),.0015,torso);
}
yloft("CoatSkirt","Teal",[[.729,.201,.135,0,.006,.035],[.83,.195,.133,0,.006,.027],[.919,.177,.125,0,.012],[1.025,.159,.119,0,.017]],torso);
for(const s of [-1,1]){
  const rows=[];
  for(let i=0;i<=15;i++){const t=i/15, row=[];
    for(let j=0;j<=12;j++){const a=(j/12)*1.52+.015,rx=.193-.036*t,rz=.14-.018*t;
      row.push([s*rx*Math.sin(a),.666+.119*(j/12)+(.315-.119*j/12)*t,rz*Math.cos(a)+.019]);}rows.push(s>0?row:row.reverse());}
  attach("WrapPanels","Silk",surface(rows,false),torso);
  line("Welt","Stitch",rows[0],.0025,torso);
}
yloft("Belt","Leather",[[.937,.173,.129,0,.016],[.944,.18,.135,0,.016],[1.004,.175,.130,0,.016],[1.010,.17,.126,0,.016]],torso);
box("Buckle","Bronze",[.005,.974,.153],[.075,.061,.014],"Spine");
box("Buckle","Leather",[.005,.974,.162],[.055,.042,.008],"Spine");
line("Buckle","Polished",[[-.022,.975,.166],[.016,.975,.169]],.004,"Spine");
box("Pouch","Leather",[-.139,.892,.092],[.076,.103,.057],"Hips",[0,-.55,-.15]);
box("PouchFlap","Stitch",[-.146,.922,.114],[.082,.041,.018],"Hips",[0,-.55,-.15]);
for(const s of [-1,1]){
  const side=s>0?"L":"R",leg=(x,y)=>blend("LowerLeg"+side,"UpperLeg"+side,unit(.43,.51,y));
  yloft("Trousers","DeepTeal",[[.192,.051,.056,.134*s,.005],[.259,.071,.074,.131*s,.003,.067],
    [.286,.086,.077,.131*s,.004,.09],[.308,.079,.077,.13*s,.006,.05],[.351,.09,.085,.129*s,.006,.08],
    [.430,.083,.086,.125*s,.012,.046],[.468,.089,.091,.123*s,.015,.07],
    [.50,.080,.083,.122*s,.005,.06],[.55,.098,.094,.12*s,.004,.06],[.692,.109,.106,.113*s,0,.06],
    [.786,.108,.107,.101*s,0,.045],[.851,.105,.1,.098*s,.006]],leg);
  const w=(x,y,z)=>y>.15?blend("Foot"+side,"LowerLeg"+side,unit(.15,.23,y)):blend("Foot"+side,"Toes"+side,unit(.098,.145,z));
  const cx=s*.133;
  yloft("Boot","Leather",[[.029,.065,.132,cx,.051],[.065,.070,.138,cx,.054],[.094,.067,.109,cx,.035],
    [.13,.062,.083,cx,.014],[.198,.058,.062,cx,0],[.252,.064,.065,cx,0]],w);
  yloft("Sole","Sole",[[.006,.065,.132,cx,.052],[.012,.071,.14,cx,.052],[.034,.071,.14,cx,.052]],w);
  orb("ToeCaps","Bronze",[cx,.055,.132],[.064,.041,.068],w);
  for(const [y,rx,rz,cz] of [[.116,.065,.091,.023],[.171,.062,.071,.004],[.218,.066,.071,0],[.25,.067,.070,0]]){
    yloft("BootStraps","Bronze",[[y-.009,rx,rz,cx,cz],[y+.009,rx,rz,cx,cz]],w);
    line("BootTrim","Polished",ring(32,a=>[cx+rx*Math.sin(a),y+.008,cz+rz*Math.cos(a)]),.0025,w,true);
  }
  cuff(s,.487,.684,.077,.05,.077,.048,"Gold","Bracers");
  cuff(s,.68,.703,.050,.032,.049,.038,"Gold","Wrist");
  for(let i=0;i<4;i++){const x=.488+i*.049,r=.081-.0075*i;
    cuff(s,x,x+.045,r,r-.005,r,r-.005,"Gold","BracersGold");
    cuff(s,x+.004,x+.010,r+.003,r+.002,r+.003,r+.002,"Polished","Rims");
    for(const a of [-.9,.05,.95,2.4])orb("Rivets","Polished",[s*(x+.021),1.417+(r-.002)*Math.sin(a),.007+(r-.002)*Math.cos(a)],[.005,.005,.005],"LowerArm"+side);
  }
}
// Gold lamellae across the back of the left hand and the proximal finger joints.
orb("Gauntlet","Gold",[.743,1.43,.007],[.055,.023,.052],"HandL");
for(let i=0;i<4;i++)for(let j=0;j<2;j++)
  box("FingerPlates","Gold",[.785+j*.027,1.435,.035-i*.018],[.027,.016,.015],j?"FingersL":"HandL",[0,0,-.08],.004);
orb("ThumbPlate","Gold",[.742,1.416,.060],[.026,.018,.019],"ThumbL");
// One continuous panel from the clasp, over the shoulder and across the back.
const sections=[
  [0,    .150,1.454, .135,.056,.003],
  [.075, .151,1.513, .095,.082,.007],
  [.15,  .145,1.533, .016,.140,.009],
  [.23,  .087,1.496,-.121,.315,.014],
  [.34,  .038,1.340,-.193,.455,.021],
  [.60,  .041, .965,-.244,.590,.031],
  [.82,  .068, .609,-.293,.739,.046],
  [1,    .086, .320,-.330,.866,.054]
];
const sectionCurves=[1,2,3,4,5].map(k=>new T.SplineCurve(sections.map(row=>new T.Vector2(row[0],row[k]))));
function mantlePoint(t,u) {
  const next=sections.findIndex(row=>row[0]>=t);
  const k=Math.max(1,next), fraction=(t-sections[k-1][0])/(sections[k][0]-sections[k-1][0]);
  const param=(k-1+fraction)/(sections.length-1);
  const [x,y,z,width,depth]=sectionCurves.map(curve=>curve.getPoint(param).y);
  const flare=unit(.22,1,t),edge=u*2-1;
  const fold=Math.cos(8*Math.PI*u+.75*Math.sin(t*2.7)+.42*u);
  return [x+width*edge/2,
    y+flare*(.112*edge*edge+.066*edge+.015*Math.cos(4*Math.PI*u)),
    z+depth*fold+unit(.16,.83,t)*(.065*edge*edge+.033*edge)];
}
const mantleRows=Array.from({length:37},(_,i)=>Array.from({length:37},(_,j)=>mantlePoint(i/36,j/36)));
const drape=(x,y)=>y>1.38?blend("DrapeUpper","UpperChest",unit(1.38,1.46,y)):blend("DrapeHem","DrapeUpper",unit(.78,1.25,y));
materials.Ivory.side=T.DoubleSide; materials.Silk.side=T.DoubleSide;
attach("Mantle","Ivory",surface(mantleRows,false),drape);
// Sew the darker binding to the same weighted vertices so the hem turns with the cloth.
for (const j of [0,36]) line("Border","LinenEdge",mantleRows.map(row=>row[j]),.003,drape);
line("Border","LinenEdge",mantleRows.at(-1),.0035,drape);
function embroidery(steps,coordinates,material="LinenEdge") {
  const rows=Array.from({length:steps+1},(_,index)=>coordinates(index/steps).map(([row,column])=>{
    const vertical=row*36, horizontal=column*36;
    const top=Math.floor(vertical), left=Math.floor(horizontal);
    const along=vertical-top, across=horizontal-left;
    const upperLeft=v(mantleRows[top][left]), bottomRight=v(mantleRows[top+1][left+1]);
    const upperRight=v(mantleRows[top][left+1]), bottomLeft=v(mantleRows[top+1][left]);
    const point=along+across<=1 ? upperLeft.multiplyScalar(1-along-across)
      .addScaledVector(upperRight,across).addScaledVector(bottomLeft,along) :
      bottomRight.multiplyScalar(along+across-1).addScaledVector(upperRight,1-along).addScaledVector(bottomLeft,1-across);
    point.z-=.004;
    return point.toArray();
  }));
  attach("Embroidery",material,surface(rows,false),drape);
}
materials.LinenEdge.side=T.DoubleSide;
for(const [start,end] of [[.915,.919],[.930,.945],[.978,.982]]){
  embroidery(72,column=>[[start,column*.998],[end,column*.998]]);
}
const sunPoint=(angle,radius)=>[.566+Math.sin(angle)*radius/1.53,.50+Math.cos(angle)*radius/.57];
for(const [inner,outer] of [[.054,.063],[.073,.076]]){
  embroidery(72,phase=>[sunPoint(phase*2*Math.PI,inner),sunPoint(phase*2*Math.PI,outer)]);
}
for(let rayIndex=0;rayIndex<16;rayIndex++){
  const angle=rayIndex*Math.PI/8;
  embroidery(10,phase=>{
    const radius=T.MathUtils.lerp(.083,rayIndex%2===0?.178:.128,phase);
    const spread=.145*(1-phase)+.0001;
    return [sunPoint(angle-spread,radius),sunPoint(angle+spread,radius)];
  });
}

const pin=[.15,1.454,.125];
orb("Brooch","Gold",pin,[.042,.042,.014],"UpperChest");
line("Brooch","Polished",ring(32,a=>[pin[0]+.035*Math.cos(a),pin[1]+.035*Math.sin(a),.138]),.0028,"UpperChest",true);
for(let k=0;k<12;k++){const a=Math.PI*k/6;line("Sunburst","Polished",[[.15+.012*Math.cos(a),1.454+.012*Math.sin(a),.141],[.15+.029*Math.cos(a),1.454+.029*Math.sin(a),.138]],.0018,"UpperChest");}
orb("Sunburst","Polished",[.15,1.454,.14],[.012,.012,.006],"UpperChest");

// Bake each material group to a skinned part. Glasses stay separate for the face inspection.
const skeleton=new T.Skeleton(bones);
for(const [name,geoms] of parts){
  const mesh=new T.SkinnedMesh(geoms.length===1?geoms[0]:mergeGeometries(geoms),materials[tags.get(name)]);
  mesh.name=name;scene.add(mesh);mesh.bind(skeleton,new T.Matrix4());
  if(name==="Teeth"){
    const enamel=mesh.geometry.attributes.position;
    mesh.geometry.computeBoundingBox();
    const middle=mesh.geometry.boundingBox.getCenter(new T.Vector3()).y;
    const d=Array.from({length:enamel.count},(_,i)=>[0,-.0012,.0061+.65*(enamel.getY(i)-middle)]).flat();
    const shift=new T.Float32BufferAttribute(d,3);shift.name="UpperSmile";mesh.geometry.morphAttributes.position=[shift];mesh.geometry.morphTargetsRelative=true;mesh.updateMorphTargets();
  }
}
const grip=new T.Group();grip.name="SunGrip";const hand=rootOf("HandL");hand.add(grip);
grip.position.copy(hand.worldToLocal(v([.791,1.357,.023])));
const cube=new T.Mesh(new RoundedBoxGeometry(.078,.078,.078,2,.006),materials.Sun);cube.name="SunCube";
grip.add(cube);cube.rotation.set(.13,.41,.19);cube.scale.setScalar(0);
for(let axis=0;axis<3;axis++)for(const a of [-1,1])for(const b of [-1,1]){
  const pt=[a*.036,b*.036,0],dim=[.005,.005,.074];for(let j=0;j<axis;j++){pt.push(pt.shift());dim.push(dim.shift());}
  const trim=new T.Mesh(new T.BoxGeometry(...dim),materials.Polished);trim.position.set(...pt);cube.add(trim);
}
const clips=source.animations.filter(c=>c.name!=="punch").map(c=>c.clone());
const idle=clips.find(c=>c.name==="idle");
clips.push(heroicPunch(rig,idle), ...forgeActions(rig,idle));
const time=[0,.50,1,1.95,2.55];
// Aim from the standing pose using the exported joint axes, including the rotated FBX parent.
const idleMixer=new T.AnimationMixer(scene);idleMixer.clipAction(idle).play();idleMixer.update(0);scene.updateMatrixWorld(true);
const raised=new Map();
for(const [joint,end,dir] of [["UpperArmL","LowerArmL",[.47,-.82,.31]],["LowerArmL","HandL",[.07,.65,.76]],["HandL","FingersL",[-.34,.73,.60]]]){
  const bone=rootOf(joint),base=bone.getWorldPosition(new T.Vector3()),axis=rootOf(end).getWorldPosition(new T.Vector3()).sub(base).normalize();
  const turn=new T.Quaternion().setFromUnitVectors(axis,v(dir).normalize());
  const world=turn.multiply(bone.getWorldQuaternion(new T.Quaternion()));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));
  bone.updateMatrixWorld(true);raised.set(joint,bone.quaternion.clone());
}
idleMixer.stopAllAction();for(const b of bones){const orig=source.scene.getObjectByName(b.name);if(orig)b.quaternion.copy(orig.quaternion);}
scene.updateMatrixWorld(true);
const show=new T.AnimationClip("present",2.55,idle.tracks.map(tr=>{
  const n=tr.getValueSize(),first=tr.values.slice(0,n);
  const vals=time.flatMap((_,i)=>{
    if(!tr.name.endsWith(".quaternion")||![1,2,3].includes(i))return [...first];
    const pose=new T.Quaternion().fromArray(first);
    const part=tr.name.split(".")[0];
    // Rotate around world-space axes in the standing pose; compose in the parent's basis.
    if(raised.has(part))return pose.slerp(raised.get(part),i===1?.54:1).toArray();
    const delta=part==="Head"?[.005,.06,-.015]:null;
    if(!delta)return [...first];
    const mix=i===1?.54:1;
    return pose.multiply(new T.Quaternion().setFromEuler(new T.Euler(...delta.map(r=>r*mix)))).toArray();
  });
  return new tr.constructor(tr.name,time,vals);
}));
show.tracks.push(new T.VectorKeyframeTrack("SunCube.scale",[0,.4,.72,2.02,2.35,2.55],[0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0]));
show.tracks.push(new T.NumberKeyframeTrack("Face.morphTargetInfluences",time,[0,0,0,0,0, 0,0,.32,.28,.13, .04,.04,1,.96,.68, .04,.04,1,.96,.68, 0,0,0,0,0]));
show.tracks.push(new T.NumberKeyframeTrack("Teeth.morphTargetInfluences",time,[0,.33,1,1,0]));
clips.push(show);
const walk=clips.find(c=>c.name==="run").clone();walk.name="walk";
for(const track of walk.tracks){for(let i=0;i<track.times.length;i++)track.times[i]*=1.55;
  if(track.name.endsWith(".quaternion")){const base=idle.tracks.find(t=>t.name===track.name);if(!base)continue;
    const stand=new T.Quaternion().fromArray(base.values);for(let i=0;i<track.values.length;i+=4)stand.clone().slerp(new T.Quaternion().fromArray(track.values,i),.63).toArray(track.values,i);}
}walk.resetDuration();clips.push(walk);
for(const clip of clips){
  if(clip.tracks.some(track=>track.name==="DrapeHem.quaternion"))continue;
  const t=Array.from({length:9},(_,i)=>clip.duration*i/8),amount=clip.name==="run"?.12:clip.name==="jump"?.15:.033;
  const vals=t.flatMap((_,i)=>new T.Quaternion().setFromEuler(new T.Euler(amount*Math.sin(Math.PI*i/4),0,amount*.4*Math.sin(Math.PI*i/4))).toArray());
  clip.tracks.push(new T.QuaternionKeyframeTrack("DrapeHem.quaternion",t,vals));
}
const bytes=Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true,animations:clips,onlyVisible:false}));
const len=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+len));
// All skinned parts bind to one armature in the same model space.
for(const node of doc.nodes)if(node.skin!==undefined)node.skin=0;
doc.skins=doc.skins.slice(0,1);
// Match the animation binding path of max_fight.glb in Unity.
const wrapper=doc.nodes.length;
doc.nodes.push({name:"max_hornhelm",children:[wrapper+1]},{name:"Node-1",children:[doc.scenes[0].nodes[0]]});
doc.scenes[0].nodes=[wrapper,...doc.scenes[0].nodes.slice(1)];
const bin=bytes.subarray(28+len), image=readFileSync("scripts/assets/sonnenschmied-face.png");
doc.images=[{name:"FaceAtlas",mimeType:"image/png",bufferView:doc.bufferViews.length}];
doc.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:image.length});
doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071}];doc.textures=[{source:0,sampler:0}];
doc.materials.find(m=>m.name==="FaceAtlas").pbrMetallicRoughness.baseColorTexture={index:0};
const aligned=b=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);
const cloth=new PNG({width:256,height:256});
for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const u=x*Math.PI/128,v=y*Math.PI/128;
  const folds=Math.cos(8*u+1.4*Math.sin(v)+.55*Math.cos(3*v));
  const fibre=(x%3===0?2:0)+(y%3===0?2:0);
  const l=Math.round(236+7*folds-11*Math.max(0,folds)**6+fibre);
  const i=(y*256+x)*4;cloth.data.set([l,l,l,255],i);
}
const weave=PNG.sync.write(cloth,{colorType:0});
const portraitBuffer=aligned(Buffer.concat([bin,image]));
doc.images.push({name:"WovenCloth",mimeType:"image/png",bufferView:doc.bufferViews.length});
doc.bufferViews.push({buffer:0,byteOffset:portraitBuffer.length,byteLength:weave.length});
doc.textures.push({source:1,sampler:0});
for(const m of doc.materials)if(["Teal","DeepTeal","Silk","Ivory"].includes(m.name))m.pbrMetallicRoughness.baseColorTexture={index:1};
const binary=aligned(Buffer.concat([portraitBuffer,weave]));doc.buffers[0].byteLength=binary.length;
const json=Buffer.from(JSON.stringify(doc));const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const hdr=Buffer.alloc(20),chunk=Buffer.alloc(8);hdr.write("glTF");hdr.writeUInt32LE(2,4);hdr.writeUInt32LE(28+padded.length+binary.length,8);hdr.writeUInt32LE(padded.length,12);hdr.write("JSON",16);chunk.writeUInt32LE(binary.length);chunk.write("BIN",4);
const file=join(output,"TheGoldenSchmidt_Sonnenschmied_Mobile.glb");
writeFileSync(file,compactGlb(Buffer.concat([hdr,padded,chunk,binary]),{mesh:true}));
console.log(file, "bytes",hdr.readUInt32LE(8),"bones",bones.length,"clips",clips.map(c=>c.name).join(", "));
