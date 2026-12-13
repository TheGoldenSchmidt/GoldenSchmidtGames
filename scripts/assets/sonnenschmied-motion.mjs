import * as T from "three";

const xyz = (x,y,z) => new T.Vector3(x,y,z);
const position = node => node.getWorldPosition(new T.Vector3());
const rotation = node => node.getWorldQuaternion(new T.Quaternion());
const radians = T.MathUtils.degToRad;

/** Arm directions in model space, right then left, upper arm then forearm.
 * Bake joint rotations so the two engines can use the same poses without runtime IK. */
export function bakeMotion(rig, idle, name, poses, arms) {
  const model = rig.clone(true);
  const joint = name => model.getObjectByName(name);
  const mixer = new T.AnimationMixer(model);
  mixer.clipAction(idle).play();
  mixer.update(0);
  model.updateMatrixWorld(true);

  const bones = [];
  model.traverse(o => { if (o.isBone) bones.push(o); });
  const standing = new Map(bones.map(b => [b, { translation:b.position.clone(), rotation:b.quaternion.clone() }]));
  const pelvis = joint("Hips"), origin = position(pelvis);
  const feet = ["L","R"].map(side => {
    const foot = joint("Foot"+side);
    return {side, ankle:position(foot), orientation:rotation(foot)};
  });

  function orient(b, world) {
    b.quaternion.copy(rotation(b.parent).invert().multiply(world));
    b.updateMatrixWorld(true);
  }
  function aim(from,to,direction) {
    const b=joint(from), current=position(joint(to)).sub(position(b)).normalize();
    const turn=new T.Quaternion().setFromUnitVectors(current,direction.clone().normalize());
    orient(b,turn.multiply(rotation(b)));
  }
  function twist(name,pitch,yaw,roll=0) {
    const b=joint(name);
    const delta=new T.Quaternion().setFromEuler(new T.Euler(radians(pitch),radians(yaw),radians(roll),"YXZ"));
    orient(b,delta.multiply(rotation(b)));
  }
  function plantFoot({side,ankle,orientation},stride,lift) {
    const target=ankle.clone();
    if(side==="L")target.add(xyz(.089*stride,lift,.192*stride));
    const thigh="UpperLeg"+side, shin="LowerLeg"+side, foot="Foot"+side;
    const hip=position(joint(thigh)), knee=position(joint(shin)), ankleNow=position(joint(foot));
    const a=hip.distanceTo(knee), b=knee.distanceTo(ankleNow);
    const axis=target.clone().sub(hip), distance=Math.min(axis.length(),a+b-1e-6);
    axis.normalize();
    const pole=xyz(side==="L"?.36:-.34,0,1);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const along=(a*a-b*b+distance*distance)/(2*distance);
    const kneeVector=axis.multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    aim(thigh,shin,kneeVector);
    aim(shin,foot,target.sub(position(joint(shin))));
    orient(joint(foot),orientation);
  }
  // Rotation interpolation between sparse keys would make the boots slip as
  // the hips turn. Re-solve the legs on the interpolated pelvis at 100 Hz.
  const legBones = feet.flatMap(({side}) => [joint("UpperLeg"+side), joint("LowerLeg"+side), joint("Foot"+side)]);
  const legTimes = [];
  const keys = new Map(bones.map(b=>[b,[]])), hipKeys=[];
  function sampleLegs(start, end, startRotation, endRotation) {
    const steps = Math.ceil((end.t-start.t)*100);
    for (let i=1; i<steps; i++) {
      const t = i/steps;
      const offset = xyz(...start.shift).lerp(xyz(...end.shift),t);
      pelvis.position.copy(pelvis.parent.worldToLocal(offset.add(origin)));
      pelvis.quaternion.slerpQuaternions(startRotation,endRotation,t);
      for (const bone of legBones) bone.quaternion.copy(standing.get(bone).rotation);
      pelvis.updateMatrixWorld(true);
      const stride = T.MathUtils.lerp(start.stride??0,end.stride??0,t);
      const lift = T.MathUtils.lerp(start.lift??0,end.lift??0,t);
      for (const foot of feet) plantFoot(foot,stride,lift);
      legTimes.push(T.MathUtils.lerp(start.t,end.t,t));
      for (const bone of legBones) keys.get(bone).push(bone.quaternion.clone());
    }
  }
  for(const [index,pose] of poses.entries()) {
    for(const [b,rest] of standing) { b.position.copy(rest.translation); b.quaternion.copy(rest.rotation); }
    model.updateMatrixWorld(true);
    if(pose.arm) {
      pelvis.position.copy(pelvis.parent.worldToLocal(origin.clone().add(xyz(...pose.shift))));
      pelvis.updateMatrixWorld(true);
      twist("Hips",0,pose.turn*.30);
      twist("Spine",pose.lean*.42,pose.turn*.23);
      twist("Chest",pose.lean*.58,pose.turn*.30,-pose.turn*.10+(pose.roll??0));
      twist("UpperChest",0,pose.turn*.17);
      twist("Head",-pose.lean*.75+(pose.nod??0),-pose.turn*.76,pose.turn*.08);
      for(const foot of feet) plantFoot(foot,pose.stride??0,pose.lift??0);
      for(const [i,side] of ["R","L"].entries()){
        const upper=xyz(...arms[pose.arm][2*i]), lower=xyz(...arms[pose.arm][2*i+1]);
        aim("UpperArm"+side,"LowerArm"+side,upper);
        aim("LowerArm"+side,"Hand"+side,lower);
        aim("Hand"+side,"Fingers"+side,lower);
      }
      twist("DrapeUpper",pose.hem*.24,-pose.turn*.35);
      twist("DrapeHem",pose.hem,-pose.turn*.24,pose.hem*.26);
    }
    const previous = poses[index-1];
    const legPose = legBones.map(bone=>bone.quaternion.clone());
    for (const b of bones) if (!legBones.includes(b)) keys.get(b).push(b.quaternion.clone());
    hipKeys.push(...pelvis.position.toArray());
    if (previous?.arm && pose.arm) {
      const rotations = keys.get(pelvis);
      sampleLegs(previous,pose,rotations.at(-2),rotations.at(-1));
    }
    legTimes.push(pose.t);
    legBones.forEach((bone,i)=>keys.get(bone).push(legPose[i]));
  }
  const times=poses.map(p=>p.t);
  const tracks=[new T.VectorKeyframeTrack("Hips.position",times,hipKeys)];
  for(const [bone,values] of keys){
    if(values.every(q=>q.angleTo(standing.get(bone).rotation)<1e-5) &&
        !idle.tracks.some(track=>track.name===bone.name+".quaternion")) continue;
    // Keep consecutive keys in the same quaternion hemisphere for all importers.
    for(let i=1;i<values.length;i++) if(values[i-1].dot(values[i])<0){
      const q=values[i]; q.set(-q.x,-q.y,-q.z,-q.w);
    }
    const keyTimes = legBones.includes(bone) ? legTimes : times;
    tracks.push(new T.QuaternionKeyframeTrack(bone.name+".quaternion",keyTimes,values.flatMap(q=>q.toArray())));
  }
  if (poses.some(p=>p.fist))
    tracks.push(new T.NumberKeyframeTrack("CastGold.morphTargetInfluences",times,poses.map(p=>p.fist??0)));
  if (poses.some(p=>p.smile)) {
    const smiles=poses.map(p=>p.smile??0);
    tracks.push(new T.NumberKeyframeTrack("Face.morphTargetInfluences",times,smiles.flatMap(s=>[.04*s,.04*s,s,.96*s,.68*s])));
    tracks.push(new T.NumberKeyframeTrack("Teeth.morphTargetInfluences",times,smiles));
  }
  return new T.AnimationClip(name,times.at(-1),tracks);
}

