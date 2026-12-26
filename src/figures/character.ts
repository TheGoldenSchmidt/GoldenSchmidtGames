import {RIG_JOINTS} from "./rigJoints";
import * as T from "three";
import { isLabCharacter, isRiggedCharacter, type ClassicCharacterId } from "../../shared/characters";
import { characterKit, riggedFigure } from "../three/riggedFigure";
import { createAnimationPlayer } from "./AnimationPlayer";
import {buildOptimizedFigure} from "./optimizedFigure";
import { getFigure } from "./catalog";

type Clip="attack"|"hit"|"death";
/**
 * Animierte Figur (Skelett) hinter derselben Schnittstelle wie die klassischen Figuren, damit alle
 * 3D-Szenen sie zeigen können. `group.children[0]` ist wie dort der skalierbare Körper.
 */
function riggedCharacter(parent:T.Object3D, selected:string, color:number, light:boolean) {
  const fig=riggedFigure(characterKit(),selected,0,color,1.65,undefined,light), group=new T.Group(), body=new T.Group();
  body.add(fig.group);group.add(body);group.userData.characterId=selected;parent.add(group);
  let lastPunch=false,lastJump=false,lastTime=0,edge=-Infinity,lastSpeed=0;
  return {group,act(clip:Clip,_time:number){fig.play(clip==="attack"?"punch":clip);},revive(){fig.stopShot();},pose(heading:number,speed:number,time:number,jump:number,punch:boolean,reduce:boolean){
    group.rotation.y=heading;
    // `reduce` holds a figure still: a board stops drawing once it has arrived, so it stands at once instead of freezing on the way.
    const arrived=reduce&&speed===0&&lastSpeed>0;lastSpeed=speed;
    const dt=arrived?.25:lastTime?Math.max(0,Math.min(.1,(time-lastTime)/1000)):1/60;lastTime=time;
    if(punch&&!lastPunch)fig.play("punch");
    // Take-off and touch-down; a height flicker shorter than 150 ms (the own prediction meets the room's state) changes nothing.
    if(jump>0!==lastJump){if(time-edge>150)fig.play(jump>0?"jumpStart":"land",jump>0?1:1.4);edge=time;}
    fig.setLoop(jump>0?"air":speed>3.4?"sprint":speed>.25?"jog":"idle",speed/2.6);
    lastPunch=punch;lastJump=jump>0;fig.update(dt);group.userData.animation=fig.group.userData.animation;group.userData.stride=fig.group.userData.stride;
  }};
}

/**
 * Figurenanimationen bleiben innerhalb der Spielposition; Physik und Namensschild gehören zum äußeren Objekt.
 * `light`: weniger Dreiecke, für Szenen, die mehrere Figuren klein zeigen.
 */
export function figureCharacter(parent:T.Object3D, selected:string, color=0x57e4cb, light=false) {
  if(isRiggedCharacter(selected)||isLabCharacter(selected))return riggedCharacter(parent,selected,color,light);
  const data=getFigure(selected as ClassicCharacterId), built=buildOptimizedFigure(data);
  const group=new T.Group();group.userData.characterId=selected;parent.add(group);group.add(built.root);
  const options={reducedMotion:false,idleWeight:1,extraParts:Object.values(RIG_JOINTS).flat()},player=createAnimationPlayer(built.parts,data.animations??{},options);
  const part=(...ids:string[])=>ids.map(id=>built.parts.get(id)).find(Boolean);
  const legs=[part(...RIG_JOINTS.leftLeg),part(...RIG_JOINTS.rightLeg)],arms=[part(...RIG_JOINTS.leftArm),part(...RIG_JOINTS.rightArm)];
  const feet=[part(...RIG_JOINTS.leftFoot),part(...RIG_JOINTS.rightFoot)].map((foot,index)=>foot&&!legs[index]?.getObjectById(foot.id)?foot:undefined);
  let lastPunch=false,lastJump=false,lastTime=0,walk=0,hit=0,wheel=0,air=0;
  return {group,act(clip:Clip,time:number){if(!options.reducedMotion&&data.animations?.[clip])player.play(clip,time);},revive(){player.reset();},pose(heading:number,speed:number,time:number,jump:number,punch:boolean,reduce:boolean){
    group.rotation.y=heading;options.reducedMotion=reduce;
    const dt=lastTime?Math.max(0,Math.min(.1,(time-lastTime)/1000)):1/60;lastTime=time;
    walk+=((reduce?0:Math.min(1,speed/4.8))-walk)*(1-Math.exp(-dt*12));
    hit+=((punch&&!reduce?1:0)-hit)*(1-Math.exp(-dt*(punch?24:12)));options.idleWeight=1-walk*.7;
    air+=((jump>0&&!reduce?1:0)-air)*(1-Math.exp(-dt*14));
    wheel+=reduce?0:speed*dt*3;
    if(reduce)player.reset();
    else {if(punch&&!lastPunch)player.play("attack",time);if(jump>0&&!lastJump&&data.animations?.jump)player.play("jump",time);}
    player.update(time);lastPunch=punch;lastJump=jump>0;
    const swing=reduce?0:Math.sin(time*.014)*walk*.65;
    group.userData.stride=swing;
    if(legs[0])legs[0].rotation.x+=swing;
    if(legs[1])legs[1].rotation.x-=swing;
    for(const [index,foot] of feet.entries())if(foot){const step=swing*(index===0?1:-1);foot.position.y+=Math.max(0,step)*.12;foot.position.z+=step*.1;}
    if(arms[0])arms[0].rotation.x-=swing*.7;
    if(arms[1])arms[1].rotation.x+=-hit*1.25+swing*.7*(1-hit);
    for(const id of RIG_JOINTS.wheels){const joint=built.parts.get(id);if(joint)joint.rotation.x+=wheel;}
    built.root.rotation.x-=air*.08;
    if(!reduce&&!legs.some(Boolean)&&!feet.some(Boolean)&&!RIG_JOINTS.wheels.some(id=>built.parts.has(id)))built.root.rotation.z+=Math.sin(time*.007)*walk*.05;
    if(!reduce)built.root.position.y+=Math.abs(Math.sin(time*.014))*walk*.035;
  }};
}
