// Each physical card has its own ID, including duplicates in the second deck.
export const rank = (card: number) => card % 13 + 2;
export const face = (card: number) => ["2","3","4","5","6","7","8","9","10","B","D","K","A"][card % 13];
export const suit = (card: number) => ["♣","♦","♥","♠"][Math.floor(card / 13) % 4];
export type Play = { seat: number; cards: number[] };
type Player = { hand: number[]; passed: boolean };
export type Game = {
  deck: number[]; players: Player[]; round: number; start: number; turns: Play[];
  memory: { seat: number; card: number }[];
  next: number; result: string; finished: number[]; removed: number[];
};
export const current = (g: Game) => (g.start + g.turns.length) % g.players.length;
export const lead = (g: Game) => g.turns.find(p => p.cards.length);
export const complete = (g: Game) => g.turns.length === g.players.length;
export const leavesTable = (cards: number[]) => cards.length >= 3 || (cards.length === 2 && rank(cards[0]) === 14);
export const drawCount = (round: number) => round === 5 ? 3 : Number(round <= 7);

export const deckSize = (seats: number) => seats <= 5 ? 52 : 104;
export function availableDraws(g: Game) {
  let reserved = 0;
  for (let round = g.round + 1; round <= 7; round++) reserved += drawCount(round) * g.players.length;
  return Math.max(0, g.deck.length - reserved);
}

