import { RIGGED_LOOPS, RIGGED_SHOTS } from "../figures/riggedAnimations";
import * as T from "three";
import { GLTFLoader, type GLTF, type GLTFLoaderPlugin, type GLTFParser } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ADMIN_CHARACTERS, isAdminCharacter, isRiggedCharacter, RIGGED_CHARACTERS, type RiggedCharacterId } from "../../shared/characters";
import { Body as SolidBody, solveTrack, type SolvedTrack } from "./bodySolver";
import { clothChains } from "./clothChains";
import { clothing, clothSurface, type Garment } from "./garments";

/**
 * Rigged, animated characters. Humans are Quaternius Universal Base Characters
 * (CC0) with hairstyles, outfits painted by garment region, loose clothing as
 * an own cloth layer (see garments.ts), optional comic shading and accessories; "Bolt" and "Glubschi" are own designs built from
 * primitives on the same 65-bone skeleton. All share the clips of the Universal
 * Animation Library 1 and 2 (built by scripts/assets/build-characters.mjs).
 * Own models ("Wikinger Max") bring their own skeleton and clips (built by
 * scripts/assets/build-own-figures.mjs); the game states use their nearest clip.
 */
export type LoopState = "idle" | "jog" | "sprint" | "push" | "air" | "slide" | "dance" | "climb" | "hang" | "crouch" | "crouchWalk" | "drive";
/** `jump` is a whole jump in place (own models only; the games use jumpStart, air and land). */
export type OneShot = "dash" | "hit" | "hitLight" | "jumpStart" | "land" | "slideStart" | "cheer" | "roll" | "punch" | "death" | "jump" | "taunt" | "present";
// Every one-shot plays once and holds its last frame; a record, so a new OneShot fails to compile until listed.
const ONE_SHOT: Record<OneShot, true> = { dash: true, hit: true, hitLight: true, jumpStart: true, land: true, slideStart: true, cheer: true, roll: true, punch: true, death: true, jump: true, taunt: true, present: true };
const ONE_SHOTS: readonly string[] = Object.keys(ONE_SHOT);

type Body = "m" | "f";
type Letter = "G" | "£";
/** A garment colour: fixed, or the player's colour. */
type Paint = number | "player";
interface Outfit {
  shirt?: Paint; sleeves?: Paint; shorts?: Paint; legs?: Paint; shoes?: Paint; gloves?: Paint;
  /** Widening along the normal in metres per region (shirt, sleeves, shorts, legs). */
  wide?: [number, number, number, number];
  /** 0 keeps the skin's painted shading under the colour, 1 is plain cloth. */
  flat?: number;
}
interface Human {
  kind: "human"; body: Body; skin: "light" | "dark"; hair?: string; beard?: boolean;
  /** The hair texture is greyscale (the source tints it in the engine); this is the tint. */
  hairColor: number;
  /** Without an outfit the underwear takes the player colour. */
  outfit?: Outfit;
  /** Comic look: stepped shading and a dark outline. */
  toon?: boolean;
  /** Bone scales for stylised proportions. */
  scale?: { head?: number; hands?: number; feet?: number };
  /** Loose clothing as a cloth layer over the body: hoodie (with `trim` for hem, cuffs and hood) and trousers with a side stripe. */
  wear?: { hoodie?: Paint; trim?: Paint; pants?: Paint; stripe?: Paint };
  /** Gold chain with a big letter pendant: heavy links (`heavy`) or a fine chain. */
  chain?: { letter: Letter; heavy?: boolean };
  accessories?: ("cap" | "shades" | "emblem" | "mask" | "beanie" | "sneakers")[];
}
interface Built { kind: "robot" | "monster" }
/**
 * Own model with its own skeleton, clips and colour palette: public/models/<file>.glb and tex/<file>.png,
 * built from `source` (path in the repository). `skeleton` names the figure whose rig and clips it shares,
 * `rig` describes an own rig in one line; `parts` names pieces taken from elsewhere, with their licence.
 * `textured`: its own materials and textures inside the file (no palette). `tint`: its material of that name
 * takes the player colour.
 */
interface Own { kind: "own"; file: string; source: string; by?: string; skeleton?: string; rig?: string; parts?: string; textured?: boolean; tint?: boolean }
type Spec = Human | Built | Own;

export const RIGGED_SPECS: Record<RiggedCharacterId, Spec> = {
  rig_jonas: { kind: "human", body: "m", skin: "light", hair: "simpleparted", hairColor: 0x6b4423 },
  rig_amara: { kind: "human", body: "f", skin: "dark", hair: "buns", hairColor: 0x2b1d16 },
  rig_malik: { kind: "human", body: "m", skin: "dark", hair: "buzzed", beard: true, hairColor: 0x1f1714 },
  rig_lena: { kind: "human", body: "f", skin: "light", hair: "long", hairColor: 0xe0b85c },
  rig_erik: { kind: "human", body: "m", skin: "light", hair: "buzzed", beard: true, hairColor: 0xb4532a },
  rig_zoe: { kind: "human", body: "f", skin: "dark", hair: "buzzedfemale", hairColor: 0xe07a24 },
  // Rapper: oversized hoodie in the player colour, wide dark jeans, sneakers, cap, shades, heavy gold chain with a big G.
  rig_mc_goldie: { kind: "human", body: "m", skin: "dark", hair: "buzzed", beard: true, hairColor: 0x1a1412,
    outfit: { shirt: 0x1d1f2b, shorts: 0x27335a, legs: 0x27335a, shoes: 0xfff9ed, flat: 1 },
    wear: { hoodie: "player", pants: 0x27335a }, chain: { letter: "G", heavy: true }, accessories: ["cap", "shades", "sneakers"] },
  // Comic heroine in the game's palette: big head and hands, stepped shading, outline.
  rig_kiki_komet: { kind: "human", body: "f", skin: "light", hair: "buns", hairColor: 0xff5fa8, toon: true, scale: { head: 1.3, hands: 1.35, feet: 1.25 },
    outfit: { shirt: "player", shorts: 0x6544e8, legs: 0xffe44e, shoes: 0xffe44e, gloves: 0xffe44e, wide: [.012, 0, .012, .02], flat: 1 }, accessories: ["emblem", "mask"] },
  // Second rapper: light oversized hoodie, track pants in the player colour, beanie, fine gold chain with a big £.
  rig_lil_schmidt: { kind: "human", body: "m", skin: "light", hair: "buzzed", beard: true, hairColor: 0x7a4a24,
    outfit: { shirt: 0xfff9ed, shorts: "player", legs: "player", shoes: 0xfff9ed, flat: 1 },
    wear: { hoodie: 0xece6da, trim: "player", pants: "player", stripe: 0xfff9ed }, chain: { letter: "£" }, accessories: ["beanie", "sneakers"] },
  rig_bolt: { kind: "robot" },
  rig_glubschi: { kind: "monster" },
  // Viking with horned helmet, purple jacket and belt bag on an own 21-bone rig (fixed colours).
  rig_max: { kind: "own", file: "max_hornhelm", source: "src/3DModels/Max Hornhelm/Max_Hornhelm.fbx", by: "Codex" },
  rig_sonnenschmied: { kind: "own", textured: true, file: "TheGoldenSchmidt_Sonnenschmied_Mobile", source: "scripts/assets/build-sonnenschmied.mjs", by: "Codex", rig: "Max-Rig mit zwei Tuch- und zwei Augenknochen", parts: "Körper und Kopf nach Quaternius (CC0)" }
};
/**
 * Design variants for comparison, shown in the developer gallery. Those in `ADMIN_CHARACTERS`
 * (shared/characters.ts) admins may choose in games, which load their files then; of the others
 * the games never load a file and show a base human instead.
 * Files in models/lab/, not precached.
 */
export const LAB_FIGURES = [
  ...ADMIN_CHARACTERS.filter(c => c.id !== "lab_mili"),
  { id: "lab_lil_forge", name: "Lil Schmidt (Claude)" },
  { id: "lab_max_claude", name: "Wikinger Max (Claude)" },
  { id: "lab_max_q", name: "Wikinger Max (Q-Kopf)" },
  ...ADMIN_CHARACTERS.filter(c => c.id === "lab_mili")
] as const;
export type LabFigureId = typeof LAB_FIGURES[number]["id"];
export type FigureId = RiggedCharacterId | LabFigureId;
export const isLabFigure = (value: unknown): value is LabFigureId => LAB_FIGURES.some(f => f.id === value);
/** Figures of the forge (scripts/assets/forge): modelled in Python with Blender, painted from baked maps, on Max' skeleton. */
export const FORGE_FIGURES: readonly LabFigureId[] = ["lab_schmidt_forge", "lab_max_forge", "lab_lil_forge", "lab_kroesus"];
/** Design variants only admins see in the gallery (developers do not). Whom admins may choose in games: `ADMIN_CHARACTERS`. */
export const ADMIN_ONLY: readonly LabFigureId[] = ["lab_mili"];
const FORGE_HEAD = "Kopf nach Universal Base Characters von Quaternius (CC0), umgeformt; Körper, Kleidung und Texturen eigene Formen";
export const FIGURE_SPECS: Record<FigureId, Spec> = {
  ...RIGGED_SPECS,
  // The forge figures stand on Max' skeleton, so all clips for it fit; a cape hangs on bone chains of its own (`clothChains`).
  lab_schmidt_forge: { kind: "own", file: "lab/schmidt_forge", source: "scripts/assets/forge/schmidt.py", by: "Claude", textured: true,
    rig: "Skelett von Wikinger Max plus Schulterplatte und zwölf Umhangknochen", parts: FORGE_HEAD },
  lab_max_forge: { kind: "own", file: "lab/wikinger_forge", source: "scripts/assets/forge/wikinger.py", by: "Claude", textured: true, skeleton: "Wikinger Max", parts: FORGE_HEAD },
  lab_lil_forge: { kind: "own", file: "lab/lil_forge", source: "scripts/assets/forge/lil.py", by: "Claude", textured: true, tint: true, skeleton: "Wikinger Max", parts: FORGE_HEAD },
  lab_kroesus: { kind: "own", file: "lab/kroesus", source: "scripts/assets/forge/kroesus.py", by: "Claude", textured: true,
    rig: "Skelett von Wikinger Max plus Schulterplatte und zwölf Umhangknochen", parts: FORGE_HEAD },
  // Viking Max modelled independently from the photo by Claude, on the rig of rig_max (same clips).
  lab_max_claude: { kind: "own", file: "lab/max_claude", source: "scripts/assets/build-max-claude.mjs", by: "Claude", skeleton: "Wikinger Max" },
  // The same, but with the head of Quaternius' base character, reshaped and repainted after the photos.
  lab_max_q: { kind: "own", file: "lab/max_claude_q", source: "scripts/assets/build-max-claude.mjs --quaternius-kopf", by: "Claude", skeleton: "Wikinger Max", parts: "Kopf aus Universal Base Characters von Quaternius (CC0), umgeformt und neu bemalt" },
  // Codex' Mili reworked by Claude: his body, face, dress and hair with their materials, on Max' prototype skeleton plus
  // two breast bones that swing along (`breastSprings`); Codex' standing, Claude's other clips.
  lab_mili: { kind: "own", file: "lab/mili", source: "scripts/assets/build-mili.mjs", by: "Claude", textured: true,
    rig: "Prototyp-Skelett von Wikinger Max plus zwei Brustknochen, die beim Bewegen nachfedern; Stehen von Codex, die übrigen Animationen von Claude",
    parts: "Körper, Kleid und Schmuck aus Codex’ Fassung (MakeHuman, CC0), umgeformt; Gesicht und Bob nach einem Foto, eigene Formen und Texturen" }
};
/**
 * Default for own models with idle, run, jump and punch plus pieces of the jump (jumpStart,
 * air, land: without the hip rise, the games' physics lifts the figure). Jogging
 * and sprinting use `run` (`rate` scales the tempo). Every other state stands:
 * loops use `idle`, one-shots a short standing pose (`STAND`), then the loop resumes.
 */
