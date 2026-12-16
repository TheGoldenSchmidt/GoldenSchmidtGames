/**
 * Contact building blocks of both fighting games. The C# ports use the same rules
 * (Unity `Runtime/Common/CombatKit.cs`).
 *
 * Kept per game on purpose: the hit book (Super Schulterkampf hits a fighter once per move, Golden
 * Kombat once per hit box) and the collecting and applying of contacts, whose rules differ.
 */

/** Frame windows are half open: active from `from` ms into the move up to, not including, `to`. */
export const inWindow = (t: number, from: number, to: number) => t >= from && t < to;

/**
 * The order of everything within a sub-step: by id, compared like C#'s `StringComparer.Ordinal`,
 * never by joining order. So simultaneous contacts and the room's player list cannot decide a fight.
 */
export const byId = <T extends { id: string }>(list: readonly T[]) => [...list].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
