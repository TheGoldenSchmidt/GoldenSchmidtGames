/** Liest die Klangbank aus `scripts/assets/build-sounds.mjs` (IMA-ADPCM); dasselbe Format nutzt Unity (`SoundBank.cs`). */
export interface BankClip { rate: number; samples: Float32Array }

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371,
  408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132,
  7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
];
const NEXT = [-1, -1, -1, -1, 2, 4, 6, 8];

/** Alle Klänge nach Namen; mehrere unter einem Namen sind Varianten desselben Klangs. */
export function readSoundBank(bytes: ArrayBuffer): Map<string, BankClip[]> {
  const view = new DataView(bytes), text = (at: number, length: number) => String.fromCharCode(...new Uint8Array(bytes, at, length));
  if (bytes.byteLength < 6 || text(0, 4) !== "GSGS") throw Error("Keine Klangbank");
  const heads: { name: string; rate: number; length: number; value: number; index: number }[] = [];
  let p = 6;
  for (let i = view.getUint16(4, true); i > 0; i--) {
    const n = view.getUint8(p), at = p + 1 + n;
    heads.push({ name: text(p + 1, n), rate: view.getUint16(at, true), length: view.getUint32(at + 2, true), value: view.getInt16(at + 6, true), index: view.getUint8(at + 8) });
    p = at + 9;
  }
  const bank = new Map<string, BankClip[]>();
  for (const { name, rate, length, ...start } of heads) {
    const samples = new Float32Array(length); let { value, index } = start;
    for (let i = 0; i < length; i++) {
      const code = view.getUint8(p + (i >> 1)) >> ((i & 1) * 4) & 15, size = STEPS[index];
      const move = (size >> 3) + (code & 4 ? size : 0) + (code & 2 ? size >> 1 : 0) + (code & 1 ? size >> 2 : 0);
      value = Math.max(-32768, Math.min(32767, code & 8 ? value - move : value + move));
      index = Math.max(0, Math.min(88, index + NEXT[code & 7]));
      samples[i] = value / 32768;
    }
    p += (length + 1) >> 1;
    bank.set(name, [...bank.get(name) ?? [], { rate, samples }]);
  }
  if (p !== bytes.byteLength) throw Error("Klangbank unvollständig");
  return bank;
}
