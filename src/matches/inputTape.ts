/**
 * The last inputs of the fight training and what the rules made of them. A press is read from the
 * rules' own queue with the direction they read for it, so the display is the same for Unity and the
 * web view and never guesses. Arrows are screen directions: what was pressed is what stands there.
 */
import { attackDirection, dirOf, GK, MOVES as KOMBAT_MOVES, type Kombatant, type KombatGame } from "../../shared/matches/goldenKombat";
import { MOVES as FIGHT_MOVES, SK, type Brawler, type FightGame, type MoveDef } from "../../shared/matches/schulterkampf";
import { platformDir, platformHigh } from "../../shared/matches/combat/input";
import type { MatchState } from "../../shared/matches/types";
import { FIGHT_MOVE_NAMES, KOMBAT_MOVE_NAMES } from "./moveNames";

export interface TapeEntry {
  id: number;
  /** Screen direction (→ ← ↓ ↑ ↗ ↖ ↘ ↙), twice for a double tap, "" when neutral. */
  arrows: string;
  /** The button as the combo lists call it, "" for a double tap. */
  key: string;
  /** Spezial pressed with the block held. */
  block: boolean;
  /** `wait`: not run yet, `move`: started a move, `end`: the last move of a combo, `none`: started nothing. */
  state: "wait" | "move" | "end" | "none";
  /** The move, or why there was none. */
  text: string;
  /** Continues the combo of the entry before. */
  linked: boolean;
}
interface Press { k: string; x: number; y: number; at: number; boost?: boolean }
interface Row extends TapeEntry { press: Press; act: string; actAt: number; why: string }
export interface InputTape { entries: Row[]; nextId: number; act: string; actAt: number; airborne: boolean; airJumps: number; held: boolean }

/** At most this many entries stay; the display shows as many as fit. */
const KEEP = 8;
export const newInputTape = (): InputTape => ({ entries: [], nextId: 1, act: "", actAt: -1, airborne: false, airJumps: 0, held: false });

// Index of the rules' directions for a fighter who faces right.
const ARROWS = ["", "→", "←", "↓", "↑", "↗", "↖", "↘", "↙"];
const sideways = (arrow: string) => arrow === "→" || arrow === "←" ? arrow : "";
const KOMBAT_KEYS: Record<string, string> = { attack: "A", a: "Schlag", b: "Tritt", jump: "Sprung", dash: "", sp2: "Spezial", sp: "Spezial", su: "Super", th: "Wurf", bl: "Block" };
const FIGHT_KEYS: Record<string, string> = { a: "A", b: "Spezial", j: "Sprung", d: "Block", t: "Aufheben" };

function kombatArrows(k: string, x: number, y: number) {
  if (k === "dash") return x > 0 ? "→→" : "←←";
  if (k === "th" || k === "bl") return "";
  const arrow = ARROWS[k === "attack" ? attackDirection(x, y, 1) : dirOf(x, y, 1)];
  return k === "jump" ? sideways(arrow) : arrow;
}
function fightArrows(k: string, x: number, y: number) {
  if (k === "t") return "";
  if (k === "a" && platformHigh(x, y)) return x < 0 ? "↖" : "↗";
  const arrow = ["", x < 0 ? "←" : "→", "↑", "↓"][platformDir(x, y)];
  return k === "j" ? sideways(arrow) : arrow;
}

/** The own stick right now as an attack would read it, as a screen arrow. */
export function liveArrow(s: MatchState, me: string) {
  const { x, y } = s.players.find(p => p.id === me)?.input ?? { x: 0, y: 0 };
  return s.id === "goldenkombat" ? kombatArrows((s.game as KombatGame).controlsVersion === 2 ? "attack" : "a", x, y) : fightArrows("a", x, y);
}

/** Does the rules' data lead from one move into the other when the button comes again? */
function continues(kombat: boolean, from: string, to: string) {
  if (!from || !to) return false;
  if (kombat) { const def = (KOMBAT_MOVES as Record<string, { next?: { a?: string; b?: string } }>)[from]; return def?.next?.a === to || def?.next?.b === to; }
  const def: MoveDef | undefined = (FIGHT_MOVES as Record<string, MoveDef>)[from];
  return def?.chain === to || Object.values(def?.finish ?? {}).some(act => act === to);
}
const isEnd = (kombat: boolean, act: string) => kombat ? !("next" in (KOMBAT_MOVES as Record<string, object>)[act]) : !(FIGHT_MOVES as Record<string, MoveDef>)[act].chain;