function deal(g: Game) {
  for (let i = 0; i < drawCount(g.round); i++) {
    for (let j = 0; j < g.players.length && g.deck.length; j++)
      g.players[(g.start + j) % g.players.length].hand.push(g.deck.pop()!);
  }
}
export function begin(seats: number): Game {
  const deck = Array.from({length:deckSize(seats)}, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const g: Game = { deck, players: Array.from({length:seats}, () => ({hand:[], passed:false})),
    round:1, start:Math.floor(Math.random()*seats), turns:[], memory:[],
    next:0, result:"", finished:[], removed:[] };
  deal(g);
  return g;
}
export function legal(g: Game, cards: number[]) {
  const count = lead(g)?.cards.length;
  return !complete(g) && cards.length >= 1 && cards.length <= 4 && (!count || count === cards.length)
    && new Set(cards).size === cards.length && cards.every(c => g.players[current(g)].hand.includes(c) && rank(c) === rank(cards[0]));
}
// Physical copies of the same rank are interchangeable.
export function options(g: Game) {
  const groups = new Map<number, number[]>();
  for (const card of g.players[current(g)].hand) {
    const key = rank(card);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(card);
  }
  const choices: number[][] = [];
  for (const group of groups.values()) {
    for (let n = 1; n <= Math.min(4, group.length); n++) {
      const cards = group.slice(0,n);
      if (legal(g,cards)) choices.push(cards);
    }
  }
  return choices;
}
export function mayPass(g: Game, choices = options(g)) {
  return !choices.length || (!g.players[current(g)].passed && availableDraws(g) > 0);
}
function settle(g: Game, removeBonus: boolean) {
  const plays = g.turns.filter(p => p.cards.length);
  const remaining = plays.filter(p => !leavesTable(p.cards));
  const discarded = plays.filter(p => leavesTable(p.cards)).flatMap(p => p.cards);
  g.removed.push(...discarded);
  const contenders = remaining.length ? remaining : plays;
  const winner = contenders.reduce<Play | undefined>((top,p) => !top || rank(p.cards[0]) >= rank(top.cards[0]) ? p : top, undefined);
  g.next = winner?.seat ?? (g.start + 1) % g.players.length;
  g.result = winner ? 'Platz ' + (g.next+1) + ' eröffnet. Niemand nimmt auf.' : 'Alle haben gepasst.';
  if (winner && remaining.length) {
    const hand = g.players[winner.seat].hand;
    const removed: number[] = [];
    // A later matching ace would have won the tie instead.
    const openingAce = winner === plays[0] && winner.cards.length === 1 && rank(winner.cards[0]) === 14;
    if (openingAce) {
      removed.push(winner.cards[0]);
      if (removeBonus && hand.every(card => rank(card) === 14)) removed.push(...hand.splice(0));
    } else if (removeBonus && winner === plays[0] && !hand.length) {
      removed.push(...winner.cards.slice(1));
    }
    const captured = remaining.flatMap(p => p.cards).filter(c => !removed.includes(c));
    hand.push(...captured);
    g.removed.push(...removed);
    g.memory.push(...captured.map(card => ({seat:winner.seat,card})));
    g.memory = g.memory.slice(-6);
    g.result = 'Platz ' + (winner.seat+1) + ' nimmt den Stich.';
    if (openingAce) g.result += ' Das eröffnende Ass kommt aus dem Spiel.';
    if (removed.length && (!openingAce || removed.length > 1)) g.result += ' Aus dem Spiel: ' + removed.length + '.';
  }
  if (discarded.length) g.result += " " + discarded.length + " Karten der Sonderkombinationen sind aus dem Spiel.";
  if (g.round >= 7) g.finished = [...plays].reverse().map(p => p.seat).filter(i => !g.players[i].hand.length);
}
export function standings(g: Game) {
  // For tied empty hands, keep the last player to go out at the top.
  const seats = [...g.finished, ...g.players.map((_, seat) => seat).filter(seat => !g.finished.includes(seat))];
  seats.sort((a, b) => g.players[a].hand.length - g.players[b].hand.length);
  let place = 0;
  let previous = -1;
  return seats.map((seat, index) => {
    const cards = g.players[seat].hand.length;
    if (cards !== previous) place = index + 1;
    previous = cards;
    return { seat, place, cards };
  });
}
export function turn(state: Game, cards: number[], removeBonus = true): Game {
  if (complete(state) || (cards.length ? !legal(state,cards) : !mayPass(state))) return state;
  const g = structuredClone(state);
  const seat = current(g), player = g.players[seat];
  if (cards.length) {
    player.hand = player.hand.filter(c => !cards.includes(c));
    g.memory = g.memory.filter(m => !cards.includes(m.card));
    player.passed = false;
  } else {
    player.passed = options(g).length > 0;
    if (availableDraws(g)) player.hand.push(g.deck.pop()!);
  }
  g.turns.push({seat, cards:[...cards]});
  if (complete(g)) settle(g, removeBonus);
  return g;
}
// Commit the forced passes only if every remaining seat has to pass.
export function finishUnansweredOpening(opening: Game, removeBonus = true) {
  if (complete(opening)) return opening;
  let next = opening;
  while (!complete(next)) {
    if (options(next).length) return opening;
    next = turn(next, [], removeBonus);
  }
  return next;
}
export function advance(state: Game): Game {
  if (!complete(state) || state.finished.length) return state;
  const g = structuredClone(state);
  g.start = g.next;
  g.round++;
  g.turns = [];
  g.result = "";
  deal(g);
  return g;
}
export function botMove(g: Game) {
  const moves = options(g), seat = current(g);
  const high = Math.max(0,...g.turns.filter(p => !leavesTable(p.cards)).flatMap(p => p.cards.map(rank)));
  const later = new Set(g.players.map((_,i)=>i).filter(i => i !== seat && !g.turns.some(p => p.seat === i)));
  function score(cards: number[]) {
    const r = rank(cards[0]);
    if (leavesTable(cards)) return 100 + cards.length * 20;
    const safe = r < high;
    const remembered = [...later].some(i => {
      const counts = new Map<number,number>();
      for (const known of g.memory.filter(m => m.seat === i)) {
        const value = rank(known.card);
        counts.set(value,(counts.get(value) ?? 0)+1);
      }
      return [...counts].some(([value,count]) => value >= r && count >= cards.length);
    });
    const shedAces = !high && r === 14 && g.players[seat].hand.every(c => rank(c) === 14);
    const opening = !high;
    const groupCost = opening && !remembered ? (cards.length - 1) * 13 : 0;
    const finalMove = g.round >= 7 && cards.length === g.players[seat].hand.length;
    return (safe ? 35 + r : opening ? 17 - Math.abs(7-r)*2 : r) + (remembered ? 8 : 0) + cards.length * 9
      - groupCost + (shedAces ? 55 : 0) + (finalMove ? 35 : 0);
  }
  // Vary close decisions so repeated captures do not force a deterministic cycle.
  const ranked = moves.map(cards => ({cards, value: score(cards) + Math.random() * (high ? 5 : 18)}));
  ranked.sort((a,b) => b.value - a.value);
  const best = ranked[0]?.cards;
  if (best && !leavesTable(best) && high && rank(best[0]) >= high && mayPass(g,moves) && g.turns.filter(p => p.cards.length).length >= 2 && Math.random() < 0.55) return [];
  return best ?? [];
}