export const OWN_LOOPS: Record<LoopState, { clip: string; rate?: number }> = {
  idle: { clip: "idle" }, jog: { clip: "run" }, sprint: { clip: "run", rate: 1.3 }, air: { clip: "air" },
  push: { clip: "idle" }, crouchWalk: { clip: "idle" }, climb: { clip: "idle" }, slide: { clip: "idle" }, hang: { clip: "idle" }, dance: { clip: "idle" }, crouch: { clip: "idle" }, drive: { clip: "idle" }
};
/** A missing clip (e.g. Max's taunt in the Codex style) falls back to standing. */
export const OWN_SHOTS: Partial<Record<OneShot, string>> = { jump: "jump", jumpStart: "jumpStart", land: "land", punch: "punch", taunt: "taunt" };
/** Standing as a one-shot (seconds of the idle clip) for actions an own model has no clip for. */
const STAND = { clip: "stand", seconds: .6 };
export const OWN_SHOWN: { loops: LoopState[]; shots: OneShot[] } = { loops: ["idle", "jog", "air"], shots: ["jump", "jumpStart", "land", "punch", "taunt"] };
const SUN_SHOWN: typeof OWN_SHOWN = {
  loops: ["idle", "jog", "sprint", "air", "push", "dance"],
  shots: ["jump", "jumpStart", "land", "punch", "dash", "hit", "cheer", "present"]
};
export const ownShown = (id: FigureId) => id === "rig_sonnenschmied" ? SUN_SHOWN : OWN_SHOWN;
export function ownLoopClip(id: FigureId, state: LoopState) {
  if (id === "rig_sonnenschmied") {
    if (state === "jog") return "walk";
    if (state === "dance" || state === "push") return state;
  }
  return OWN_LOOPS[state].clip;
}
export const ownShotClip = (id: FigureId, state: OneShot) =>
  ownShown(id).shots.includes(state) ? state : OWN_SHOTS[state];
/** Players without a rigged choice get one of the six base humans by colour slot. */
export const BASE_HUMANS: readonly RiggedCharacterId[] = ["rig_jonas", "rig_amara", "rig_malik", "rig_lena", "rig_erik", "rig_zoe"];
/** The rigged character a player shows: the chosen one, or a base human by slot. */
export const riggedIdFor = (chosen: unknown, slot: number): RiggedCharacterId => isRiggedCharacter(chosen) ? chosen : BASE_HUMANS[((slot % BASE_HUMANS.length) + BASE_HUMANS.length) % BASE_HUMANS.length];
/** The figure a game with skeletons shows: as `riggedIdFor`, plus the drafts admins may choose. */
export const playedIdFor = (chosen: unknown, slot: number): FigureId => isAdminCharacter(chosen) ? chosen : riggedIdFor(chosen, slot);
const HAIRS = ["simpleparted", "buns", "buzzed", "long", "buzzedfemale", "beard"] as const;

/** A loaded own model; `textured` keeps the materials of its file. */
export interface OwnModel { scene: T.Object3D; clips: T.AnimationClip[]; materials: Record<string, T.Material>; textured?: boolean }
/**
 * Another set of clips for an own model (the gallery compares animation styles): named like
 * the model's own clips (`OWN_LOOPS`/`OWN_SHOTS` apply), or `byState` after the game states
 * like the clips of the shared kit. Missing states stand, as for the model's own clips.
 */
export interface ClipSet { clips: T.AnimationClip[]; byState: boolean }
/** Clips plus the standing one-shot cut from their `idle`. */
export const withStand = (clips: T.AnimationClip[]) => {
  const idle = clips.find(c => c.name === "idle")!;
  return [...clips, new T.AnimationClip(STAND.clip, Math.min(STAND.seconds, idle.duration), idle.tracks)];
};
export interface CharacterKit {
  bodies: Record<Body, GLTF>;
  hairs: Record<string, GLTF>;
  /** Bare skeleton that carries the clips; base of the built characters. */
  rig: T.Object3D;
  clips: T.AnimationClip[];
  textures: Record<string, T.Texture>;
  /** Own models loaded so far, by file (see `loadCharacterKit`). */
  own: Record<string, OwnModel>;
}

const ownPending = new Map<string, Promise<OwnModel>>();
/** An own model with its palette (fabric matt, hardware such as helmet, buckles and eyes a little glossy) or its own materials. */
function loadOwn(file: string, ownMaterials = false): Promise<OwnModel> {
  let request = ownPending.get(file);
  if (!request) {
    const base = `${import.meta.env.BASE_URL}models/`;
    request = ownMaterials ? new GLTFLoader().register(embeddedImages).loadAsync(`${base}${file}.glb`).then(gltf => texturedModel(gltf.scene, gltf.animations))
      : Promise.all([new GLTFLoader().loadAsync(`${base}${file}.glb`), new T.TextureLoader().loadAsync(`${base}tex/${file}.png`)])
        .then(([gltf, map]) => ownModel(gltf.scene, gltf.animations, map));
    ownPending.set(file, request);
    request.catch(() => ownPending.delete(file));
  }
  return request;
}

/** An own model from its loaded file: palette materials and the standing one-shot added. */
export function ownModel(scene: T.Object3D, clips: T.AnimationClip[], map: T.Texture | null): OwnModel {
  if (map) {
    // UVs keep the source's orientation. Flat palette cells: no blending between neighbouring colours.
    // A painted texture (face details; marked `paintedTexture` in the model's extras) is filtered smoothly,
    // its palette cells are wide enough not to bleed.
    let painted = false;
    scene.traverse(o => { painted ||= o.userData.paintedTexture === true; });
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = painted ? T.LinearFilter : T.NearestFilter;
    map.minFilter = painted ? T.LinearMipmapLinearFilter : T.NearestFilter;
    map.generateMipmaps = painted;
  }
  const materials: Record<string, T.Material> = {
    fabric: new T.MeshStandardMaterial({ name: "fabric", map, roughness: .78, metalness: 0 }),
    hardware: new T.MeshStandardMaterial({ name: "hardware", map, roughness: .38, metalness: .15 }),
    skin: new T.MeshStandardMaterial({ name: "skin", map, roughness: .62, metalness: 0 }),
    hair: new T.MeshStandardMaterial({ name: "hair", map, roughness: .5, metalness: 0 })
  };
  return { scene, clips: withStand(clips), materials };
}

const FILTERS: Record<number, T.MagnificationTextureFilter | T.MinificationTextureFilter> = { 9728: T.NearestFilter, 9729: T.LinearFilter, 9984: T.NearestMipmapNearestFilter, 9985: T.LinearMipmapNearestFilter, 9986: T.NearestMipmapLinearFilter, 9987: T.LinearMipmapLinearFilter };
const WRAPS: Record<number, T.Wrapping> = { 33071: T.ClampToEdgeWrapping, 33648: T.MirroredRepeatWrapping, 10497: T.RepeatWrapping };
/**
 * Images inside a .glb, decoded straight from its bytes. GLTFLoader would read them through blob: URLs,
 * which the app's content security policy allows neither to fetch nor to show (textures would stay white).
 */
function embeddedImages(parser: GLTFParser): GLTFLoaderPlugin {
  const cache = new Map<number, Promise<T.Texture>>();
  return {
    name: "gsg_embedded_images",
    loadTexture(index) {
      const json = parser.json, def = json.textures[index], image = def?.source === undefined ? undefined : json.images?.[def.source];
      if (image?.bufferView === undefined || typeof createImageBitmap !== "function") return null;
      let request = cache.get(index);
      if (!request) {
        request = parser.getDependency("bufferView", image.bufferView)
          .then((bytes: ArrayBuffer) => createImageBitmap(new Blob([bytes], { type: image.mimeType }), { premultiplyAlpha: "none" }))
          .then(bitmap => {
            const texture = new T.Texture(bitmap), sampler = json.samplers?.[def.sampler] ?? {};
            texture.flipY = false; texture.name = def.name || image.name || "";
            texture.magFilter = (FILTERS[sampler.magFilter] ?? T.LinearFilter) as T.MagnificationTextureFilter;
            texture.minFilter = (FILTERS[sampler.minFilter] ?? T.LinearMipmapLinearFilter) as T.MinificationTextureFilter;
            texture.wrapS = WRAPS[sampler.wrapS] ?? T.RepeatWrapping; texture.wrapT = WRAPS[sampler.wrapT] ?? T.RepeatWrapping;
            texture.generateMipmaps = texture.minFilter !== T.NearestFilter && texture.minFilter !== T.LinearFilter;
            texture.needsUpdate = true;
            parser.associations.set(texture, { textures: index });
            return texture;
          });
        cache.set(index, request);
      }
      return request;
    }
  };
}