/** Follows the rules: call it after every own control packet and after every step. */
export function readInputs(tape: InputTape, s: MatchState, id: string) {
  const kombat = s.id === "goldenkombat";
  const gk = kombat ? (s.game as KombatGame).players[id] : undefined, sk = kombat ? undefined : (s.game as FightGame).players[id];
  const me = (gk ?? sk)!, input = s.players.find(p => p.id === id)!.input;
  const names: Record<string, string | undefined> = kombat ? KOMBAT_MOVE_NAMES : FIGHT_MOVE_NAMES;
  const arrows = kombat ? kombatArrows : fightArrows;
  const queue = me.queue as readonly Press[];
  for (const press of queue) if (!tape.entries.some(e => e.press === press)) {
    const key = (kombat ? KOMBAT_KEYS : FIGHT_KEYS)[press.k];
    tape.entries.push({ id: tape.nextId++, press, key: press.k === "t" && sk?.weapon ? "Werfen" : key, arrows: arrows(press.k, press.x, press.y), block: !!press.boost,
      state: "wait", text: "", linked: false, act: "", actAt: -1, why: "" });
  }
  if (tape.entries.length > KEEP) tape.entries.splice(0, tape.entries.length - KEEP);

  const start = (e: Row, act: string) => {
    e.linked = continues(kombat, tape.entries[tape.entries.indexOf(e) - 1]?.act ?? "", act);
    e.act = act; e.actAt = me.actAt; e.text = `${names[act]}${gk?.boost ? " verstärkt" : ""}`;
    e.state = e.linked && isEnd(kombat, act) ? "end" : "move";
  };
  const waiting = tape.entries.filter(e => e.state === "wait"), done = waiting.filter(e => !queue.includes(e.press));
  const expired = (e: Row) => s.time - e.press.at > (kombat ? GK : SK).buffer;
  if (me.act && names[me.act] && (me.act !== tape.act || me.actAt !== tape.actAt)) {
    const same = tape.entries.find(e => e.act && e.actAt === me.actAt), charge = tape.act === "charge" ? tape.entries.findLast(e => e.act === "charge") : undefined;
    if (same ?? charge) {
      // The direction came a moment after the tap, or the charge was released: the stick now decides.
      const e = (same ?? charge)!;
      e.arrows = arrows(e.press.k, input.x, input.y); start(e, me.act);
    } else {
      const by = done.findLast(e => !expired(e) && !["jump", "j"].includes(e.press.k) && (e.press.k === "bl") === (me.act === "breaker"));
      if (by) start(by, me.act);
    }
  }
  for (const e of waiting) {
    if (e.state !== "wait") continue;
    if (!done.includes(e)) { e.why = busy(gk, sk, s.time) || e.why; continue; }
    // A block held through a running move guards as soon as that ends.
    if (e.press.k === "bl" && !gk!.guard && input.ha) continue;
    const now = busy(gk, sk, s.time);
    const [state, text] = expired(e) && e.press.k !== "bl" ? ["none", e.why || "zu früh"] as const : withoutMove(tape, e.press.k, gk, sk);
    // A hit in the same step cut the move off before it showed.
    e.state = state; e.text = state === "none" && now === "getroffen" ? now : text;
  }
  tape.act = me.act; tape.actAt = me.actAt;
  tape.airborne = gk ? !gk.ground : sk!.ground < 0; tape.airJumps = sk?.airJumps ?? 0; tape.held = gk?.stun === "held";
}

/** Why a press has to wait. */
function busy(gk: Kombatant | undefined, sk: Brawler | undefined, now: number) {
  if (gk ? gk.stun && gk.stun !== "block" : now < sk!.hitUntil) return "getroffen";
  return (gk ?? sk)!.act || gk?.stun || sk?.helpless ? "zu früh" : "";
}

/** A press the rules took without starting a move. */
function withoutMove(tape: InputTape, k: string, gk: Kombatant | undefined, sk: Brawler | undefined): readonly ["move" | "none", string] {
  if (sk) {
    if (k === "j") return sk.airJumps < tape.airJumps ? ["move", "Luftsprung"] : sk.ground < 0 && !tape.airborne ? ["move", "Sprung"] : ["none", "kein Sprung übrig"];
    return ["none", k === "t" ? "nichts in Reichweite" : k === "d" ? "zu früh" : "ohne Wirkung"];
  }
  const me = gk!;
  if (k === "bl") return me.guard ? ["move", me.crouch ? "Tiefe Deckung" : "Deckung"] : ["none", "zu früh"];
  if (k === "jump") return me.ground ? ["none", "ohne Wirkung"] : ["move", "Sprung"];
  if (k === "th" && tape.held && me.stun !== "held") return ["move", "Wurf gelöst"];
  if (k === "su") return ["none", "Leiste nicht voll"];
  if (k === "dash") return ["none", "zu früh"];
  if (!me.ground) return ["none", "schon genutzt"];
  return ["none", k === "sp" || k === "sp2" ? "noch unterwegs" : "ohne Wirkung"];
}