export function heroicPunch(rig, idle) {
  const arms = {
    gather: [[-.55,-.77,-.32],[.34,.66,.67],[.29,-.74,.61],[-.42,.85,.31]],
    coil:   [[-.54,-.54,-.65],[.40,.85,.35],[.32,-.47,.85],[-.28,.78,.51]],
    drive:  [[-.56,-.56,.60],[.21,.72,.68],[.45,-.58,.69],[-.50,.79,.34]],
    strike: [[-.18,.35,.92],[.17,.28,.95],[.57,-.80,-.14],[-.27,.78,.56]],
    brake:  [[-.31,.13,.94],[.18,.53,.83],[.39,-.80,.39],[-.33,.89,.28]],
    guard:  [[-.52,-.72,.46],[.36,.88,.30],[.39,-.74,.55],[-.41,.84,.35]],
    settle: [[-.39,-.86,.34],[.10,.29,.95],[.37,-.87,.33],[-.07,.26,.96]]
  };
  // Contact sits inside the arena's 260 ms presentation window. The full clip
  // recovers by the next permitted punch (600 ms).
  const poses = [
    {t:0},
    {t:.067,arm:"gather",shift:[-.042,-.054,-.018],turn:-19,lean:-3,hem:0,fist:.78,stride:.20,lift:.025},
    {t:.126,arm:"coil",shift:[-.062,-.115,-.032],turn:-43,lean:-7,hem:5,fist:1,stride:.63,lift:.038},
    {t:.166,arm:"drive",shift:[.008,-.110,.022],turn:-6,lean:6,hem:1,fist:1,stride:1},
    {t:.210,arm:"strike",shift:[.074,-.068,.107],turn:46,lean:16,hem:-9,fist:1,stride:1},
    {t:.242,arm:"strike",shift:[.081,-.070,.114],turn:48,lean:17,hem:-16,fist:1,stride:1},
    {t:.324,arm:"brake",shift:[.057,-.083,.084],turn:26,lean:8,hem:-25,fist:1,stride:1},
    {t:.43,arm:"guard",shift:[.017,-.052,.049],turn:-6,lean:1,hem:6,fist:.83,stride:1},
    {t:.515,arm:"settle",shift:[-.010,-.031,.017],turn:-4,lean:1,hem:2,fist:.40,stride:.5,lift:.036},
    {t:.60}
  ];
  return bakeMotion(rig, idle, "punch", poses, arms);
}
