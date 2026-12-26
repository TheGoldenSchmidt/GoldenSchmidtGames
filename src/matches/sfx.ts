import { readSoundBank } from "./soundBank";

/** Match effects are recordings from the sound bank, loaded with the first match. Menu navigation shares one short mouse sample. */
const KEY = "gsg.match.sound";
let context: AudioContext | undefined;

export function soundEnabled() { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } }
export function setSoundEnabled(on: boolean, sync = true) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* optional */ }
  window.dispatchEvent(new CustomEvent("gsg:sound", { detail: { on, sync } }));
}

/** Must run inside a user gesture once so browsers allow audio. */
export function unlockSound() {
  try { context ??= new AudioContext(); if (context.state === "suspended") void context.resume(); } catch { context = undefined; }
}

let clips: Promise<Map<string, AudioBuffer[]>> | undefined, ready: Map<string, AudioBuffer[]> | undefined;

/** Loads the effects once; until then (and without them) everything runs silently. */
function loadClips(audio: AudioContext) {
  clips ??= fetch(new URL("../assets/audio/klaenge.bin", import.meta.url))
    .then(response => { if (!response.ok) throw Error("Klangbank fehlt"); return response.arrayBuffer(); })
    .then(bytes => ready = new Map([...readSoundBank(bytes)].map(([name, list]) => [name, list.map(({ rate, samples }) => {
      const buffer = audio.createBuffer(1, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      return buffer;
    })])));
  clips.catch(() => { clips = undefined; });
}

/** Unlocks the audio and fetches the effects of the minigames. */
export function prepareSfx() { unlockSound(); if (context) loadClips(context); }

let clickBuffer: Promise<AudioBuffer> | undefined;

export async function playMenuClick(direction: "forward" | "back" = "forward") {
  if (!soundEnabled()) return;
  unlockSound();
  const audio = context;
  if (!audio) return;
  try {
    clickBuffer ??= fetch(new URL("../assets/audio/menu-click.wav?no-inline", import.meta.url))
      .then(response => response.arrayBuffer())
      .then(bytes => audio.decodeAudioData(bytes));
    const buffer = await clickBuffer;
    if (!soundEnabled()) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = direction === "back" ? .72 : 1;
    source.connect(audio.destination);
    source.start();
  } catch { clickBuffer = undefined; }
}

export type Sfx = "tick" | "go" | "shot" | "hit" | "score" | "fail" | "win" | "bounce" | "power" | "boom" | "tap" |
  "slap" | "punch" | "smash" | "guard" | "parry" | "shatter" | "swing" | "splash" | "bump" | "gong";
/** Recording, loudness and pitch of each effect; `even`: melodic, always at the same pitch. */
export const SOUNDS: Record<Sfx, { clip: string; v: number; rate?: number; even?: boolean }> = {
  tick: { clip: "tick", v: .5, even: true }, go: { clip: "go", v: .7, even: true }, tap: { clip: "blip", v: .3, even: true },
  score: { clip: "chime", v: .6, even: true }, fail: { clip: "lose", v: .5, even: true }, win: { clip: "fanfare", v: .7, even: true },
  gong: { clip: "gong", v: .7, even: true },
  shot: { clip: "shot", v: .5 }, boom: { clip: "burst", v: .8 }, power: { clip: "boost", v: .6, rate: 1.1 }, bounce: { clip: "blip", v: .4, rate: .85 },
  hit: { clip: "punch", v: .8 }, slap: { clip: "slap", v: .7 }, punch: { clip: "punch", v: .9 }, smash: { clip: "smash", v: 1 }, swing: { clip: "swing", v: .5 },
  guard: { clip: "guard", v: .8 }, parry: { clip: "parry", v: .9 }, shatter: { clip: "shatter", v: .9 },
  splash: { clip: "splash", v: .5 }, bump: { clip: "bump", v: .7 }
};

const variant = new Map<Sfx, number>();

export function playSfx(kind: Sfx) {
  if (!context || !soundEnabled()) return;
  try {
    loadClips(context);
    const { clip, v, rate = 1, even } = SOUNDS[kind], list = ready?.get(clip);
    if (!list) return;
    const which = ((variant.get(kind) ?? Math.floor(Math.random() * list.length)) + 1) % list.length;
    variant.set(kind, which);
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = list[which];
    source.playbackRate.value = even ? rate : rate * (.95 + Math.random() * .1);
    gain.gain.value = v * .7;
    source.connect(gain).connect(context.destination);
    source.start();
  } catch { /* audio is optional */ }
}

export function vibrate(ms: number) { try { navigator.vibrate?.(ms); } catch { /* optional */ } }
