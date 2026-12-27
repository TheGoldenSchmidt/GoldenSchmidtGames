/**
 * Course of the two fatalities the game had before "Goldene Statue" with molten gold and "Galgen" (finishers.ts), in
 * seconds after they start, for the old versions in the pilot: specialScene.ts and their effects (finisherEffects.ts).
 */
export const STATUE = { light: [0, 1.7], rise: [.5, 2.1], still: 1.3, crack: 2.1, burst: 2.9 } as const, MAW = { open: [0, .7], reach: [.4, 1.2], sink: [1.3, 2.7], deep: 2.3, shut: [2.8, 3.3] } as const;
const clamp = (x: number) => Math.min(1, Math.max(0, x)), smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };

/**
 * What the effects are laid out for: the loser stands `at` metres before the winner, is caught at `hit`, and at `end` it
 * is over; `gone`: nothing is left of the loser. The winner takes the pose `clip` within `takes` seconds (.8 of its own
 * speed).
 */
export const FINISHERS = {
  statue: { at: 1.5, hit: STATUE.still, end: STATUE.burst, gone: STATUE.burst, clip: "aimUp", takes: .17 / .8 },
  schlund: { at: 3.1, hit: MAW.sink[0], end: MAW.shut[0], gone: MAW.sink[1], clip: "spellShoot", takes: .5 / .8 }
} as const;
export type StagedFatality = keyof typeof FINISHERS;
/** Way of the loser, away from the winner and up (m): the cracking statue trembles, the maw pulls down. */
export const loserWay = (id: StagedFatality, t: number): [number, number] => id === "schlund" ? [0, -MAW.deep * smooth((t - MAW.sink[0]) / (MAW.sink[1] - MAW.sink[0]))]
  : [t < STATUE.crack || t >= STATUE.burst ? 0 : .018 * Math.sin(t * 171) * smooth((t - STATUE.crack) / .5), 0];
