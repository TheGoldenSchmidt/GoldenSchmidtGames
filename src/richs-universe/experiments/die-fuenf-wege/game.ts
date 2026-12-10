/*
 * Regeln und Wertung liegen in shared/fuenfWege.ts, damit das Experiment und die
 * Online-Fassung auf zwei Handys dieselben Figuren, Bewegungen und Punkte nutzen.
 * Hier bleiben nur der Rundenstart an einem Gerät und der Bot.
 */
import {
  army,
  canMoveTo,
  emptyArmy,
  visibleArmy, defaultSpecials, specialists, validRoster,
  indices, power,
  moveFigure,
  movableSources,
  shuffle,
  swapPriority,
  ways,
  type Piece, type Army,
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

function player(bot: boolean, previous?: Piece[]): Army {
  let roster = [...(previous ?? defaultSpecials)];
  if (bot) {
    // Keep at least two veterans between games; draw legal replacements from the reserve.
    const slots = shuffle([0,1,2,3]).slice(0,previous ? 2 : 4);
    for (const slot of slots) {
      const options = shuffle(specialists).map(k=>roster.map((v,i)=>i===slot?k:v));
      roster = options.find(next=>validRoster(next,previous)) ?? roster;
    }
  }
  return {
    ...emptyArmy(),
    previous, roster,
    cells: bot ? army(roster) : emptyArmy().cells,
    priorities: bot ? shuffle([1, 2, 3, 4, 5]) : [1, 2, 3, 4, 5],
  };
}
export function newRound(twoPlayers = false, previous?: Piece[][]): Round {
  return {
    players: [player(false,previous?.[0]), player(!twoPlayers,previous?.[1])],
    step: -1,
    events: [],
  };
}
export function botDecision(g: Round) {
  const bot = g.players[1];
  while (bot.moves && Math.random() < 0.7) {
    const options = movableSources(bot).flatMap(from=>indices.filter(to=>canMoveTo(bot,from,to)).map(to=>({from,to})));
    if (!options.length) break;
    // Evaluate own synergies and threats against revealed enemies only.
    function value(p: Army) {
      return ways.reduce((total,r)=>{
        const slots = indices.slice(5*r,5*r+5);
        const enemy = visibleArmy(g.players[0], true);
        const seen = slots.filter(i=>enemy.open[i] && enemy.cells[i]);
        const own = slots.map(i=>p.cells[i]);
        const attack = seen.some(i=>enemy.cells[i]==="guard") ? 0 :
          Number(own.includes("assassin") || own.includes("bolt")) * Math.min(2,seen.length)
          + Number(own.includes("bow") && seen.some(i=>i%5>=3));
        const margin = power(p,r,false) + attack - power(enemy,r,true);
        return total + p.priorities[r] * Math.tanh(margin/4);
      },0);
    }
    const best = shuffle(options).map(move=>{
      const copy=structuredClone(bot);
      moveFigure(copy,move.from,move.to);
      return {...move,score:value(copy)};
    }).sort((a,b)=>b.score-a.score)[0];
    if (best.score<value(bot)) break;
    moveFigure(bot,best.from,best.to);
  }
  if (Math.random() < 0.5) {
    const [a, b] = shuffle(ways);
    swapPriority(bot, a, b);
  }
}