/** A model with its own materials (`textured`): they stay; clip names start in lower case (Idle → idle) for `OWN_LOOPS`. */
export function texturedModel(scene: T.Object3D, clips: T.AnimationClip[]): OwnModel {
  for (const clip of clips) clip.name = clip.name.charAt(0).toLowerCase() + clip.name.slice(1);
  return { scene, clips: withStand(clips), materials: {}, textured: true };
}

let pending: Promise<CharacterKit> | undefined, ready: CharacterKit | undefined;
/**
 * Loads bodies, hairstyles, clips and textures once (precached by the service worker),
 * plus the own models of the given characters (each only when one of them is chosen).
 * Design variants (`LAB_FIGURES`) load only with `lab` (the developer gallery), except those admins may choose.
 */
export async function loadCharacterKit(ids: readonly unknown[] = [], { lab = false } = {}): Promise<CharacterKit> {
  const wanted = ids.filter((id): id is FigureId => isRiggedCharacter(id) || isAdminCharacter(id) || (lab && isLabFigure(id)));
  const owns = new Map(wanted.map(id => FIGURE_SPECS[id]).flatMap(spec => spec.kind === "own" ? [[spec.file, Boolean(spec.textured)] as const] : []));
  const files = [...owns.keys()];
  const [kit, ...models] = await Promise.all([loadShared(), ...files.map(file => loadOwn(file, owns.get(file)))]);
  files.forEach((file, i) => { kit.own[file] = models[i]; });
  return kit;
}
function loadShared(): Promise<CharacterKit> {
  pending ??= (async () => {
    const base = `${import.meta.env.BASE_URL}models/`, gltf = new GLTFLoader(), tex = new T.TextureLoader();
    const texture = async (name: string, color = true) => {
      const t = await tex.loadAsync(`${base}tex/${name}`);
      t.flipY = false; t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 2; return t;
    };
    const [m, f, anims, ...hairs] = await Promise.all([gltf.loadAsync(`${base}body_m.glb`), gltf.loadAsync(`${base}body_f.glb`), gltf.loadAsync(`${base}anims.glb`), ...HAIRS.map(h => gltf.loadAsync(`${base}hair_${h}.glb`))]);
    const names = ["body_m_light.jpg", "body_m_dark.jpg", "body_f_light.jpg", "body_f_dark.jpg", "hair_1.jpg", "hair_2.jpg", "eye.jpg"];
    const loaded = await Promise.all([...names.map(n => texture(n)), texture("outfit_m.png", false), texture("outfit_f.png", false)]);
    const textures = Object.fromEntries([...names, "outfit_m.png", "outfit_f.png"].map((n, i) => [n, loaded[i]]));
    // Holding on to a ledge: one frame of the climbing cycle (one hand high, feet on the wall).
    const climb = anims.animations.find(c => c.name === "climb"), hang = climb ? T.AnimationUtils.subclip(climb, "hang", 10, 11, 30) : undefined;
    ready = { bodies: { m, f }, hairs: Object.fromEntries(HAIRS.map((h, i) => [h, hairs[i]])), rig: anims.scene, clips: hang ? [...anims.animations, hang] : anims.animations, textures, own: {} };
    return ready;
  })().catch(error => { pending = undefined; throw error; });
  return pending;
}
/** The kit after `loadCharacterKit()` resolved (scenes preload it); throws otherwise. */
export function characterKit(): CharacterKit { if (!ready) throw new Error("Animierte Figuren werden noch geladen."); return ready; }

export interface RiggedFigure {
  group: T.Group;
  /** Height of the scaled figure in world units. */
  height: number;
  setLoop(state: LoopState, speed?: number): void;
  /** One-shot action; `speed` scales its playback, `from` skips its start (seconds). */
  play(action: OneShot, speed?: number, from?: number): void;
  /** Ends a running one-shot early and fades back to the loop (e.g. on landing). */
  stopShot(): void;
  /** Optionally sample the active external clip at a normalized phase of the game action. */
  update(dt: number, phase?: number): void;
  /** Keeps arms and legs of previewed clips out of the own body from now on (bodySolver.ts); measures the body the first time. */
  setSolid(on: boolean): SolidBody | undefined;
  /** The parts of `update`, for scenes that solve several figures together: the clip's pose, the limbs out of the body, then everything that hangs on it. */
  pose(dt: number, phase?: number): void;
  free(): void;
  settle(dt: number): void;
  /** Shows the chosen looks of an own model that brings some (`looksOf`); others ignore it. */
  setLook(choice: LookChoice): void;
  dispose(): void;
}

/**
 * Ways an own model can look, from its root's `looks` extras (scripts/assets/build-mili.mjs): groups of options,
 * the first shown on load. An option shows or hides meshes (by name), moves the base-colour map of materials
 * (by name; offset in UV) and sets colours (linear RGB).
 */
export interface LookOption { id: string; name: string; swatch?: string; show?: string[]; hide?: string[]; maps?: Record<string, [number, number]>; colors?: Record<string, [number, number, number]> }
export interface LookGroup { id: string; name: string; options: LookOption[] }
/** Chosen option per look group; a group left out shows its first option. */
export type LookChoice = Record<string, string>;
/** The looks a model brings (none for most). */
export function looksOf(model: T.Object3D): LookGroup[] {
  let looks: LookGroup[] = [];
  model.traverse(o => { if (Array.isArray(o.userData.looks)) looks = o.userData.looks as LookGroup[]; });
  return looks;
}
/**
 * Applies looks to a figure's model. Materials a look changes become the figure's own copies (`owned`), their maps
 * copies that share the image, so the loaded file and other figures keep theirs.
 */
function looker(model: T.Object3D, owned: { materials: T.Material[]; textures: T.Texture[] }): ((choice: LookChoice) => void) | undefined {
  const looks = looksOf(model);
  if (!looks.length) return undefined;
  const meshes = new Map<string, T.Mesh>(), byMaterial = new Map<string, T.Mesh[]>();
  model.traverse(o => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as T.Material).name;
    meshes.set(mesh.name, mesh); byMaterial.set(name, [...(byMaterial.get(name) ?? []), mesh]);
  });
  const own = new Map<string, T.MeshStandardMaterial>();
  for (const name of new Set(looks.flatMap(g => g.options.flatMap(o => [...Object.keys(o.maps ?? {}), ...Object.keys(o.colors ?? {})])))) {
    const users = byMaterial.get(name);
    if (!users) continue;
    const material = (users[0].material as T.MeshStandardMaterial).clone();
    if (material.map) { material.map = material.map.clone(); owned.textures.push(material.map); }
    owned.materials.push(material); own.set(name, material);
    for (const mesh of users) mesh.material = material;
  }
  return choice => {
    for (const group of looks) {
      const option = group.options.find(o => o.id === choice[group.id]) ?? group.options[0];
      for (const name of option.hide ?? []) { const mesh = meshes.get(name); if (mesh) mesh.visible = false; }
      for (const name of option.show ?? []) { const mesh = meshes.get(name); if (mesh) mesh.visible = true; }
      for (const [name, offset] of Object.entries(option.maps ?? {})) own.get(name)?.map?.offset.fromArray(offset);
      for (const [name, rgb] of Object.entries(option.colors ?? {})) own.get(name)?.color.setRGB(rgb[0], rgb[1], rgb[2], T.LinearSRGBColorSpace);
    }
  };
}

/**
 * Breasts of own models (bones `BreastL`/`BreastR`): a damped spring each, lagging behind the
 * chest and swinging back (frequency in Hz, damping ratio, largest swing in radians). Soft and
 * lightly damped, so each step of jogging and sprinting bounces them visibly (Mili: about 3.5 cm
 * at the front); damped enough that the steps do not build up; jumps and blows swing further,
 * eased into `maxAngle`. The tip comes from the bone's `spring` extras (its frame), else 10 cm ahead.
 */
export const BREAST_SPRING = { hz: 3, damping: .38, maxAngle: .38 };

/**
 * Helper bones that turn part of the way with another bone (`follow` extras: { bone, share }; both under the same
 * parent): Mili's GluteL/R turn two thirds as far as each thigh, so the bottom bends gently with a step. Part of the body
 * animation (also with reduced motion); call after the animation pose each frame.
 */
export function followers(model: T.Object3D): (() => void) | undefined {
  const pairs: { bone: T.Bone; target: T.Bone; share: number; rest: T.Quaternion; from: T.Quaternion }[] = [];
  model.traverse(o => {
    const follow = o.userData.follow as { bone?: string; share?: number } | undefined, target = follow?.bone ? model.getObjectByName(follow.bone) as T.Bone | undefined : undefined;
    if ((o as T.Bone).isBone && target?.isBone) pairs.push({ bone: o as T.Bone, target, share: follow?.share ?? .5, rest: o.quaternion.clone(), from: target.quaternion.clone().invert() });
  });
  if (!pairs.length) return undefined;
  const turn = new T.Quaternion(), part = new T.Quaternion();
  return () => {
    for (const p of pairs) {
      turn.copy(p.from).multiply(p.target.quaternion);
      p.bone.quaternion.copy(p.rest).multiply(part.identity().slerp(turn, p.share));
    }
  };
}

/**
 * The springs of a model's breast bones, or none. Call after the animation pose each frame;
 * the bone's rotation then swings towards its lagging tip. A jump of the tip (a figure placed
 * elsewhere) starts the spring anew.
 */
