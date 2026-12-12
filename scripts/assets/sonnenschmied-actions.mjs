import { bakeMotion } from "./sonnenschmied-motion.mjs";

// Directions pair the right elbow and fist, then the left elbow and palm.
const arms = {
  ready:  [[-.43,-.86,.24],[.14,.20,.97],[.40,-.88,.27],[-.12,.14,.98]],
  draw:   [[-.64,-.63,-.43],[.55,.57,.60],[.52,-.83,.20],[-.32,.19,.93]],
  lift:   [[-.78,.10,.61],[.22,.95,.23],[.76,-.64,-.12],[-.53,-.42,.74]],
  sun:    [[-.53,.82,.22],[-.23,.96,.16],[.73,-.60,-.33],[-.71,-.32,.63]],
  salute: [[-.73,-.51,.45],[.84,.49,.21],[.66,-.74,-.08],[-.48,-.55,.68]],
  spread: [[-.89,.23,.39],[-.41,.84,.35],[.91,.13,.39],[.57,.74,.36]],
  forge:  [[-.74,-.41,.53],[.31,.94,.13],[.35,-.84,.41],[-.74,.19,.65]],
  beat:   [[-.18,-.78,.60],[.92,.23,.32],[.20,-.80,.56],[-.85,.05,.52]],
  sway:   [[-.73,-.55,.39],[.23,.56,.80],[.90,-.23,.35],[.21,.95,.23]],
  brace:  [[-.65,-.69,.32],[.56,.36,.75],[.66,-.58,.48],[-.50,.32,.80]],
  press:  [[-.32,-.39,.86],[.27,.20,.94],[.30,-.29,.91],[-.27,.16,.95]],
  shield: [[-.22,-.61,.76],[.70,.71,.10],[.27,-.52,.81],[-.71,.69,.18]],
  recoil: [[-.72,-.38,.58],[.45,.87,.19],[.71,-.32,.62],[-.58,.80,.15]],
  sprint: [[-.57,-.46,-.69],[.09,-.98,.17],[.36,-.44,.82],[-.36,.74,.57]],
  rush:   [[-.39,-.07,-.92],[-.23,-.52,-.82],[.01,-.21,.98],[-.10,.25,.96]],
};

export function forgeActions(rig, idle) {
  const bake = (name, poses) => bakeMotion(rig, idle, name, poses, arms);
  const cheer = bake("cheer", [
    {t:0},
    {t:.13,arm:"draw",shift:[-.03,-.09,0],turn:-23,lean:11,nod:9,hem:-6,fist:.85},
    {t:.25,arm:"lift",shift:[0,-.045,.02],turn:2,lean:0,nod:-9,hem:3,fist:1,smile:.56},
    {t:.37,arm:"sun",shift:[.03,0,0],turn:23,lean:-9,roll:-6,nod:-17,hem:-12,fist:1,smile:1},
    {t:.55,arm:"sun",shift:[.02,-.023,0],turn:17,lean:-4,roll:-3,nod:-11,hem:-19,fist:1,smile:1},
    {t:.85,arm:"sun",shift:[.02,-.01,0],turn:14,lean:-6,roll:-4,nod:-6,hem:2,fist:1,smile:1},
    {t:1.04,arm:"lift",shift:[.01,-.035,0],turn:6,lean:1,hem:-5,fist:1,smile:.93},
    {t:1.18,arm:"salute",shift:[0,-.043,0],turn:-8,lean:4,nod:6,hem:-9,fist:.94,smile:.6},
    {t:1.4}
  ]);
  // Two short beats on the open hand followed by a wide celebratory swing.
  const high = {arm:"forge",shift:[-.058,-.04,0],turn:-18,lean:1,roll:6,hem:-5,fist:1,smile:.82};
  const low = {arm:"beat",shift:[.015,-.132,.039],turn:9,lean:17,nod:11,hem:-12,fist:1,smile:.53};
  const dance = bake("dance", [
    {t:0,...high},
    {t:.16,...low},
    {t:.21,...low,lean:13,hem:-19},
    {t:.39,...high,roll:3,hem:1},
    {t:.56,...low,turn:5},
    {t:.62,...low,lean:11,hem:-18},
    {t:.8,arm:"sway",shift:[.078,-.05,0],turn:26,lean:-4,roll:-10,hem:-4,fist:.42,smile:1},
    {t:1,arm:"spread",shift:[.04,-.015,0],turn:4,lean:-9,roll:-5,nod:-9,hem:-12,smile:1},
    {t:1.19,arm:"spread",shift:[-.062,-.06,0],turn:-18,lean:-4,roll:10,nod:-4,hem:-16,smile:.9},
    {t:1.38,arm:"salute",shift:[-.08,-.102,.017],turn:-26,lean:4,roll:7,hem:-9,fist:.9,smile:.8},
    {t:1.6,...high}
  ]);
  const brace = {arm:"brace",shift:[-.024,-.15,.016],turn:-8,lean:16,hem:-15,stride:.84};
  const push = bake("push", [
    {t:0,...brace},
    {t:.14,arm:"press",shift:[.01,-.117,.114],turn:6,lean:24,hem:-6,stride:.84},
    {t:.25,arm:"press",shift:[.023,-.113,.13],turn:9,lean:25,hem:1,stride:.84},
    {t:.43,arm:"press",shift:[.013,-.13,.098],turn:3,lean:21,hem:-13,stride:.84},
    {t:.64,...brace}
  ]);
  const hit = bake("hit", [
    {t:0},
    {t:.07,arm:"shield",shift:[0,-.06,-.035],turn:-6,lean:9,hem:-7,fist:.8},
    {t:.16,arm:"shield",shift:[-.048,-.13,-.084],turn:-21,lean:-12,nod:15,hem:2,fist:1},
    {t:.24,arm:"recoil",shift:[-.065,-.14,-.095],turn:-25,lean:-7,nod:8,hem:5,fist:1},
    {t:.37,arm:"brace",shift:[-.019,-.098,-.018],turn:-9,lean:12,nod:2,hem:-14,fist:.62},
    {t:.48,arm:"ready",shift:[0,-.03,.01],turn:2,lean:3,hem:-5},
    {t:.55}
  ]);
  // The game moves the root. The lead foot and cape carry the momentum locally.
  const dash = bake("dash", [
    {t:0},
    {t:.09,arm:"draw",shift:[-.04,-.16,-.052],turn:-23,lean:20,hem:-7,fist:.85},
    {t:.16,arm:"sprint",shift:[-.015,-.165,.028],turn:-34,lean:32,hem:-8,fist:1,stride:.44,lift:.065},
    {t:.24,arm:"rush",shift:[.022,-.122,.13],turn:-29,lean:37,hem:12,fist:1,stride:1},
    {t:.31,arm:"rush",shift:[.029,-.138,.147],turn:-21,lean:33,hem:22,fist:1,stride:1},
    {t:.42,arm:"sprint",shift:[.011,-.102,.065],turn:-12,lean:19,hem:12,fist:.7,stride:1},
    {t:.51,arm:"ready",shift:[0,-.048,.021],turn:-5,lean:5,hem:-12,stride:.44,lift:.048},
    {t:.59}
  ]);
  return [cheer, dance, push, hit, dash];
}
