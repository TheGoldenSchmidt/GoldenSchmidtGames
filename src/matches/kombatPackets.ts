import type { MatchInput } from "../../shared/matches/types";

/** A packet has only one direction. Remember each tap until the pacer can send it,
 * even when a thumb lets go before the next packet or a command awaits acknowledgement. */
export function kombatPackets() {
  type Tap = { x: number; y: number; command?: number };
  const pending: Tap[] = [];
  function tap({ x, y }: MatchInput, command?: number) {
    pending.push({ x, y, command });
  }
  function take(input: MatchInput, usedA: number, usedN: number) {
    // Don't delay A behind an unrelated, unconfirmed command. Only cn requires serialisation.
    const index = pending.findIndex(t => t.command === undefined || input.cn <= usedN || input.n === t.command);
    const press = index < 0 ? undefined : pending.splice(index, 1)[0];
    if (press) {
      if (press.command === undefined) input.ca++;
      else { input.cn++; input.n = press.command; }
    }
    const { x, y } = press ?? input;
    return {
      packet: { ...input, x, y, hb: input.ca > usedA || Math.hypot(x, y) > .08 },
      pressed: !!press, more: !!press && pending.length > 0
    };
  }
  return { tap, take, clear: () => { pending.length = 0; }, waiting: () => pending.length > 0 };
}