export function breastSprings(model: T.Object3D): ((dt: number) => void) | undefined {
  const bones: T.Bone[] = [];
  model.traverse(o => { if ((o as T.Bone).isBone && /^Breast[LR]$/.test(o.name)) bones.push(o as T.Bone); });
  if (!bones.length) return undefined;
  const w = 2 * Math.PI * BREAST_SPRING.hz, k = w * w, c = 2 * BREAST_SPRING.damping * w;
  const state = bones.map(bone => {
    const tip = bone.userData.spring?.tip as number[] | undefined;
    return { bone, rest: bone.quaternion.clone(), tip: tip ? new T.Vector3().fromArray(tip) : new T.Vector3(0, 0, .1), pos: new T.Vector3(), vel: new T.Vector3(), last: new T.Vector3(), ready: false };
  });
  const target = new T.Vector3(), origin = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3(), now = new T.Vector3(), vt = new T.Vector3(), acc = new T.Vector3();
  const swing = new T.Quaternion(), parent = new T.Quaternion(), still = new T.Quaternion();
  return dt => {
    if (!(dt > 0)) return;
    dt = Math.min(dt, .05);
    for (const s of state) {
      s.bone.quaternion.copy(s.rest);
      s.bone.updateWorldMatrix(true, false);
      origin.setFromMatrixPosition(s.bone.matrixWorld);
      target.copy(s.tip).applyMatrix4(s.bone.matrixWorld);
      const reach = target.distanceTo(origin);
      if (!s.ready || target.distanceTo(s.last) > 4 * reach) { s.pos.copy(target); s.vel.set(0, 0, 0); s.last.copy(target); s.ready = true; continue; }
      // Damped towards the moving tip (relative to its velocity: steady motion leaves no lag).
      vt.copy(target).sub(s.last).divideScalar(dt);
      const steps = Math.ceil(dt * 240), h = dt / steps;
      for (let i = 1; i <= steps; i++) {
        now.copy(s.last).lerp(target, i / steps).sub(s.pos);
        acc.copy(vt).sub(s.vel).multiplyScalar(c).addScaledVector(now, k);
        s.vel.addScaledVector(acc, h); s.pos.addScaledVector(s.vel, h);
      }
      s.last.copy(target);
      from.copy(target).sub(origin).normalize(); to.copy(s.pos).sub(origin).normalize();
      swing.setFromUnitVectors(from, to);
      // The spring stays within a few times the largest swing; what shows eases into it (no hard stop).
      const most = BREAST_SPRING.maxAngle;
      let angle = 2 * Math.acos(Math.min(1, Math.abs(swing.w)));
      if (angle > 2.5 * most) {
        swing.slerp(still, 1 - 2.5 * most / angle); angle = 2.5 * most;
        s.pos.copy(target).sub(origin).applyQuaternion(swing).add(origin); s.vel.multiplyScalar(.5);
      }
      if (angle > 1e-6) swing.slerp(still, 1 - most * Math.tanh(angle / most) / angle);
      // The swing in world space, as the bone's rotation in its parent's frame.
      s.bone.parent!.getWorldQuaternion(parent);
      s.bone.quaternion.copy(parent).invert().multiply(swing).multiply(parent).multiply(s.rest);
    }
  };
}
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const FADE = .16, INK = 0x24133f;
let ramp: T.DataTexture | undefined;
/** Three-step light ramp for the comic look. */
function toonRamp() {
  if (ramp) return ramp;
  ramp = new T.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1, T.RGBAFormat);
  ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true; return ramp;
}

/**
 * Body material: skin texture plus garments. Regions come from the vertex
 * attributes `_ga`/`_gb` (see the build script); without an outfit the masked
 * underwear takes the player colour. `wide` pushes clothed regions outwards.
 */
function bodyMaterial(spec: Human, map: T.Texture, mask: T.Texture, player: number) {
  const material: T.MeshStandardMaterial | T.MeshToonMaterial = spec.toon ? new T.MeshToonMaterial({ map, gradientMap: toonRamp() }) : new T.MeshStandardMaterial({ map, roughness: .62, metalness: 0 });
  const o = spec.outfit, paint = (p: Paint | undefined) => new T.Color(p === undefined ? 0 : p === "player" ? player : p), on = (p: Paint | undefined) => p === undefined ? 0 : 1;
  const uniforms = {
    outfitMap: { value: mask }, outfitColor: { value: new T.Color(player) }, outfitOn: { value: o ? 0 : 1 },
    cShirt: { value: paint(o?.shirt) }, cSleeves: { value: paint(o?.sleeves) }, cShorts: { value: paint(o?.shorts) }, cLegs: { value: paint(o?.legs) }, cShoes: { value: paint(o?.shoes) }, cGloves: { value: paint(o?.gloves) },
    gaOn: { value: new T.Vector4(on(o?.shirt), on(o?.sleeves), on(o?.shorts), on(o?.legs)) }, gbOn: { value: new T.Vector2(on(o?.shoes), on(o?.gloves)) },
    gWide: { value: new T.Vector4(...(o?.wide ?? [0, 0, 0, 0])) }, gFlat: { value: o?.flat ?? .5 },
    // Feet inside modelled shoes are not drawn.
    gNoFeet: { value: spec.accessories?.includes("sneakers") ? 1 : 0 }
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = "attribute vec4 _ga;\nattribute vec2 _gb;\nvarying vec4 vGa;\nvarying vec2 vGb;\nuniform vec4 gWide;\nuniform vec4 gaOn;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vGa = _ga; vGb = _gb;
      transformed += normalize(objectNormal) * dot(_ga * gaOn, gWide);`);
    shader.fragmentShader = "uniform sampler2D outfitMap;\nuniform vec3 outfitColor;\nuniform float outfitOn;\nuniform vec3 cShirt;\nuniform vec3 cSleeves;\nuniform vec3 cShorts;\nuniform vec3 cLegs;\nuniform vec3 cShoes;\nuniform vec3 cGloves;\nuniform vec4 gaOn;\nuniform vec2 gbOn;\nuniform float gFlat;\nuniform float gNoFeet;\nvarying vec4 vGa;\nvarying vec2 vGb;\n" + shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      if (vGb.x * gNoFeet > .5) discard;
      float shade = dot(diffuseColor.rgb, vec3(.299, .587, .114));
      float fold = mix(.8 + .45 * shade, 1., gFlat);
      diffuseColor.rgb = mix(diffuseColor.rgb, outfitColor * (.55 + .9 * shade), texture2D(outfitMap, vMapUv).r * outfitOn);
      diffuseColor.rgb = mix(diffuseColor.rgb, cShirt * fold, smoothstep(.42, .58, vGa.x) * gaOn.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, cSleeves * fold, smoothstep(.42, .58, vGa.y) * gaOn.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, cShorts * fold, smoothstep(.42, .58, vGa.z) * gaOn.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, cLegs * fold, smoothstep(.42, .58, vGa.w) * gaOn.w);
      diffuseColor.rgb = mix(diffuseColor.rgb, cShoes * fold, smoothstep(.42, .58, vGb.x) * gbOn.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, cGloves * fold, smoothstep(.42, .58, vGb.y) * gbOn.y);`);
  };
  // One program per feature set; the uniforms differ per figure.
  material.customProgramCacheKey = () => `rigged-body-${spec.toon ? "toon" : "std"}`;
  return material;
}

