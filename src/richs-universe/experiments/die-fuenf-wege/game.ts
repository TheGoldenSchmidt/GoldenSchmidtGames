/*
 * Regeln und Wertung liegen in shared/fuenfWege.ts, damit das Experiment und die
 * Online-Fassung auf zwei Handys dieselben Figuren, Bewegungen und Punkte nutzen.
 * Hier bleiben nur der Rundenstart an einem Gerät und der Bot.
 */
import {
  army,
  canMoveTo,
  emptyArmy,
  indices,
  moveFigure,
  movableSources,
  shuffle,
  swapPriority,
  ways,
  type Army,
  type Round,
} from "../../../../shared/fuenfWege";

export {
  army,
  canMoveTo,
  canStartMove,
  currentWay,
  exchange,
  indices,
  lane,
  movableSources,
  moveFigure,
  pieces,
  power,
  result,
  reveal,
  shuffle,
  swapPriority,
  teams,
  types,
  ways,
  type Piece,
  type Round,
  type Side,
} from "../../../../shared/fuenfWege";

export type Phase = "planning" | "front" | "tactics" | "rear" | "result";

function player(bot: boolean): Army {
  return {
    ...emptyArmy(),
    cells: bot ? army() : emptyArmy().cells,
    priorities: bot ? shuffle([1, 2, 3, 4, 5]) : [1, 2, 3, 4, 5],
  };
}
export function newRound(twoPlayers = false): Round {
  return {
    players: [player(false), player(!twoPlayers)],
    step: -1,
    events: [],
  };
}
export function botDecision(g: Round) {
  const bot = g.players[1];
  while (bot.moves && Math.random() < 0.7) {
    const [from] = shuffle(movableSources(bot));
    if (from === undefined) break;
    const [to] = shuffle(indices.filter(i => canMoveTo(bot, from, i)));
    moveFigure(bot, from, to);
  }
  if (Math.random() < 0.5) {
    const [a, b] = shuffle(ways);
    swapPriority(bot, a, b);
  }
}
