/** Legacy CC0 actions used by the web library and Unity weapon/prop states. */
/** Library clip → name in fight_anims.glb (none of them is in anims.glb). */
export const FIGHT_CLIPS = {
  Punch_Cross: "cross", Melee_Hook: "hook", Pistol_Aim_Up: "aimUp", TreeChopping_Loop: "hammer",
  Idle_Shield_Loop: "shield", Idle_Shield_Break: "shieldBreak", Zombie_Idle_Loop: "dizzy",
  NinjaJump_Start: "ninjaStart", NinjaJump_Idle_Loop: "ninjaAir", NinjaJump_Land: "ninjaLand",
  LayToIdle: "getUp", Hit_Head: "hitHead", PickUp_Table: "pickUp", OverhandThrow: "throw", Consume: "drink",
  Sword_Regular_A: "sword1", Sword_Regular_B: "sword2", Sword_Regular_C: "sword3", Sword_Attack: "swordAttack",
  Sword_Dash: "swordDash", Sword_Idle: "swordIdle", Sword_Block: "swordBlock",
  Pistol_Idle_Loop: "pistolIdle", Pistol_Shoot: "pistolShoot", Pistol_Reload: "pistolReload", Spell_Simple_Shoot: "spellShoot"
};
/** Keys at most every 50 ms (first and last kept), as in anims.glb. */
export function thinKeys(track) {
  const stride = track.getValueSize(), times = [], values = []; let last = -1;
  for (let i = 0; i < track.times.length; i++) if (i === 0 || i === track.times.length - 1 || track.times[i] - last >= .05) {
    times.push(track.times[i]); last = track.times[i];
    for (let k = 0; k < stride; k++) values.push(track.values[i * stride + k]);
  }
  return new track.constructor(track.name, times, values);
}
/** Body rotations plus root/pelvis position, no finger tips or leaf bones (as anims.glb). */
const skip = bone => /(index|middle|ring|pinky|thumb)_0[2-4]|_leaf_/.test(bone);
function thin(clip) {
  clip.tracks = clip.tracks.filter(t => { const [bone, prop] = t.name.split("."); return !skip(bone) && (prop === "quaternion" || (prop === "position" && /^(root|pelvis)$/.test(bone))); }).map(thinKeys);
  return clip;
}

export function libraryClips(libraries, names = Object.values(FIGHT_CLIPS)) {
  return Object.entries(FIGHT_CLIPS).filter(([, name]) => names.includes(name)).map(([source, name]) => {
    const clip = libraries.flatMap(l => l.animations).find(a => a.name === source || a.name.endsWith(`|${source}`));
    if (!clip) throw new Error(`Animation fehlt: ${source}`);
    const copy = thin(clip.clone()); copy.name = name;
    return copy;
  });
}
