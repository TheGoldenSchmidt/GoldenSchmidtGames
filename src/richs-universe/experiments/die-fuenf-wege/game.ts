// Die Regeln liegen in shared/fuenfWege.ts, damit die Online-Fassung für zwei
// Handys dieselbe Wertung nutzt. Hier bleiben nur Bot und lokaler Rundenstart.
import {
  army,
  canChangePriority,
  canSwap,
  emptyArmy,
  indices,
  shuffle,
  swapFigures,
  swapPriority,
  ways,
  type Army,
  type Round,
} from "../../../../shared/fuenfWege";

export {
  army,
  canChangePriority,
  canSwap,
  currentWay,
  exchange,
  indices,
  lane,
  pieces,
  power,
  result,
  reveal,
  shuffle,
  swapFigures,
  swapPriority,
  teams,
  types,
  ways,
  type Piece,
  type Round,
  type Side,
} from "../../../../shared/fuenfWege";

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
  const bot = g.players[1],
    cells = shuffle(indices.filter((i) => canSwap(bot, i))),
    rows = shuffle(ways.filter((r) => canChangePriority(bot, r)));
  if (cells.length >= 2 && Math.random() < 0.3)
    swapFigures(bot, cells[0], cells[1]);
  if (rows.length >= 2 && Math.random() < 0.16)
    swapPriority(bot, rows[0], rows[1]);
}