/** Dark hull behind a mesh: the comic outline. Follows widened garments on the body. */
function outline(mesh: T.SkinnedMesh, width: number, wide?: Outfit) {
  const hull = mesh.clone() as T.SkinnedMesh, garments = !!mesh.geometry.getAttribute("_ga");
  const material = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
  const gWide = { value: new T.Vector4(...(wide?.wide ?? [0, 0, 0, 0])) }, gaOn = { value: new T.Vector4(wide?.shirt === undefined ? 0 : 1, wide?.sleeves === undefined ? 0 : 1, wide?.shorts === undefined ? 0 : 1, wide?.legs === undefined ? 0 : 1) };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { gWide, gaOn });
    shader.vertexShader = (garments ? "attribute vec4 _ga;\nuniform vec4 gWide;\nuniform vec4 gaOn;\n" : "") + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      // Basic materials only have \`objectNormal\` with bones; a part cut off the body (severedHead.ts) has none.
      #ifdef USE_SKINNING
        vec3 outward = objectNormal;
      #else
        vec3 outward = normal;
      #endif
      transformed += normalize(outward) * (${width.toFixed(4)}${garments ? " + dot(_ga * gaOn, gWide)" : ""});`);
  };
  material.customProgramCacheKey = () => `rigged-outline-${garments}-${width}`;
  hull.material = material; hull.castShadow = false; hull.frustumCulled = false;
  mesh.parent!.add(hull);
  return material;
}

/** Rebinds a separately loaded skinned mesh (hair) to the body's bones by name. */
function bindTo(mesh: T.SkinnedMesh, body: T.Object3D) {
  const bones = mesh.skeleton.bones.map(b => (body.getObjectByName(b.name) as T.Bone | undefined) ?? b);
  mesh.bind(new T.Skeleton(bones, mesh.skeleton.boneInverses), mesh.bindMatrix);
}

/** World-space bounds (rest pose) of the vertices mainly driven by the named bones. */
function boneBounds(mesh: T.SkinnedMesh, names: RegExp) {
  const box = new T.Box3(), index = mesh.geometry.attributes.skinIndex, weight = mesh.geometry.attributes.skinWeight, v = new T.Vector3();
  const wanted = mesh.skeleton.bones.map(b => names.test(b.name));
  for (let i = 0; i < index.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (wanted[index.getComponent(i, k)]) w += weight.getComponent(i, k);
    if (w > .6) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld));
  }
  return box;
}

const std = (color: number, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness: .6, ...extra });
/** Adds a mesh that is placed in world space (rest pose) and then follows `bone`. */
function attach(bone: T.Object3D, geometry: T.BufferGeometry, material: T.Material, place: (m: T.Mesh) => void, into: T.Material[]) {
  const mesh = new T.Mesh(geometry, material); place(mesh); mesh.castShadow = true; mesh.updateMatrixWorld(true);
  bone.attach(mesh); if (!into.includes(material)) into.push(material); return mesh;
}

/** Capsule from bone `a` towards bone `b` (rest pose), following `a`; `reach` < 1 stops short of `b`. */
function limbPart(model: T.Object3D, a: string, b: string, radius: number, material: T.Material, into: T.Material[], reach = 1) {
  const p = model.getObjectByName(a)!.getWorldPosition(new T.Vector3()), q = model.getObjectByName(b)!.getWorldPosition(new T.Vector3()).sub(p).multiplyScalar(reach).add(p);
  return attach(model.getObjectByName(a)!, new T.CapsuleGeometry(radius, Math.max(.01, p.distanceTo(q) - radius), 6, 12), material, m => { m.position.copy(p).lerp(q, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize()); }, into);
}

/** Five-pointed star, tip up. */
function starShape(outer: number, inner: number) {
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : outer; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return star;
}

/**
 * Outline of a pendant letter, about one unit tall, centred on the origin.
 * The £ is built from overlapping strokes (hook with ball end, stem, crossbar, base).
 */
function letterShapes(letter: Letter): T.Shape[] {
  if (letter === "G") {
    // A ring open at the top right, with the spur and bar of the G.
    const R = .5, r = .33, open = 40 * Math.PI / 180, bar = .15, inner = Math.sqrt(r * r - bar * bar), g = new T.Shape();
    g.moveTo(Math.cos(open) * R, Math.sin(open) * R); g.absarc(0, 0, R, open, Math.PI * 2, false);
    g.lineTo(.03, 0); g.lineTo(.03, -bar); g.lineTo(inner, -bar);
    g.absarc(0, 0, r, Math.PI * 2 - Math.atan2(bar, inner), open, true); g.closePath();
    return [g];
  }
  const rect = (x0: number, y0: number, x1: number, y1: number) => { const shape = new T.Shape(); shape.moveTo(x0, y0); shape.lineTo(x1, y0); shape.lineTo(x1, y1); shape.lineTo(x0, y1); shape.closePath(); return shape; };
  const cx = .1, cy = .22, R = .27, r = .13, end = 12 * Math.PI / 180, hook = new T.Shape(), ball = new T.Shape(), tip = (R + r) / 2;
  hook.moveTo(cx + Math.cos(end) * R, cy + Math.sin(end) * R); hook.absarc(cx, cy, R, end, Math.PI, false); hook.lineTo(cx - r, cy); hook.absarc(cx, cy, r, Math.PI, end, true); hook.closePath();
  ball.absarc(cx + Math.cos(end) * tip, cy + Math.sin(end) * tip, .085, 0, Math.PI * 2, false);
  return [hook, ball, rect(cx - R, -.4, cx - r, cy + .005), rect(-.31, -.11, .17, .02), rect(-.37, -.5, .37, -.36)];
}

/** Clothing pieces and accessories, fitted to the rest pose of this body; each follows one bone. */
function accessorize(spec: Human, model: T.Object3D, body: T.SkinnedMesh, cloth: T.Mesh | undefined, player: number, materials: T.Material[]) {
  const bone = (n: string) => model.getObjectByName(n)!, at = (n: string) => bone(n).getWorldPosition(new T.Vector3());
  const head = boneBounds(body, /^Head$/), c = head.getCenter(new T.Vector3()), size = head.getSize(new T.Vector3()), radius = Math.max(size.x, size.z) / 2;
  const paint = (p: Paint | undefined, fallback: number) => p === undefined ? fallback : p === "player" ? player : p;
  const neck = at("neck_01"), chest = boneBounds(body, /^spine_0[23]$/);
  // The surface chains and emblems rest on: the hoodie's cloth, or the (painted) chest.
  const frontAt = (x: number, y: number) => cloth && spec.wear?.hoodie !== undefined ? clothSurface(cloth, x, y) : chest.max.z + (spec.outfit?.wide?.[0] ?? 0);
  /**
   * Gold chain: two strands hang from the collar in a soft U onto the cloth. The
   * links interlock (every second one turned by 90° around the strand) and are
   * spaced evenly along it; a ring at the bottom carries the letter pendant.
   */
  const chain = (letter: Letter, heavy: boolean) => {
    const gold = std(0xffc533, { roughness: .3, metalness: .55 }), size = heavy ? .019 : .012, thick = heavy ? .42 : .36;
    const width = heavy ? .1 : .062, drop = heavy ? .29 : .25, top = neck.y - .035, bottom = neck.y - drop;
    const ring = size * 1.25, rest = size * thick + (heavy ? .012 : .008);
    // Each strand ends at the side of the ring, so the two never pile up in the middle.
    const strand = (side: number, k: number) => {
      const x = neck.x + side * (ring + (width - ring) * Math.cos(k * Math.PI / 2)), y = top - (top - bottom) * Math.sin(k * Math.PI / 2);
      return new T.Vector3(x, y, frontAt(x, y) + rest);
    };
    const link = new T.TorusGeometry(size, size * thick, 6, 12), parts: T.BufferGeometry[] = [];
    const add = (geometry: T.BufferGeometry, place: (o: T.Object3D) => void) => { const o = new T.Object3D(); place(o); o.updateMatrix(); parts.push(geometry.clone().applyMatrix4(o.matrix)); };
    for (const side of [-1, 1]) {
      const points = Array.from({ length: 65 }, (_, i) => strand(side, i / 64)), lengths = [0];
      for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
      const total = lengths[lengths.length - 1], links = Math.round(total / (size * 1.75));
      for (let i = 0, at = 1; i <= links; i++) {
        const want = total * i / links; while (at < points.length - 1 && lengths[at] < want) at++;
        const position = points[at - 1].clone().lerp(points[at], (want - lengths[at - 1]) / Math.max(1e-6, lengths[at] - lengths[at - 1])), along = points[at].clone().sub(points[at - 1]).normalize();
        add(link, m => {
          m.position.copy(position); m.scale.set(1, 1.45, heavy ? .8 : 1);
          m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), along); if (i % 2) m.rotateY(Math.PI / 2);
        });
      }
    }
    // Ring at the bottom of the U, then the letter, tilted to rest on the cloth.
    const hang = bottom - ring * .55, height = heavy ? .17 : .15;
    add(new T.TorusGeometry(ring, size * thick * 1.1, 6, 14), m => m.position.set(neck.x, hang, frontAt(0, hang) + rest));
    const shape = new T.ExtrudeGeometry(letterShapes(letter), { depth: .1, bevelEnabled: true, bevelSize: .035, bevelThickness: .04, bevelSegments: 2, curveSegments: 14 });
    shape.computeBoundingBox(); const box = shape.boundingBox!;
    shape.translate(-(box.min.x + box.max.x) / 2, -box.max.y, -box.min.z); shape.scale(height / (box.max.y - box.min.y), height / (box.max.y - box.min.y), .15);
    const y0 = hang - ring * .8, y1 = y0 - height, slope = Math.atan2(frontAt(0, y0) - frontAt(0, y1), height);
    // Lift it until no part of the back sinks into the cloth.
    let lift = 0; for (let k = 0; k <= 6; k++) { const y = y0 - height * k / 6; lift = Math.max(lift, frontAt(0, y) - (frontAt(0, y0) - Math.tan(slope) * height * k / 6)); }
    add(shape, m => { m.rotation.x = slope; m.position.set(neck.x, y0, frontAt(0, y0) + lift + .004); });
    // One skinned mesh: every link takes the bone weights of the cloth (or skin) right below it, so the
    // strand bends smoothly with the chest instead of breaking where one bone hands over to the next.
    const under = cloth ?? body, from = under.geometry.attributes.position, fromIndex = under.geometry.attributes.skinIndex, fromWeight = under.geometry.attributes.skinWeight;
    const merged = mergeGeometries(parts.map(part => {
      const g = part.index ? part.toNonIndexed() : part; for (const name of Object.keys(g.attributes)) if (!["position", "normal"].includes(name)) g.deleteAttribute(name);
      g.computeBoundingBox(); const centre = g.boundingBox!.getCenter(new T.Vector3()), v = new T.Vector3();
      let best = 0, bestDistance = Infinity;
      for (let i = 0; i < from.count; i++) { const d = v.fromBufferAttribute(from, i).distanceToSquared(centre); if (d < bestDistance) { bestDistance = d; best = i; } }
      const count = g.attributes.position.count, index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) { index[i * 4 + k] = fromIndex.getComponent(best, k); weight[i * 4 + k] = fromWeight.getComponent(best, k); }
      g.setAttribute("skinIndex", new T.Uint16BufferAttribute(index, 4)); g.setAttribute("skinWeight", new T.Float32BufferAttribute(weight, 4));
      return g;
    }));
    parts.forEach(g => g.dispose()); link.dispose(); shape.dispose();
    const mesh = new T.SkinnedMesh(merged, gold); mesh.bind(body.skeleton, body.bindMatrix);
    mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale);
    mesh.castShadow = true; mesh.frustumCulled = false; body.parent!.add(mesh); materials.push(gold);
  };
  if (spec.chain) chain(spec.chain.letter, !!spec.chain.heavy);
  if (cloth && spec.wear?.hoodie !== undefined) {
    // The hood lies down: a roll around the neck, thick at the back, thin towards the chest, and a pouch on the upper back.
    const fabric = std(paint(spec.wear.hoodie, player), { roughness: .94 });
    const span = Math.PI * .88, steps = 30, centreZ = neck.z + .012;
    const along = (k: number) => new T.Vector3(neck.x + Math.sin(k * span) * .126, neck.y - .004 - .1 * k * k, centreZ - Math.cos(k * span) * (k * k > .5 ? .132 : .122));
    const path = new T.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => along(i / 7 - 1))), roll = new T.TubeGeometry(path, steps, 1, 10, false), p = roll.attributes.position, v = new T.Vector3();
    for (let i = 0; i <= steps; i++) {
      const centre = path.getPointAt(i / steps), radius = .022 + .031 * (1 - Math.abs(i / steps * 2 - 1) ** 1.6);
      for (let j = 0; j <= 10; j++) { const at = i * 11 + j; v.fromBufferAttribute(p, at).sub(centre).multiplyScalar(radius).add(centre); p.setXYZ(at, v.x, v.y, v.z); }
    }
    attach(bone("spine_03"), roll, fabric, () => undefined, materials);
    const back = neck.y - .115;
    // The hood hangs down the back: wide at the neck, running to a soft tip.
    const pouch = new T.SphereGeometry(1, 18, 14), pp = pouch.attributes.position;
    for (let i = 0; i < pp.count; i++) { const low = Math.max(0, -pp.getY(i)); pp.setXYZ(i, pp.getX(i) * (.15 - .07 * low ** 1.4), pp.getY(i) * (pp.getY(i) < 0 ? .16 : .08), pp.getZ(i) * (.042 - .016 * low)); }
    pouch.computeVertexNormals();
    attach(bone("spine_03"), pouch, fabric, m => { m.rotation.x = -.1; m.position.set(neck.x, back + .04, clothSurface(cloth, 0, back, true) + .018); }, materials);
    for (const side of [-1, 1]) attach(bone("spine_03"), new T.SphereGeometry(.024, 10, 8), fabric, m => m.position.copy(along(side)), materials);
  }
  for (const item of spec.accessories ?? []) {
    if (item === "cap") {
      const cloth = std(INK), accent = std(player);
      // Crown over the upper head, flat brim to the front, button on top.
      attach(bone("Head"), new T.SphereGeometry(radius * 1.1, 20, 10, 0, Math.PI * 2, 0, Math.PI * .5), cloth, m => m.position.set(c.x, head.max.y - radius * .82, c.z - radius * .04), materials);
      attach(bone("Head"), new T.CylinderGeometry(radius * 1.02, radius * 1.02, .018, 20, 1, false, -Math.PI * .5, Math.PI), accent, m => { m.position.set(c.x, head.max.y - radius * .78, c.z + radius * .75); m.scale.z = 1.7; m.rotation.x = .12; }, materials);
      attach(bone("Head"), new T.SphereGeometry(radius * .14, 8, 6), accent, m => { m.userData.extra = true; m.position.set(c.x, head.max.y + radius * .28, c.z - radius * .04); }, materials);
    } else if (item === "shades") {
      const glass = std(0x0b0b12, { roughness: .15, metalness: .4 });
      for (const side of [-1, 1]) attach(bone("Head"), new T.BoxGeometry(radius * .72, radius * .36, .03), glass, m => m.position.set(c.x + side * radius * .42, head.min.y + size.y * .56, head.max.z - .005), materials);
      attach(bone("Head"), new T.BoxGeometry(radius * 1.9, radius * .08, .025), glass, m => m.position.set(c.x, head.min.y + size.y * .62, head.max.z - .01), materials);
    } else if (item === "beanie") {
      // Beanie in the player colour: crown over the skull, folded band above the eyes.
      const knit = std(player, { roughness: .95 }), band = std(new T.Color(player).multiplyScalar(.74).getHex(), { roughness: .95 }), y = head.min.y + size.y * .66, r = radius * 1.07, z = c.z - radius * .04;
      attach(bone("Head"), new T.SphereGeometry(r, 22, 12, 0, Math.PI * 2, 0, Math.PI * .5), knit, m => { m.scale.y = 1.22; m.position.set(c.x, y, z); }, materials);
      attach(bone("Head"), new T.CylinderGeometry(r * 1.03, r * 1.04, size.y * .2, 22, 1, true), band, m => m.position.set(c.x, y + size.y * .08, z), materials);
    } else if (item === "sneakers") {
      // Chunky sneakers around the feet (the body's feet are hidden, see `bodyMaterial`).
      const upper = std(paint(spec.outfit?.shoes, 0xfff9ed), { roughness: .7 }), sole = std(player, { roughness: .8 });
      for (const s of ["l", "r"]) {
        const foot = boneBounds(body, new RegExp(`^(foot|ball|ball_leaf)_${s}$`)), centre = foot.getCenter(new T.Vector3()), half = foot.getSize(new T.Vector3()).multiplyScalar(.5);
        // A rounded box that is high at the ankle and flat at the toes.
        const shape = (height: number, round: number) => {
          const g = new T.SphereGeometry(1, 18, 12), p = g.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const x = Math.sign(p.getX(i)) * Math.abs(p.getX(i)) ** round, y = Math.sign(p.getY(i)) * Math.abs(p.getY(i)) ** round, z = Math.sign(p.getZ(i)) * Math.abs(p.getZ(i)) ** round;
            p.setXYZ(i, x * (half.x + .014), y * height * (y > 0 ? 1 - .5 * Math.max(0, z) ** 1.5 : 1), z * (half.z + .014));
          }
          g.computeVertexNormals(); return g;
        };
        attach(bone(`foot_${s}`), shape(.066, .6), upper, m => m.position.set(centre.x, foot.min.y + .06, centre.z), materials);
        attach(bone(`foot_${s}`), shape(.02, .45), sole, m => { m.scale.set(1.06, 1, 1.04); m.position.set(centre.x, foot.min.y + .012, centre.z); }, materials);
      }
    } else if (item === "emblem") {
      // Five-pointed star on the chest.
      const y = neck.y - .2;
      attach(bone("spine_02"), new T.ExtrudeGeometry(starShape(.08, .034), { depth: .012, bevelEnabled: false }), new T.MeshToonMaterial({ color: 0xffe44e, gradientMap: toonRamp() }), m => m.position.set(neck.x, y, frontAt(0, y) + .004), materials);
    } else if (item === "mask") {
      // Hero mask: a band around the eyes.
      attach(bone("Head"), new T.CylinderGeometry(radius * 1.03, radius * 1.03, size.y * .2, 24, 1, true, -Math.PI * .55, Math.PI * 1.1), new T.MeshToonMaterial({ color: 0x6544e8, gradientMap: toonRamp(), side: T.DoubleSide }), m => m.position.set(c.x, head.min.y + size.y * .57, c.z), materials);
    }
  }
}

function buildHuman(kit: CharacterKit, spec: Human, player: number, materials: T.Material[]) {
  const model = cloneSkinned(kit.bodies[spec.body].scene) as T.Object3D, hulls: T.SkinnedMesh[] = [];
  // The greyscale hair texture is ~0.75 bright; the tint is lifted so the colour reads at that brightness.
  const hairTint = new T.Color(spec.hairColor).multiplyScalar(1.35);
  const skinMap = kit.textures[`body_${spec.body}_${spec.skin}.jpg`], hairMap = kit.textures[spec.body === "m" ? "hair_1.jpg" : "hair_2.jpg"];
  const surface = (parameters: T.MeshStandardMaterialParameters) => spec.toon ? new T.MeshToonMaterial({ map: parameters.map, gradientMap: toonRamp(), ...(parameters.color === undefined ? {} : { color: parameters.color }) }) : new T.MeshStandardMaterial(parameters);
  let body: T.SkinnedMesh | undefined;
  model.traverse(o => {
    const mesh = o as T.SkinnedMesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as T.Material).name;
    if (name.startsWith("MI_Superhero")) body = mesh;
    const material = name.startsWith("MI_Superhero") ? bodyMaterial(spec, skinMap, kit.textures[`outfit_${spec.body}.png`], player)
      : name === "MI_Eyes" ? surface({ map: kit.textures["eye.jpg"], roughness: .3 })
      : surface({ map: hairMap, color: hairTint, roughness: .8 });
    mesh.material = material; materials.push(material); mesh.castShadow = true; mesh.frustumCulled = false;
    if (name !== "MI_Eyes") hulls.push(mesh);
  });
  // Hairstyles (and a beard) are skinned to the same skeleton; they follow the head.
  for (const hair of [spec.hair, spec.beard ? "beard" : undefined]) {
    const source = hair ? kit.hairs[hair]?.scene : undefined;
    if (!source) continue;
    const copy = cloneSkinned(source) as T.Object3D, meshes: T.SkinnedMesh[] = [];
    // Collect first: moving meshes onto the body while traversing would skip children.
    copy.traverse(o => { if ((o as T.SkinnedMesh).isSkinnedMesh) meshes.push(o as T.SkinnedMesh); });
    meshes.forEach(mesh => {
      const material = surface({ map: (mesh.material as T.Material).name === "MI_Hair_1" ? kit.textures["hair_1.jpg"] : kit.textures["hair_2.jpg"], color: hairTint, roughness: .85 });
      mesh.material = material; materials.push(material); mesh.castShadow = true; mesh.frustumCulled = false;
      bindTo(mesh, model); model.add(mesh); hulls.push(mesh);
    });
  }
  model.updateMatrixWorld(true);
  const skin = body as T.SkinnedMesh | undefined;
  let layer: T.Mesh | undefined;
  if (skin && spec.wear) {
    // Loose clothing: a cloth layer over the body, skinned with the body's weights.
    const paint = (p: Paint | undefined, fallback: number) => p === undefined ? fallback : p === "player" ? player : p;
    const garments: Garment[] = [...(spec.wear.hoodie !== undefined ? ["hoodie" as const] : []), ...(spec.wear.pants !== undefined ? ["pants" as const] : [])];
    const hoodie = paint(spec.wear.hoodie, player), pants = paint(spec.wear.pants, 0x27335a);
    const cloth = clothing(skin, `body_${spec.body}`, garments, { hoodie, trim: paint(spec.wear.trim, new T.Color(hoodie).multiplyScalar(.74).getHex()), pants, stripe: paint(spec.wear.stripe, pants) });
    cloth.position.copy(skin.position); cloth.quaternion.copy(skin.quaternion); cloth.scale.copy(skin.scale);
    skin.parent!.add(cloth); materials.push(cloth.material as T.Material); layer = cloth;
  }
  if (skin) accessorize(spec, model, skin, layer, player, materials);
  if (spec.toon) for (const mesh of hulls) materials.push(outline(mesh, mesh === body ? .011 : .008, mesh === body ? spec.outfit : undefined));
  // Stylised proportions: clips carry no scale tracks, so bone scales persist.
  const scale = (names: string[], k?: number) => { if (k) for (const n of names) model.getObjectByName(n)?.scale.multiplyScalar(k); };
  scale(["Head"], spec.scale?.head); scale(["hand_l", "hand_r"], spec.scale?.hands); scale(["foot_l", "foot_r"], spec.scale?.feet);
  return { model, pelvis: 1 };
}

/** Figures without a skin (`buildParts`): their bones as they stand in the rest pose, by model. */
export const partSkeletons = new WeakMap<T.Object3D, T.Skeleton>();

/** Own characters from primitives: every part is placed in the rest pose and follows one bone. */
function buildParts(kit: CharacterKit, kind: Built["kind"], player: number, materials: T.Material[]) {
  const model = kit.rig.clone(true), bone = (n: string) => model.getObjectByName(n)!;
  // Proportions: shorter limbs by scaling the rest offsets (clips only rotate these bones).
  const legs = kind === "robot" ? .72 : .52, arms = kind === "robot" ? .92 : .7;
  model.updateMatrixWorld(true);
  const hip = bone("thigh_l").getWorldPosition(new T.Vector3()).y, leg = bone("calf_l").position.length() + bone("foot_l").position.length();
  for (const s of ["l", "r"]) { bone(`calf_${s}`).position.multiplyScalar(legs); bone(`foot_${s}`).position.multiplyScalar(legs); bone(`lowerarm_${s}`).position.multiplyScalar(arms); bone(`hand_${s}`).position.multiplyScalar(arms); }
  // The hips come down with the legs; the clips' hip height is scaled by the same factor.
  const pelvis = (hip - leg * (1 - legs)) / hip;
  bone("pelvis").position.multiplyScalar(pelvis);
  model.updateMatrixWorld(true);
  const bones: T.Bone[] = []; model.traverse(o => { bones.push(o as T.Bone); });
  partSkeletons.set(model, new T.Skeleton(bones));
  const at = (n: string) => bone(n).getWorldPosition(new T.Vector3());
  const add = (to: string, geometry: T.BufferGeometry, material: T.Material, place: (m: T.Mesh) => void) => attach(bone(to), geometry, material, place, materials);
  const limb = (a: string, b: string, radius: number, material: T.Material) => limbPart(model, a, b, radius, material, materials);
  const head = at("Head"), chest = at("spine_02"), hips = at("pelvis");
  if (kind === "robot") {
    // "Bolt": a friendly box robot – screen face, antenna, player-coloured panels.
    const shell = std(0xdfe6ee, { roughness: .35, metalness: .35 }), dark = std(0x39425a, { roughness: .5, metalness: .4 }), accent = std(player, { roughness: .4 }), glow = new T.MeshBasicMaterial({ color: 0x57e4cb }), screen = std(0x141627, { roughness: .2 });
    add("spine_02", new T.BoxGeometry(.46, .44, .3), shell, m => m.position.set(chest.x, chest.y + .04, chest.z));
    add("spine_02", new T.BoxGeometry(.24, .16, .02), accent, m => m.position.set(chest.x, chest.y + .08, chest.z + .155));
    for (const dx of [-.06, 0, .06]) add("spine_02", new T.SphereGeometry(.018, 8, 6), glow, m => m.position.set(chest.x + dx, chest.y - .08, chest.z + .155));
    add("pelvis", new T.BoxGeometry(.34, .16, .24), dark, m => m.position.set(hips.x, hips.y + .02, hips.z + .03));
    add("neck_01", new T.CylinderGeometry(.05, .05, .1, 10), dark, m => m.position.set(head.x, head.y - .02, head.z - .01));
    add("Head", new T.BoxGeometry(.48, .38, .38), shell, m => m.position.set(head.x, head.y + .2, head.z));
    add("Head", new T.BoxGeometry(.38, .24, .02), screen, m => m.position.set(head.x, head.y + .2, head.z + .195));
    for (const side of [-1, 1]) {
      add("Head", new T.BoxGeometry(.07, .1, .02), glow, m => m.position.set(head.x + side * .09, head.y + .22, head.z + .2));
      add("Head", new T.CylinderGeometry(.06, .06, .05, 12), accent, m => { m.rotation.z = Math.PI / 2; m.position.set(head.x + side * .26, head.y + .2, head.z); });
    }
    add("Head", new T.BoxGeometry(.12, .02, .02), glow, m => m.position.set(head.x, head.y + .13, head.z + .2));
    add("Head", new T.CylinderGeometry(.012, .012, .16, 6), dark, m => { m.userData.extra = true; m.position.set(head.x, head.y + .47, head.z); });
    add("Head", new T.SphereGeometry(.045, 10, 8), accent, m => { m.userData.extra = true; m.position.set(head.x, head.y + .57, head.z); });
    for (const s of ["l", "r"]) {
      const sh = at(`upperarm_${s}`), hand = at(`hand_${s}`), foot = at(`foot_${s}`), toe = at(`ball_${s}`);
      add(`upperarm_${s}`, new T.SphereGeometry(.1, 12, 10), accent, m => m.position.copy(sh));
      limb(`upperarm_${s}`, `lowerarm_${s}`, .05, dark); limb(`lowerarm_${s}`, `hand_${s}`, .065, shell);
      add(`hand_${s}`, new T.SphereGeometry(.085, 12, 10), dark, m => m.position.copy(hand).add(new T.Vector3(s === "l" ? .04 : -.04, 0, 0)));
      limb(`thigh_${s}`, `calf_${s}`, .065, dark); limb(`calf_${s}`, `foot_${s}`, .085, shell);
      add(`foot_${s}`, new T.BoxGeometry(.17, .1, .3), accent, m => m.position.set(foot.x, toe.y + .04, (foot.z + toe.z) / 2 + .03));
    }
  } else {
    // "Glubschi": a round one-eyed monster in the player colour with horns, belly and big feet.
    const fur = std(player, { roughness: .85 }), deep = std(new T.Color(player).multiplyScalar(.7).getHex(), { roughness: .85 }), belly = std(0xfff3d6, { roughness: .9 }), bone1 = std(0xfff9ed, { roughness: .5 }), ink = std(INK, { roughness: .3 }), eye = std(0xffffff, { roughness: .2 });
    const centre = chest.clone().lerp(hips, .45);
    add("spine_02", new T.SphereGeometry(.5, 24, 18), fur, m => { m.scale.set(.82, .86, .74); m.position.copy(centre); });
    add("spine_02", new T.SphereGeometry(.5, 20, 14), belly, m => { m.scale.set(.56, .58, .3); m.position.set(centre.x, centre.y - .06, centre.z + .26); });
    add("pelvis", new T.ConeGeometry(.09, .34, 10), deep, m => { m.rotation.x = -Math.PI / 2 - .5; m.position.set(hips.x, hips.y - .02, hips.z - .36); });
    add("Head", new T.SphereGeometry(.36, 24, 18), fur, m => { m.scale.set(1, .92, .95); m.position.set(head.x, head.y + .12, head.z); });
    add("Head", new T.SphereGeometry(.17, 20, 16), eye, m => m.position.set(head.x, head.y + .17, head.z + .26));
    add("Head", new T.SphereGeometry(.08, 14, 12), ink, m => m.position.set(head.x, head.y + .17, head.z + .385));
    add("Head", new T.SphereGeometry(.025, 8, 6), eye, m => m.position.set(head.x + .03, head.y + .2, head.z + .455));
    add("Head", new T.SphereGeometry(.12, 16, 10), ink, m => { m.scale.set(1.3, .34, .5); m.position.set(head.x, head.y - .07, head.z + .31); });
    for (const side of [-1, 1]) {
      add("Head", new T.ConeGeometry(.035, .07, 6), bone1, m => { m.rotation.x = Math.PI; m.position.set(head.x + side * .07, head.y - .075, head.z + .355); });
      add("Head", new T.ConeGeometry(.06, .2, 10), bone1, m => { m.userData.extra = true; m.rotation.z = -side * .45; m.position.set(head.x + side * .2, head.y + .45, head.z); });
    }
    for (const s of ["l", "r"]) {
      const hand = at(`hand_${s}`), foot = at(`foot_${s}`), toe = at(`ball_${s}`);
      limb(`upperarm_${s}`, `lowerarm_${s}`, .075, fur); limb(`lowerarm_${s}`, `hand_${s}`, .07, fur);
      add(`hand_${s}`, new T.SphereGeometry(.105, 14, 12), deep, m => m.position.copy(hand).add(new T.Vector3(s === "l" ? .05 : -.05, 0, 0)));
      limb(`thigh_${s}`, `calf_${s}`, .11, fur); limb(`calf_${s}`, `foot_${s}`, .1, fur);
      add(`foot_${s}`, new T.SphereGeometry(.15, 14, 10), deep, m => { m.scale.set(.9, .5, 1.5); m.position.set(foot.x, toe.y + .05, (foot.z + toe.z) / 2 + .05); });
      for (const dx of [-.07, 0, .07]) add(`foot_${s}`, new T.ConeGeometry(.022, .06, 6), bone1, m => { m.rotation.x = Math.PI / 2; m.position.set(foot.x + dx, toe.y + .04, toe.z + .17); });
    }
  }
  return { model, pelvis };
}

/** Own model: a copy of the loaded scene with the shared palette materials (fixed colours), or the file's own ones (`textured`, with a material `tint` in the player colour); `face` sets its expression. */
function buildOwn(own: OwnModel, spec: Own, color: number, materials: T.Material[]) {
  const model = cloneSkinned(own.scene) as T.Object3D;
  // SkeletonUtils clones a skeleton for each mesh. Parts using the same skin can upload
  // one bone texture per character. Separate instances still have independent poses.
  const skins = new Map<T.Matrix4[], T.Skeleton>();
  model.traverse(o => {
    const mesh = o as T.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) {
      const skin = mesh.skeleton, shared = skins.get(skin.boneInverses);
      if (shared && shared.bones.length === skin.bones.length && shared.bones.every((b, i) => b === skin.bones[i])) mesh.skeleton = shared;
      else skins.set(skin.boneInverses, skin);
    }
    if (spec.tint && (mesh.material as T.Material).name === "tint") {
      const material = (mesh.material as T.MeshStandardMaterial).clone();
      material.color.set(color); materials.push(material); mesh.material = material;
    }
    if (!own.textured) mesh.material = own.materials[(mesh.material as T.Material).name] ?? own.materials.fabric;
    mesh.castShadow = true; mesh.frustumCulled = false;
  });
  return { model, pelvis: 1 };
}

/**
 * Fewer draw calls: rigid parts that follow the same bone and share a material
 * become one mesh (a robot or a hoodie is built from dozens of primitives).
 */
function mergeStatic(model: T.Object3D) {
  const parents: T.Object3D[] = [];
  model.traverse(o => { if (o.children.some(c => (c as T.Mesh).isMesh && !(c as T.SkinnedMesh).isSkinnedMesh)) parents.push(o); });
  for (const parent of parents) {
    const groups = new Map<string, T.Mesh[]>();
    for (const child of parent.children) {
      const mesh = child as T.Mesh;
      if (!mesh.isMesh || (mesh as T.SkinnedMesh).isSkinnedMesh) continue;
      const key = `${(mesh.material as T.Material).uuid}:${mesh.userData.extra ? 1 : 0}`;
      groups.set(key, [...(groups.get(key) ?? []), mesh]);
    }
    for (const meshes of groups.values()) {
      if (meshes.length < 2) continue;
      const parts = meshes.map(mesh => {
        mesh.updateMatrix();
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
        return g.applyMatrix4(mesh.matrix);
      });
      const merged = new T.Mesh(mergeGeometries(parts), meshes[0].material);
      merged.castShadow = true; merged.userData.extra = meshes[0].userData.extra;
      for (const mesh of meshes) { parent.remove(mesh); mesh.geometry.dispose(); }
      parts.forEach(g => g.dispose());
      parent.add(merged);
    }
  }
}

function scaleHips(source: T.AnimationClip, pelvis: number) {
  const clip = source.clone();
  for (const t of clip.tracks) if (t.name === "pelvis.position") t.values = t.values.map(v => v * pelvis);
  return clip;
}

const scaledClips = new Map<string, T.AnimationClip[]>();
/** Clips with the hip height adapted to shorter legs (cached per factor). */
function clipsFor(kit: CharacterKit, pelvis: number) {
  if (Math.abs(pelvis - 1) < 1e-3) return kit.clips;
  const key = pelvis.toFixed(3);
  let clips = scaledClips.get(key);
  if (!clips) {
    clips = kit.clips.map(c => scaleHips(c, pelvis));
    scaledClips.set(key, clips);
  }
  return clips;
}

/**
 * A player's character, `height` world units tall, facing +Z. `chosen` is the
 * selected character (rigged ids, or a design variant whose file was loaded: the gallery, an admin's choice;
 * others fall back to a base human by slot);
 * `color` is the player colour for clothing and accents. `style` replaces an own model's clips
 * (with `withStand` added); its size still follows the model's own standing pose.
 */
export function riggedFigure(kit: CharacterKit, chosen: unknown, slot: number, color: number, height: number, style?: ClipSet): RiggedFigure & { preview(clip: T.AnimationClip): void } {
  let id: FigureId = isLabFigure(chosen) ? chosen : riggedIdFor(chosen, slot), spec = FIGURE_SPECS[id];
  // An own model that was not loaded (scenes preload the chosen characters) shows a base human instead.
  if (spec.kind === "own" && !kit.own[spec.file]) { console.warn(`Figur nicht geladen: ${id}`); id = riggedIdFor(undefined, slot); spec = FIGURE_SPECS[id]; }
  const group = new T.Group(), materials: T.Material[] = [], textures: T.Texture[] = [], own = spec.kind === "own" ? kit.own[spec.file] : undefined;
  const { model, pelvis } = own ? buildOwn(own, spec as Own, color, materials) : spec.kind === "human" ? buildHuman(kit, spec as Human, color, materials) : buildParts(kit, (spec as Built).kind, color, materials);
  mergeStatic(model);
  group.add(model); group.userData.characterId = id;
  // Own models with looks start with the first of each.
  const look = own ? looker(model, { materials, textures }) : undefined;
  look?.({});

  const mixer = new T.AnimationMixer(model), actions = new Map<string, T.AnimationAction>();
  // Own models map game states to their clip names, unless a style names its clips by state.
  const mapped = Boolean(own) && !(style?.byState);
  for (const clip of own ? style?.clips ?? own.clips : clipsFor(kit, pelvis)) {
    const action = mixer.clipAction(clip);
    if (ONE_SHOTS.includes(clip.name) || clip.name === STAND.clip) { action.setLoop(T.LoopOnce, 1); action.clampWhenFinished = true; }
    actions.set(clip.name, action);
  }
  // Game state → action: by name, for own models via their nearest clip; what is missing stands.
  const loopAction = (state: LoopState) => actions.get(mapped ? ownLoopClip(id, state) : state) ?? actions.get("idle")!;
  const shotAction = (name: OneShot) => actions.get(mapped ? ownShotClip(id, name) ?? STAND.clip : name) ?? (own ? actions.get(STAND.clip) : undefined);
  let previewClip: T.AnimationClip | undefined, body: SolidBody | undefined, measured: SolidBody | undefined, solved: SolvedTrack | undefined;
  let loop: LoopState = "idle", shot: T.AnimationAction | undefined;
  // The running state (one-shot before loop), for tests and data attributes.
  const mark = (name?: OneShot) => { group.userData.animation = name ?? loop; };
  // Size and footing from the idle pose (the rest pose is a T-pose): posed vertices of all parts.
  // Another style keeps the size the model has with its own clips.
  const measure = own && style ? mixer.clipAction(own.clips.find(c => c.name === "idle")!) : loopAction("idle");
  measure.play(); mixer.update(0); model.updateMatrixWorld(true);
  // Antennas, horns and the like (`extra`) sit on top and do not shrink the body.
  const bounds = new T.Box3(), piece = new T.Box3();
  model.traverse(o => { const mesh = o as T.Mesh; if (mesh.isMesh && !mesh.userData.extra && (mesh.material as T.Material).side !== T.BackSide) bounds.union(piece.setFromObject(mesh, true)); });
  const tall = bounds.isEmpty() ? 1.7 : bounds.max.y - bounds.min.y;
  model.scale.multiplyScalar(height / tall);
  model.position.y -= (bounds.isEmpty() ? 0 : bounds.min.y) * height / tall;
  if (measure !== loopAction("idle")) { measure.stop(); mixer.uncacheAction(measure.getClip()); }
  loopAction("idle").play(); mark();
  // Breasts swing along (decoration: rigid with reduced motion, the body animation stays); helper bones follow always.
  const springs = reducedMotion() ? undefined : breastSprings(model), follow = followers(model), cloth = clothChains(model, { calm: reducedMotion() });

  const fadeTo = (next: T.AnimationAction, from?: T.AnimationAction) => { next.reset().setEffectiveWeight(1).fadeIn(FADE).play(); if (from && from !== next) from.fadeOut(FADE); };
  mixer.addEventListener("finished", event => {
    if (event.action !== shot) return;
    fadeTo(loopAction(loop), shot); shot = undefined; mark();
  });
  return {
    group, height,
    // The gallery and platform fighter drive the same external clips.
    preview(clip) {
      body?.restore(); solved = undefined;
      mixer.stopAllAction();
      if (previewClip) mixer.uncacheAction(previewClip);
      previewClip = !own && Math.abs(pelvis - 1) >= 1e-3 ? scaleHips(clip, pelvis) : clip;
      // The Sonnenschmied uses a mesh morph for his fist. The shared Max file is skeleton-only.
      if (id === "rig_sonnenschmied" && ["fightIdle", "blockHigh", "blockLow", "blockHit", "punch", "cross", "hook", "uppercut", "charge", "superPunch", "shoulder"].includes(clip.name)) {
        const fist = new T.NumberKeyframeTrack("CastGold.morphTargetInfluences", [0, clip.duration], [1, 1]);
        previewClip = new T.AnimationClip(clip.name, clip.duration, [...clip.tracks, fist]);
      }
      mixer.clipAction(previewClip).reset().setLoop(T.LoopRepeat, Infinity).play();
      group.userData.animation = clip.name;
    },
    setLoop(state, speed = 1) {
      const current = loopAction(loop), next = loopAction(state);
      // Only the smaller clip sets reuse a faster run for sprint and stand in for climb/crouch.
      const rate = state === "jog" || state === "sprint" || state === "crouchWalk" ? Math.max(.6, Math.min(1.8, speed))
        : state === "climb" ? Math.max(.4, Math.min(2.5, speed)) : 1;
      next.timeScale = mapped && OWN_LOOPS[state].clip !== "run" ? 1 : rate * (mapped ? OWN_LOOPS[state].rate ?? 1 : 1);
      if (state === loop) return;
      loop = state; if (!shot) mark();
      // Two states on the same clip (own models: jog and sprint) keep running without a restart.
      if (next === current) return;
      if (!shot) fadeTo(next, current); else current.fadeOut(FADE);
    },
    play(name, speed = 1, from = 0) {
      const action = shotAction(name);
      if (!action) return;
      const before = shot ?? loopAction(loop);
      shot = action; fadeTo(action, before); mark(name);
      action.timeScale = speed; action.time = Math.min(from, action.getClip().duration);
    },
    stopShot() {
      if (!shot) return;
      const ended = shot; shot = undefined;
      fadeTo(loopAction(loop), ended); mark();
    },
    // Body animations explain actions (running, being hit), so they also run with reduced motion.
    update(dt, phase) { this.pose(dt, phase); this.free(); this.settle(dt); },
    free() {
      if (!body || !previewClip) return;
      const clip = previewClip, action = mixer.clipAction(clip), now = action.time;
      if (!solved) { solved = solveTrack([body], clip.duration, loops(clip), t => { action.time = Math.min(t, clip.duration - 1e-4); mixer.update(0); }); action.time = now; mixer.update(0); }
      solved.apply(now);
    },
    pose(dt, phase) {
      // The solver's turns come off first: the mixer writes only what the clip changes.
      body?.restore();
      if (previewClip && phase !== undefined) {
        mixer.clipAction(previewClip).time = phase * previewClip.duration;
        mixer.update(0);
      } else mixer.update(dt);
    },
    settle(dt) { follow?.(); springs?.(dt); cloth?.(dt); },
    setSolid(on) {
      body?.restore();
      body = on ? measured ??= SolidBody.of(group, height) : undefined; if (!on) solved = undefined;
      return body;
    },
    setLook(choice) { look?.(choice); },
    dispose() { mixer.stopAllAction(); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); }
  };
}

/** A clip that ends where it starts runs in circles. */
const loops = (clip: T.AnimationClip) => clip.tracks.every(t => { const n = t.getValueSize(), v = t.values; for (let i = 0; i < n; i++) if (Math.abs(v[i] - v[v.length - n + i]) > 1e-3) return false; return true; });

/** Names for tests and data attributes. */
export const riggedName = (id: RiggedCharacterId) => RIGGED_CHARACTERS.find(c => c.id === id)?.name ?? id;
