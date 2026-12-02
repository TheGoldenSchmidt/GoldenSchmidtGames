import assert from "node:assert/strict";
import { applyPartyAction as act, createPartyGame, miniLoading, tickParty, type PartyGame } from "../shared/party";

/**
 * Unity look: every device reports while its game still loads; the minigame (and a practice round)
 * starts only once it has loaded everywhere – at the latest at the intro deadline.
 */
const people = [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }];
let now = 400000;
const sumo = () => createPartyGame(people, undefined, true, 11, now, "free-minigame", { miniId: "sumo" });
const readyAll = (g: PartyGame) => { for (const p of g.players) if (g.phase === "mini-intro" && !g.mini!.runs[p.id].ready) g = act(g, p.id, { type: "ready" }, now += 100); return g; };

// Everyone ready, one device still loads: the intro waits, the host cannot start a practice round either.
{
  let g = sumo();
  assert.deepEqual(g.mini!.look, { renderer: "unity", view: "top" });
  assert.throws(() => act(g, "a", { type: "loading", loading: "ja" as never }, now), /Ungültig/);
  g = act(g, "b", { type: "loading", loading: true }, now += 100);
  assert.deepEqual(g.mini!.loading, ["b"]); assert.deepEqual(miniLoading(g).map(p => p.id), ["b"]);
  g = readyAll(g);
  assert.equal(g.phase, "mini-intro", "Wartet auf das Laden");
  assert.throws(() => act(g, "a", { type: "practice" }, now), /lädt noch bei: Ben/);
  g = tickParty(g, now += 1000);
  assert.equal(g.phase, "mini-intro");
  // Loaded: the minigame starts at once with the normal countdown.
  g = act(g, "b", { type: "loading", loading: false }, now += 100);
  assert.equal(g.phase, "mini-play"); assert.equal(g.mini!.startAt, now + 3000); assert.equal(g.mini!.loading, undefined);
  // A late report changes nothing.
  assert.equal(act(g, "a", { type: "loading", loading: true }, now).mini!.loading, undefined);
}

// Loading first, then ready: the last report of a device decides; a practice round waits as well.
{
  let g = sumo();
  g = act(g, "a", { type: "loading", loading: true }, now += 100);
  g = act(g, "a", { type: "loading", loading: true }, now += 100);
  assert.deepEqual(g.mini!.loading, ["a"], "Doppelte Meldung zählt einmal");
  g = act(g, "a", { type: "loading", loading: false }, now += 100);
  assert.equal(g.mini!.loading, undefined);
  g = act(g, "a", { type: "practice" }, now += 100);
  assert.equal(g.phase, "mini-play"); assert.equal(g.mini!.practice!.active, true);
}

// Web look: nothing to load, the start does not wait (also when the host switches while everyone waits).
{
  let g = sumo();
  g = act(g, "b", { type: "loading", loading: true }, now += 100);
  g = readyAll(g);
  assert.equal(g.phase, "mini-intro");
  g = act(g, "a", { type: "look", renderer: "web", view: "top" }, now += 100);
  assert.deepEqual(miniLoading(g), []);
  g = tickParty(g, now += 50);
  assert.equal(g.phase, "mini-play"); assert.equal(g.mini!.match!.id, "sumo");
}

// The intro deadline starts anyway; a device that stopped playing (passive) does not hold anyone up.
{
  let g = readyAll(act(sumo(), "b", { type: "loading", loading: true }, now += 100));
  g = tickParty(g, g.deadline);
  assert.equal(g.phase, "mini-play", "Spätestens nach der Intro-Frist");
  let h = createPartyGame([...people, { id: "c", name: "Cleo" }], undefined, true, 11, now, "free-minigame", { miniId: "sumo" });
  h = readyAll(act(h, "c", { type: "loading", loading: true }, now += 100));
  assert.equal(h.phase, "mini-intro");
  h.players.find(p => p.id === "c")!.passive = true;
  h = tickParty(h, now += 50);
  assert.equal(h.phase, "mini-play");
}

// Bots never load; in "Schlag den GoldenSchmidt" a device may already report during the bets.
{
  let g = createPartyGame([{ id: "a", name: "Ada" }, { id: "bot", name: "Bot", bot: true }], undefined, true, 3, now, "free-minigame", { miniId: "sumo" });
  g.mini!.loading = ["bot"];
  assert.deepEqual(miniLoading(g), []);
  let s = createPartyGame(people, undefined, true, 5, now, "goldenschmidt", { rounds: 2, classic: false });
  assert.equal(s.phase, "mini-bet");
  const unity = Boolean(s.mini!.look && s.mini!.look.renderer !== "web");
  s = act(s, "b", { type: "loading", loading: true }, now += 100);
  for (const p of people) s = act(s, p.id, { type: "bet", value: 1 }, now += 100);
  s = readyAll(s);
  assert.equal(s.phase, unity ? "mini-intro" : "mini-play", `${s.mini!.id}: Ladesperre nur bei Unity`);
  if (unity) { s = act(s, "b", { type: "loading", loading: false }, now += 100); assert.equal(s.phase, "mini-play"); }
}

console.log("Ladesperre erfolgreich: Start und Übungsrunde warten auf alle ladenden Geräte, Web-Ansicht, Intro-Frist, Zuschauende, Bots und Einsatzphase");
