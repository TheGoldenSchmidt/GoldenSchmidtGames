import { register } from "node:module";
import { boardWalking } from "../src/lib/boardMotion";
import {boardGame} from "./party-fixtures";
import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import { createKribbelnGame, KRIBBEL_DICE_FACES, KRIBBEL_ROWS } from "../shared/kribbeln";
import { createQwixxGame } from "../shared/qwixx";
import { createDurakGame } from "../shared/durak";
import { KribbelnGameScreen } from "../src/screens/KribbelnGameScreen";
import { KribbelnDice } from "../src/components/KribbelnDice";
import { KribbelnTask } from "../src/components/KribbelnTask";
import { QwixxGameScreen } from "../src/screens/QwixxGameScreen";
import { QwixxDice } from "../src/components/QwixxDice";
import { DurakGameScreen } from "../src/screens/DurakGameScreen";
import type { RoomState } from "../shared/types";
import { InstallPrompt } from "../src/components/InstallPrompt";
import { PartyGameScreen } from "../src/screens/PartyGameScreen";
import { RollItUpBoard } from "../src/components/RollItUpBoard";
import { Collection } from "../src/components/RollItUp";
import { stationsOf } from "../shared/partyBoard";
const STATIONS = stationsOf({ mode: "roll-it-up" });
import { createPartyGame, createSoloMini, publicParty, tickParty } from "../shared/party";
import { PartyMini } from "../src/components/PartyMini";
import { ACTION_MINI_IDS } from "../shared/partyArena";
import { MATCH_IDS, MATCH_MODULES } from "../shared/matches/framework";
import { LocalSetupScreen } from "../src/screens/LocalSetupScreen";
import { ReihenSpielGameScreen } from "../src/screens/ReihenSpielGameScreen";
import { createWegeGame, finishWegeTactic, moveWegeFigure, nextWegeGame, placeWege, publicWege, type Piece, type WegeGame } from "../shared/fuenfWege";
import { GameCardFace } from "../src/components/GameCardFace";
import { RaceGameScreen } from "../src/screens/RaceGameScreen";
import { RaceSettings } from "../src/components/RaceSettings";
import { createRaceGame, endRace, goalRace, nextRace, publicRace, RACE_DEFAULTS, readyRace, tickRace, type RaceGame } from "../shared/race";
import { BluffGameScreen } from "../src/screens/BluffGameScreen";
import { createBluffGame, nextBluff, publicBluff, voteBluff, writeBluff, type BluffGame } from "../shared/bluff";
import { QuizGameScreen, quizNumber } from "../src/screens/QuizGameScreen";
import { answerQuiz, createQuizGame, nextQuiz, publicQuiz, reportQuiz, type QuizGame } from "../shared/quiz";
import { QUIZ_CATEGORIES, type QuizQuestion } from "../shared/quizPack/types";
import { GAME_GROUPS, getGame } from "../shared/games";
import { miniName, READY_MINI_IDS, WORKSHOP_MINI_IDS } from "../shared/minigameCatalog";
import { chooseReihenRps, continueReihen, createReihenGame, placeReihenLines, publicReihen, revealReihenLine, type ReihenGame } from "../shared/reihenSpiel";
import { MinigameSettings } from "../src/components/MinigameSettings";
import { applyPartyAction } from "../shared/party";

// Richs Feldkarte bindet Drucke (webp) und CSS ein; außerhalb von Vite liefert dieser Lader nur die Adresse.
register("data:text/javascript," + encodeURIComponent(`export async function load(url, context, next) {
  if (/\\.(css|webp|png)$/.test(url)) return { format: "module", shortCircuit: true, source: "export default " + JSON.stringify(url) + ";" };
  return next(url, context);
}`));
const { FuenfWegeGameScreen } = await import("../src/screens/FuenfWegeGameScreen");

const players = [{ id: "a", name: "Anna" }, { id: "b", name: "Ben" }];
// tsx verwendet außerhalb des Vite-Builds den klassischen JSX-Laufzeitpfad.
Object.assign(globalThis, { React });
const profile = { id: "a", username: "Anna" };
const room: RoomState = { code: "ABCDE", hostId: "a", players: players.map(p => ({ ...p, connected: true, ready: true, score: 0 })), config: { gameId: "kribbeln", playerCount: 2 }, phase: "playing" };
const exit = () => {};
room.kribbelnGame = createKribbelnGame(players);
const startScreen = renderToString(<KribbelnGameScreen profile={profile} initialRoom={room} onExit={exit} />);
assert.match(startScreen, /Würfeln/);
assert.match(startScreen.replace(/<!--.*?-->/g, ""), /Runde 1 \/ 10/);
assert.match(startScreen, /Würfelkiste/);
assert.match(startScreen, /Würfelbecher schütteln/);
assert.equal((startScreen.match(/data-die-index=/g) ?? []).length, 6);
assert.equal((startScreen.match(/die-face die-face--/g) ?? []).length, 36);
const physicalDice = KRIBBEL_DICE_FACES.map(faces => ({ ...faces[0] }));
const dice = renderToString(<KribbelnDice dice={physicalDice} kept={[0, 2]} disabled={false} rollKey="1" onToggle={() => {}} />);
assert.equal((dice.match(/aria-pressed="true"/g) ?? []).length, 2);
assert.equal((dice.match(/die-face die-face--/g) ?? []).length, 36);
assert.match(dice, /Grün 1/);
assert.match(dice, /✓ Bleibt/);
const fallingDice = renderToString(<KribbelnDice dice={physicalDice} kept={[]} disabled rolling rollKey="2" onToggle={() => {}} />);
assert.equal((fallingDice.match(/kribbel-face-color--/g) ?? []).length, 36);
assert.doesNotMatch(fallingDice, /kribbel-face--hidden|Grün 1|Rot 1/);
assert.match(fallingDice, /Würfel 1 fliegt/);
for (const row of KRIBBEL_ROWS) {
  const task = renderToString(<KribbelnTask task={row.task} label={row.label} dice={physicalDice} rolling previousBest={17} />);
  assert.match(task, /role="img"/); assert.match(task, /data-state="waiting"/);
  assert.doesNotMatch(task, /Aufgabe erfüllt/);
}
room.kribbelnGame.finished = true; room.kribbelnGame.row = 10; room.kribbelnGame.winners = ["a"];
assert.match(renderToString(<KribbelnGameScreen profile={profile} initialRoom={room} onExit={exit} />), /Partie beendet/);
room.game = createQwixxGame(players);
const qwixxStart = renderToString(<QwixxGameScreen profile={profile} initialRoom={room} onExit={exit} />);
assert.match(qwixxStart, /Würfelbecher schütteln/);
assert.equal((qwixxStart.match(/data-die-id=/g) ?? []).length, 6);
assert.equal((qwixxStart.match(/kribbel-face-color--white/g) ?? []).length, 12);
const qwixxDice = renderToString(<QwixxDice dice={{ white: [2, 3], colors: { red: null, yellow: 4, green: 5, blue: 6 } }} closedRows={["red"]} rolling inCup={false} cupRef={{ current: null }} rollKey="1-0-1" />);
assert.equal((qwixxDice.match(/die-face die-face--/g) ?? []).length, 36);
assert.equal((qwixxDice.match(/is-rolling/g) ?? []).length, 5);
assert.match(qwixxDice, /Roter Würfel entfernt/);
assert.doesNotMatch(qwixxDice, /antippen zum Behalten|aria-pressed/);
room.game.phase = "finished"; room.game.winnerIds = ["a"];
assert.match(renderToString(<QwixxGameScreen profile={profile} initialRoom={room} onExit={exit} />), /Fehlwürfe/);
room.durakGame = createDurakGame(players); room.durakGame.phase = "finished"; room.durakGame.durakId = "b";
assert.match(renderToString(<DurakGameScreen profile={profile} initialRoom={room} onExit={exit} />), /Ben ist der Durak/);
room.config.gameId="party";
room.partyGame=boardGame(players,{rounds:5},true,123);
const partyStart=renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>);
assert.match(partyStart,/Inselparty/);assert.match(partyStart,/Inselkarte/);assert.match(partyStart,/Trophäenstand/);
// Last rounds: header mark, doubled field labels and the announcement before the first roll.
const finalRoom=structuredClone(room);finalRoom.partyGame!.round=3;finalRoom.partyGame!.turn=0;finalRoom.partyGame!.phase="turn";finalRoom.partyGame!.finalStretch={round:3,help:[{id:"b",item:"double"}]};
const plain=(html:string)=>html.replaceAll("<!-- -->","");
const finalTurn=plain(renderToString(<PartyGameScreen profile={profile} initialRoom={finalRoom} onExit={exit}/>));
assert.match(finalTurn,/Schlussrunde/);assert.match(finalTurn,/Die letzten 3 Runden!/);assert.match(finalTurn,/Rückenwind für Ben: Doppelwürfel im Inventar/);
finalRoom.partyGame!.turn=1;assert.doesNotMatch(renderToString(<PartyGameScreen profile={profile} initialRoom={finalRoom} onExit={exit}/>),/party-final-call/,"Die Ansage endet nach dem ersten Zug");
assert.doesNotMatch(partyStart,/Schlussrunde/);
room.partyGame.phase="finished";room.partyGame.winners=["a"];
assert.match(renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>),/Die Insel feiert euch/);
// The verdict addresses only the winners; bonus trophies are listed for everyone.
room.partyGame.bonus=[{id:"minis",winners:["b"],value:4},{id:"walker",winners:["a","b"],value:40},{id:"unlucky",winners:[],value:0}];room.partyGame.winners=["b"];
const finale=plain(renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>));
assert.match(finale,/Bonus-Trophäen/);assert.match(finale,/Minispiel-Ass/);assert.match(finale,/Meiste verlorene Münzen: nicht vergeben/);
assert.match(finale,/gewinnt die Inselparty!/);assert.doesNotMatch(finale,/Du gewinnst/);
assert.match(renderToString(<PartyGameScreen profile={{id:"b",username:"Ben"}} initialRoom={room} onExit={exit}/>),/Du gewinnst die Inselparty!/);
room.config.gameId="roll-it-up";
room.partyGame=boardGame(players,{rounds:5},true,123,100000,"roll-it-up");
room.partyGame.turn=room.partyGame.order.indexOf(profile.id);
room.partyGame.phase="supply";
room.partyGame.players.find(p=>p.id===profile.id)!.position=2;
const purchase=renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>).replace(/<!--.*?-->/g,"");
assert.match(purchase,/Grinder kaufen/);
assert.doesNotMatch(purchase,/Trophäe/);
const rollBoard=()=>renderToString(<RollItUpBoard game={room.partyGame!} viewer={profile.id} now={100000} busy={false} rolling={false} blocked={false} connected={true} error="" send={()=>{}} onMenu={exit} onInventory={exit}/>).replace(/<!--.*?-->/g,"");
const collector=room.partyGame.players.find(p=>p.id===profile.id)!;
assert.doesNotMatch(rollBoard(),/Danach|Set wächst|du bist dran/);
room.partyGame.phase="summary";room.partyGame.log=["Anna: +3 Münzen"];
const summary=rollBoard();
assert.equal((summary.match(/\+3 Münzen/g)??[]).length,1);
assert.doesNotMatch(summary,/Anna: \+3|Als Nächstes|Münzen in diesem Zug|du bist dran/);
collector.coins=2;collector.supplies=[2];
const collection=renderToString(<Collection game={room.partyGame} player={collector}/>).replace(/<!--.*?-->/g,"");
assert.match(collection,/Gesammelt/);assert.match(collection,/noch 3 nötig/);
room.partyGame.phase="path";collector.position=31;room.partyGame.steps=4;
assert.doesNotMatch(rollBoard(),/Zum Jayspot/);
collector.supplies=STATIONS.map(s=>s.field);
const goalRoute=rollBoard();
assert.match(goalRoute,/Set komplett · auf zum Jayspot/);
assert.match(goalRoute,/aria-pressed="true"><strong>✓ Zum Jayspot/);
room.partyGame.phase="turn";room.partyGame.turn=room.partyGame.order.indexOf("b");
assert.match(rollBoard(),/Ben ist am Zug/);
assert.doesNotMatch(rollBoard(),/Würfeln &amp; losziehen/);
assert.match(rollBoard(),/6 \/ 6/);
room.partyGame.turn=room.partyGame.order.indexOf(profile.id);
room.partyGame.phase="finished";room.partyGame.winners=[profile.id];
assert.match(renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>).replace(/<!--.*?-->/g,""),/Anna gewinnt Roll It Up!/);
for(const id of ACTION_MINI_IDS){const practice=createSoloMini(id);assert.ok(renderToString(<PartyMini game={publicParty(practice,"practice")} id="practice" now={Date.now()} send={()=>{}}/>).length>100);}
// Neue Match-Spiele: Bühne mit HUD, Zwischenstand, Spielfeld und Touch-Steuerung (Einzelspiel gegen Bots).
for(const id of MATCH_IDS){const practice=createSoloMini(id),html=renderToString(<PartyMini game={publicParty(practice,"practice")} id="practice" now={practice.mini!.startAt-1000} send={()=>{}}/>);assert.match(html,/match-stage/);assert.match(html,/Zwischenstand/);assert.match(html,new RegExp(MATCH_MODULES[id].meta.name));}
const localSetup=renderToString(<LocalSetupScreen onRace={exit} onTest={exit} onBack={exit} onStart={exit}/>).replaceAll("<!-- -->","");assert.match(localSetup,/Qwixx/);
// Party modes appear only in the bot section: each human still plays on an own device, bots fill the other places.
// The sections of the game selection in their order; every game that runs on one phone stands in its section.
const sections=GAME_GROUPS.map(group=>localSetup.indexOf(`>${group.title}</h2>`));assert.ok(sections.every((at,i)=>at>(sections[i-1]??-1)),"Gruppen in fester Reihenfolge");
for(const [name,title] of [["Golden Kombat","Kampfspiele"],["Super Schulterkampf","Kampfspiele"],["GoldenSchmidts Kart Adventure","Rennspiele"],["GoldenSchmidts Tricky Tracks","Rennspiele"],["Inselparty","Partyspiele"],["Roll It Up!","Partyspiele"],["Qwixx","Karten, Würfel und Taktik"],["Kribbeln","Karten, Würfel und Taktik"],["Durak","Karten, Würfel und Taktik"],["Schlag den GoldenSchmidt","Minispiele"],["Freies Minispiel","Minispiele"]]){
  const card=`<strong>${name}</strong>`,at=GAME_GROUPS.findIndex(group=>group.title===title);
  assert.ok(localSetup.indexOf(card)>sections[at]&&localSetup.indexOf(card)<(sections[at+1]??localSetup.length),`${name} steht unter ${title}`);assert.equal(localSetup.split(card).length,2,`${name} genau einmal`);
}
// Unfinished minigames wait in a closed area of their own at the end.
const workshop=localSetup.indexOf("Noch in Bearbeitung");assert.ok(workshop>sections.at(-1)!);assert.doesNotMatch(localSetup,/<details class="workshop" open/);
for(const id of WORKSHOP_MINI_IDS)assert.ok(localSetup.indexOf(`>${miniName(id)}</button>`)>workshop,miniName(id));
for(const id of READY_MINI_IDS)assert.ok(!localSetup.includes(`>${miniName(id)}</button>`),miniName(id));
assert.equal((localSetup.match(/1–5 Bots/g)??[]).length,5);assert.equal((localSetup.match(/1 Bot(?!s)/g)??[]).length,1,"Golden Kombat ist ein Duell gegen einen Bot");assert.doesNotMatch(localSetup,/Minispiele testen/);
// Freigegebene Unity-Rennspiele stehen ohne Entwicklerkonto im Menü, die übrigen Unity-Testspiele nicht.
for(const name of ["GoldenSchmidts Kart Adventure","GoldenSchmidts Tricky Tracks"])assert.equal(localSetup.split(`<strong>${name}</strong>`).length,2,`${name} für alle sichtbar`);
assert.doesNotMatch(localSetup,/Unity-Minispiele|Parcours-Probelevel/);
assert.doesNotMatch(localSetup,/Das Reihen Spiel/,"Das Reihen Spiel für ein Handy liegt in Rich’s Universe");
// Das Reihen Spiel online: Annas Sicht in jeder Phase, Bens Aufstellung bleibt verdeckt.
{
  assert.match(renderToString(<GameCardFace game={getGame("reihen-spiel")}/>).replaceAll("<!-- -->",""),/2 Spieler · Taktik/);
  assert.match(renderToString(<GameCardFace game={getGame("durak")}/>).replaceAll("<!-- -->",""),/2–6 Spieler · Karten/);
  const view=(game:ReihenGame)=>{const reihenRoom=structuredClone(room);reihenRoom.config={gameId:"reihen-spiel",playerCount:2,reihenLevel:game.level};reihenRoom.reihenGame=publicReihen(game,"a");
    return renderToString(<ReihenSpielGameScreen profile={profile} initialRoom={reihenRoom} onExit={exit} onLobby={exit}/>).replaceAll("<!-- -->","");};
  let game=createReihenGame(players,2);
  let html=view(game);
  assert.match(html,/Figuren verteilen/);assert.match(html,/Figuren für Durchgang 1/);assert.match(html,/Ben stellt gleichzeitig/);assert.match(html,/Aufstellung verdecken/);
  assert.match(html,/>Du</);assert.match(html,/Stellt auf/);assert.match(html,/Gewonnene Linien: du 0, Ben 0/);
  game=placeReihenLines(game,"b",[9,2,1]);
  assert.match(view(game),/Aufstellung verdeckt/,"Ben ist fertig");
  game=placeReihenLines(game,"a",[2,2,2]);
  html=view(game);assert.match(html,/Beide stehen bereit/);assert.match(html,/Linie 1 enthüllen/);assert.doesNotMatch(html,/Figuren von Ben/);
  game=revealReihenLine(game,"a",1,0);
  html=view(game);assert.match(html,/Deine Figuren: 2\. Figuren von Ben: 9\./);assert.match(html,/Ben gewinnt<\/strong> die Linie\. 7 Figuren bleiben übrig/);assert.match(html,/Linie 2 enthüllen/);
  game=revealReihenLine(revealReihenLine(game,"b",1,1),"b",1,2);
  html=view(game);assert.match(html,/Durchgang 2 vorbereiten/);assert.match(html,/deine übrigen 7 Figuren/);
  game=continueReihen(game,"a",1);
  html=view(game);assert.match(html,/Durchgang 2 von 2/);assert.match(html,/bleiben dir 7 Figuren/);assert.doesNotMatch(html,/Figuren für Durchgang 1/);
  let tie=createReihenGame(players,1);tie=placeReihenLines(placeReihenLines(tie,"a",[5,5,3]),"b",[5,5,3]);
  for(let line=0;line<3;line++)tie=revealReihenLine(tie,"a",1,line);
  tie=continueReihen(tie,"a",1);
  html=view(tie);assert.match(html,/Schere, Stein, Papier/);assert.match(html,/aria-label="Deine geheime Wahl"/);
  tie=chooseReihenRps(tie,"b","Stein");
  assert.match(view(tie),/Hat gewählt/);assert.doesNotMatch(view(tie),/Ben.{0,40}Stein/);
  tie=chooseReihenRps(tie,"a","Papier");
  html=view(tie);assert.match(html,/Du gewinnst!/);assert.match(html,/Stichentscheid hast du Papier gewählt, Ben Stein/);assert.match(html,/Zurück zur Lobby/);
}
// Online-Rennen: Warten, Zwischenstand und Pokal. Ohne WebGL nennt die Tafel den Grund und zeigt die Wertung trotzdem.
assert.doesNotMatch(localSetup,/Alle starten gleichzeitig/,"Rennen gegeneinander brauchen getrennte Handys");
{
  assert.match(renderToString(<GameCardFace game={getGame("kart")}/>).replaceAll("<!-- -->",""),/2–6 Spieler · Rennen/);
  assert.match(renderToString(<GameCardFace game={getGame("tricky-tracks")}/>),/game-art--trickytracks/);
  const settings=renderToString(<RaceSettings kind="tricky" value={{...RACE_DEFAULTS,races:3,pool:"fest",size:"lang"}} disabled={false} onChange={()=>undefined}/>).replaceAll("<!-- -->","");
  assert.match(settings,/Grand Prix · 3 Rennen/);assert.match(settings,/nur eine feste Strecke/);assert.doesNotMatch(settings,/Bots/);
  const all=new Set(players.slice(0,2).map(player=>player.id)),at=100_000;
  const view=(game:RaceGame,id="a",now=at)=>{const raceRoom=structuredClone(room);raceRoom.hostId="a";raceRoom.config={gameId:"kart",playerCount:2};raceRoom.raceGame=publicRace(game,now);
    return renderToString(<RaceGameScreen profile={{...profile,id}} initialRoom={raceRoom} onExit={exit} onLobby={exit}/>).replaceAll("<!-- -->","");};
  let game=createRaceGame(players.slice(0,2),"kart",{...RACE_DEFAULTS,races:3,pool:"fest"},()=>.4,0);
  let html=view(game);
  assert.match(html,/Rennen 1 von 3/);assert.match(html,/Rennen beenden/);assert.match(html,/3D-Ansicht nicht zeigen/);assert.doesNotMatch(view(game,"b"),/Rennen beenden/);
  game=tickRace(readyRace(readyRace(game,"a",0),"b",0),all,0);
  game=goalRace(goalRace(game,"a",0,0,80,at),"b",0,1,81.5,at);game=tickRace(game,all,at);game=tickRace(game,all,game.endsAt);
  html=view(game);
  assert.match(html,/Nächstes Rennen/);assert.match(html,/Als Nächstes: /);assert.match(html,/1:20,00/);assert.match(html,/10<em>\+10/);assert.match(html,/nicht im Ziel/);assert.doesNotMatch(view(game,"b"),/Nächstes Rennen|Grand Prix beenden/);
  game=endRace(nextRace(game,0,at),at);
  assert.match(view(game),/Der Pokal gehört dir!/);assert.match(view(game,"b"),/Anna[^<]* gewinnt!/);assert.match(view(game,"b"),/Zurück zur Lobby/);
}
// Bluffbande: Vor der Abstimmung sieht Anna nur ihren Text, bis zur Auflösung nur ihren Tipp.
{
  assert.doesNotMatch(localSetup, /Bluffbande/);
  const pack: QuizQuestion[] = [1, 2, 3].map(i => ({ id: `tt-${i}`, kind: "choice", category: "Geografie", source: "trivia-api",
    text: `Testfrage ${i}?`, answers: ["Echt", "A", "B", "C"], url: "https://example.org" }));
  const view = (game: BluffGame, id = "a") => renderToString(<BluffGameScreen profile={{ ...profile, id }}
    initialRoom={{ ...room, config: { gameId: "bluff", playerCount: 2 }, bluffGame: publicBluff(game, id) }}
    onLobby={exit} onExit={exit}/>).replaceAll("<!-- -->", "");
  let game = createBluffGame(players, 3, pack);
  assert.match(view(game), /Bluff abgeben/);
  game = writeBluff(game, "b", 0, "Verdeckt");
  assert.doesNotMatch(view(game), /Verdeckt|Echt|example.org/);
  game = writeBluff(game, "a", 0, "Eigener Bluff");
  assert.match(view(game), /Eigener Bluff<small>Deine Antwort · gesperrt/);
  assert.match(view(game), /Tipp abgeben/);
  game = voteBluff(game, "b", 0, game.choices.indexOf("Eigener Bluff"));
  assert.doesNotMatch(view(game), /Dein Tipp|Getippt von|Richtige Antwort|example.org/);
  game = voteBluff(game, "a", 0, game.choices.indexOf("Echt"));
  assert.match(view(game), /Richtig getippt!.*\+3 Punkte/);
  assert.match(view(game), /Bluff von Anna.*Getippt von Ben/);
  assert.match(view(game), /Nächste Runde/);
  assert.doesNotMatch(view(game, "b"), /Nächste Runde/);
  for (let i = 1; i < 3; i++) {
    game = nextBluff(game, "a", i - 1);
    for (const id of game.order) game = writeBluff(game, id, i, "Echt");
  }
  game = nextBluff(game, "a", 2);
  assert.match(view(game), /Du gewinnst!.*Zurück zur Lobby/);
  assert.match(view(game, "b"), /Anna gewinnt!/);
}
// Goldwissen: Annas Handy zeigt vor der Auflösung nur die Frage, danach Lösung, Quelle und Punkte. Eigene Testfragen, keine aus dem Paket.
assert.doesNotMatch(localSetup,/Goldwissen/,"Goldwissen braucht getrennte Handys");
{
  assert.match(renderToString(<GameCardFace game={getGame("quiz")}/>).replaceAll("<!-- -->",""),/2–6 Spieler · Quiz/);
  const pack:QuizQuestion[]=Array.from({length:24},(_,i)=>{const base={id:`wd-test-${i}`,category:QUIZ_CATEGORIES[i%4],source:"wikidata" as const,url:`https://www.wikidata.org/wiki/Q${i+1}`};
    return i%2?{...base,kind:"estimate",text:`Testschätzung ${i}?`,solution:1200,unit:i%4===1?"Meter":""}:{...base,kind:"choice",text:`Testfrage ${i}?`,answers:["Richtig","Falsch eins","Falsch zwei","Falsch drei"]};});
  const view=(game:QuizGame,id="a",hostId="a")=>{const quizRoom=structuredClone(room);quizRoom.hostId=hostId;quizRoom.config={gameId:"quiz",playerCount:2,quizLength:8};quizRoom.quizGame=publicQuiz(game,id);
    return renderToString(<QuizGameScreen profile={{...profile,id}} initialRoom={quizRoom} onExit={exit} onLobby={exit}/>).replaceAll("<!-- -->","");};
  let game=createQuizGame(players,8,pack);
  const right=game.rounds[0].solution!;
  let html=view(game);
  assert.match(html,/Frage 1 von 8/);assert.match(html,/Testfrage \d+\?/);assert.match(html,/Antwort festlegen/);assert.doesNotMatch(html,/Richtige Antwort|Quelle ansehen|wikidata\.org|auflösen/);
  game=answerQuiz(game,"a",0,right);
  html=view(game);assert.match(html,/Festgelegt\. Es fehlt noch Ben\./);assert.match(html,/Deine Antwort/);assert.match(html,/Ohne Ben auflösen/);assert.doesNotMatch(html,/Antwort festlegen|Richtige Antwort/);
  html=view(game,"b");assert.match(html,/Antwort festlegen/);assert.doesNotMatch(html,/Deine Antwort|auflösen/,"Ben sieht Annas Wahl nicht");
  game=answerQuiz(game,"b",0,(right+1)%4);
  html=view(game);assert.match(html,/Richtig!<b> \+2 Punkte/);assert.match(html,/Richtige Antwort/);assert.match(html,/Gewählt von Ben/);assert.match(html,/Nächste Frage/);assert.match(html,/Quelle ansehen/);assert.match(html,/Frage melden/);
  html=view(game,"b");assert.match(html,/Leider falsch\./);assert.match(html,/Anna startet die nächste Frage\./);assert.doesNotMatch(html,/>Nächste Frage</);
  assert.match(view(reportQuiz(game,"b",0)),/Frage gemeldet/);
  game=reportQuiz(game,"b",0);
  while(game.index<2){if(game.phase==="reveal")game=nextQuiz(game,"a",game.index);else for(const {id} of players)game=answerQuiz(game,id,game.index,game.rounds[game.index].solution);}
  assert.equal(game.rounds[2].kind,"estimate");
  const unit=game.rounds[2].unit;
  html=view(game);assert.match(html,/Schätzfrage/);assert.match(html,/inputMode="numeric"/i);assert.match(html,/Schätzung festlegen/);
  game=answerQuiz(answerQuiz(game,"a",2,1200),"b",2,4000);
  html=view(game);assert.match(html,/Volltreffer!<b> \+3 Punkte/);assert.ok(html.includes(`Gesucht: ${quizNumber(1200,unit)}. Anna: ${quizNumber(1200,unit)}, Ben: ${quizNumber(4000,unit)}`));
  assert.match(view(game,"b"),/Andere lagen näher dran\./);
  const riddle=pack.slice(0,8).map((q,i):QuizQuestion=>({...q,id:`lg-test-${i}`,kind:"choice",category:"Logik",source:"udgam",text:"Testrätsel?",clues:["Testangabe eins.","Testangabe zwei."],answers:["Richtig","Falsch eins","Falsch zwei","Falsch drei"]}));
  html=view(createQuizGame(players,8,riddle,[],Math.random,"logik"));assert.match(html,/aria-label="Angaben"><li>Testangabe eins\.<\/li><li>Testangabe zwei\.<\/li>/);assert.match(html,/Logik/);
  while(game.phase!=="finished"){if(game.phase==="question")for(const {id} of players)game=answerQuiz(game,id,game.index,game.rounds[game.index].solution);game=nextQuiz(game,"a",game.index);}
  html=view(game);assert.match(html,/Du gewinnst!/);assert.match(html,/Siegerpodest/);assert.match(html,/Gemeldete Fragen/);assert.match(html,/wd-test-\d+/);assert.match(html,/CC BY-NC 4\.0/);assert.match(html,/Zurück zur Lobby/);
  assert.match(view(game,"b"),/Anna gewinnt!/);
  assert.equal(quizNumber(1989,""),"1989","Jahreszahlen ohne Tausenderpunkt");assert.equal(quizNumber(1234567,"Meter"),"1.234.567 Meter");
}
assert.doesNotMatch(localSetup,/Die Fünf Wege/,"Die Fünf Wege für ein Handy liegt in Rich’s Universe");
// Die Fünf Wege online: Annas Sicht in jeder Phase, Bens Armee bleibt bis zum Aufdecken verdeckt.
{
  assert.match(renderToString(<GameCardFace game={getGame("fuenf-wege")}/>).replaceAll("<!-- -->",""),/2 Spieler · Taktik/);
  const view=(game:WegeGame,id="a")=>{const wegeRoom=structuredClone(room);wegeRoom.config={gameId:"fuenf-wege",playerCount:2,wegeFormat:game.format};wegeRoom.wegeGame=publicWege(game,id);
    return renderToString(<FuenfWegeGameScreen profile={{id,username:id==="a"?"Anna":"Ben"}} initialRoom={wegeRoom} onExit={exit} onLobby={exit}/>).replaceAll("<!-- -->","");};
  const army=(placed:Record<number,Piece>)=>Array.from({length:25},(_,i)=>placed[i]??null);
  const anna=army({0: "N", 1: "N", 2: "N", 3: "B", 4: "guard", 5: "dummyN", 6: "S", 7: "S", 10: "S", 11: "S", 12: "S", 15: "S", 16: "dummyS", 18: "I", 20: "A", 23: "flag", 24: "captain"});
  const ben=army({0: "S", 1: "S", 2: "S", 5: "S", 6: "S", 10: "S", 11: "B", 14: "flag", 15: "dummyS", 16: "A", 17: "captain", 18: "I", 20: "N", 21: "N", 22: "N", 23: "dummyN", 24: "guard"});
  let game=createWegeGame(players,3);
  let html=view(game);
  assert.match(html,/class="ru-feldkarte wege-online"/,"Gestaltung aus Richs Feldkarte");
  assert.match(html,/Armee aufstellen/);assert.match(html,/0 \/ 17 Figuren/);assert.match(html,/Ben stellt gleichzeitig auf/);
  assert.match(html,/disabled="">Aufstellung bestätigen/);assert.match(html,/Bronze<small>Du<\/small>/);assert.match(html,/Schiefer<small>Ben<\/small>/);
  assert.match(html,/Best of 3 · Partie 1 · Seriensiege 0 : 0/);assert.match(html,/Planungsphase/);assert.match(html,/links einsetzen/);
  assert.match(html,/Adliger Ritter, 3 verfügbar/);
  assert.equal((html.match(/<select aria-label="Bronze, Priorität für Weg [IV]+"/g)??[]).length,5,"Prioritäten an jedem Weg");
  assert.match(html,/data-detail="0"/,"Auf schmalen Handys zuerst die eigene Seite");
  assert.match(view(game,"b"),/rechts einsetzen/);
  game=placeWege(game,"b",1,ben,[5,4,3,2,1]);
  html=view(game);assert.match(html,/Ben hat die Aufstellung verdeckt/);
  assert.equal((html.match(/Schiefer, Weg \d, Feld \d, verdeckt/g)??[]).length,25,"Bens Armee bleibt verdeckt");
  assert.match(html,/Schiefer, Priorität für Weg I verdeckt/);
  game=placeWege(game,"a",1,anna,[2,3,1,5,4]);
  html=view(game);
  assert.match(html,/Taktikpause/);assert.match(html,/Taktikzug abschließen/);assert.match(html,/Figur bewegen \(2\)/);assert.match(html,/Prioritäten tauschen \(1\)/);
  assert.match(html,/Schiefer, Weg 1, Feld 1, Ritter, aufgedeckt/);assert.match(html,/Schiefer, Weg 1, Feld 4, verdeckt/);
  assert.match(html,/Schiefer, Priorität für Weg I 5/,"Bens Prioritäten sind in der Taktikpause sichtbar");
  assert.doesNotMatch(html,/Armee aufstellen/);
  game=moveWegeFigure(game,"a",1,3,8);
  html=view(game);assert.match(html,/Figur bewegen \(1\)/);assert.match(html,/Bronze, Weg 2, Feld 4, Bannerträger/);
  assert.match(view(game,"b"),/Bronze, Weg 2, Feld 4, verdeckt/,"Ben sieht die Bewegung nicht");
  game=finishWegeTactic(game,"a",1);
  assert.match(view(game),/Taktikzug abgeschlossen\.<\/strong> Warte auf Ben/);
  assert.match(view(game,"b"),/Anna hat den Taktikzug abgeschlossen/);
  game=finishWegeTactic(game,"b",1);
  html=view(game);
  assert.match(html,/Ben gewinnt die Partie/);assert.match(html,/Bereit für Partie 2/);assert.match(html,/<b>5<\/b>Bronze/);assert.match(html,/<b>6<\/b>Schiefer/);
  assert.match(html,/Auswertung/);assert.match(html,/Seriensiege 0 : 1/);assert.match(html,/Feldkarte ansehen/);
  assert.match(view(game,"b"),/Du gewinnst die Partie/);
  game=nextWegeGame(game,"a",1);
  assert.match(view(game),/Warte auf Ben\. Partie 2 beginnt/);
  assert.match(view(game,"b"),/Anna ist bereit für Partie 2/);
  let single=createWegeGame(players,1);
  single=placeWege(placeWege(single,"a",1,ben,[1,2,3,4,5]),"b",1,anna,[1,2,3,4,5]);
  single=finishWegeTactic(finishWegeTactic(single,"a",1),"b",1);
  html=view(single);assert.match(html,/Du gewinnst die Serie/);assert.match(html,/Zurück zur Lobby/);assert.doesNotMatch(html,/Bereit für Partie/);
}
for(const mode of ["free-minigame","goldenschmidt"] as const) {
  room.config.gameId=mode;room.partyGame=createPartyGame(players,undefined,true,123,100000,mode,{rounds:1,miniId:"dash"});
  const start=renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>);
  assert.match(start,mode==="goldenschmidt"?/Was setzt du auf deinen Sieg/:/Schatzsprint/);
  assert.doesNotMatch(start,/Trophäen|Münzen aus dem Minispiel|10 · Platz/);
  if(mode==="free-minigame"){
    // Only the host starts the practice round for everyone; the others see that the host does.
    assert.match(start,/>Übungsrunde für alle starten</);assert.doesNotMatch(start,/Erst kurz üben/);
    const guest=renderToString(<PartyGameScreen profile={{id:"b",username:"Ben"}} initialRoom={room} onExit={exit}/>);
    assert.match(guest,/Der Host kann vorher eine Übungsrunde für alle starten/);assert.doesNotMatch(guest,/>Übungsrunde für alle starten</);
    room.partyGame=applyPartyAction(room.partyGame,"a",{type:"practice"},100000);
    assert.match(renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>).replaceAll("<!-- -->",""),/Übung · zählt nicht/);
    room.partyGame=applyPartyAction(room.partyGame,"a",{type:"practice",stop:true},100500);
    const again=renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>).replaceAll("<!-- -->","");
    assert.match(again,/Übungsrunde vorbei/);assert.match(again,/>Noch eine Übungsrunde starten</);
  }
  if(mode==="goldenschmidt") for(const p of players)room.partyGame=applyPartyAction(room.partyGame,p.id,{type:"bet",value:1},100000);
  for(const p of players)room.partyGame=applyPartyAction(room.partyGame,p.id,{type:"ready"},100000);
  for(const p of players)if(room.partyGame.phase==="mini-play")room.partyGame=applyPartyAction(room.partyGame,p.id,{type:"finish"},104000); // Match-Spiele enden, sobald nur eine Person übrig ist
  const result=renderToString(<PartyGameScreen profile={profile} initialRoom={room} onExit={exit}/>);
  assert.match(result,/Zurück zu GSG/);assert.doesNotMatch(result,/Die Insel feiert|Trophäen/);
  assert.match(renderToString(<MinigameSettings mode={mode} players={2} disabled={false} onChange={exit}/>),mode==="goldenschmidt"?/Anzahl Minispiele/:/<span>Minispiel<\/span><select>/);
}
{
  // Unity-Darstellung: Die Intro nennt, bei wem das Spiel noch lädt; so lange startet auch keine Übungsrunde.
  const loadingRoom:RoomState={...room,config:{...room.config,gameId:"free-minigame"}};
  loadingRoom.partyGame=applyPartyAction(createPartyGame(players,undefined,true,7,100000,"free-minigame",{miniId:"sumo"}),"b",{type:"loading",loading:true},100000);
  const html=renderToString(<PartyGameScreen profile={profile} initialRoom={loadingRoom} onExit={exit}/>).replaceAll("<!-- -->","");
  assert.match(html,/Das Spiel lädt noch bei: Ben/);
  // Someone stopped playing: the intro says why another minigame was drawn.
  const replaced:RoomState={...loadingRoom,partyGame:structuredClone(loadingRoom.partyGame)};
  replaced.partyGame!.players[1].passive=true;replaced.partyGame=tickParty(replaced.partyGame!,replaced.partyGame!.deadline);
  assert.match(renderToString(<PartyGameScreen profile={profile} initialRoom={replaced} onExit={exit}/>).replaceAll("<!-- -->",""),/Neu gezogen: .*Sumo Smash passt nicht mehr zur Zahl der Mitspielenden/);assert.match(html,/Ben<small> · lädt<\/small>/);assert.match(html,/disabled="">Übungsrunde für alle starten</);
}
// Ohne beforeinstallprompt muss die Installationshilfe trotzdem erreichbar bleiben.
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
try {
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent: "Android Chrome", platform: "Linux", maxTouchPoints: 1 } });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { matchMedia: () => ({ matches: false }) } });
  assert.match(renderToString(<InstallPrompt />), /App installieren/);
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent: "iPhone Safari", platform: "iPhone", maxTouchPoints: 1 } });
  assert.match(renderToString(<InstallPrompt />), /App installieren/);
  Object.defineProperty(globalThis, "window", { configurable: true, value: { matchMedia: () => ({ matches: true }) } });
  assert.equal(renderToString(<InstallPrompt />), "", "In der App-Ansicht keine erneute Installation anbieten");
} finally {
  if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator); else Reflect.deleteProperty(globalThis, "navigator");
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow); else Reflect.deleteProperty(globalThis, "window");
}
console.log("Spieloberflächen erfolgreich: Start und Endansichten ohne Renderfehler");

// Segment arrival and delayed follow-up packets must not interrupt the gait.
const segment={departAt:1000,arriveAt:1420};
assert.equal(boardWalking(segment,999,false,false),false);
for(const now of [1000,1200,1420,1500])assert.equal(boardWalking(segment,now,false,false),true);
assert.equal(boardWalking({departAt:1420},1420,false,false),true);
assert.equal(boardWalking(undefined,1500,false,false),false);
assert.equal(boardWalking(segment,1200,true,false),false);
assert.equal(boardWalking(segment,1200,false,true),false);

// Fight controls (Super Schulterkampf, Golden Kombat): direction keys in eight sectors with a neutral centre,
// the joystick's dead zone without rescaling, the stored choice and the two settings rows.
{
  const { dpadVector, stickVector, loadFightControls, DEFAULT_FIGHT_CONTROLS, FIGHT_LAYOUT } = await import("../src/matches/fightControls");
  const { FightControlSettings } = await import("../src/matches/fightPad");
  assert.deepEqual(dpadVector(2, 3, 66), { x: 0, y: 0 }, "Mitte der Richtungstasten ist neutral");
  assert.deepEqual(dpadVector(0, -40, 66), { x: 0, y: -1 });
  assert.deepEqual(dpadVector(40, 0, 66), { x: 1, y: 0 });
  assert.deepEqual(dpadVector(30, 30, 66), { x: .707, y: .707 }, "Diagonale zwischen zwei Armen");
  assert.deepEqual(dpadVector(-40, 4, 66), { x: -1, y: 0 }, "kleine Abweichung bleibt beim Arm");
  assert.deepEqual(stickVector(6, 0, 44), { x: 0, y: 0 }, "Totzone des Joysticks");
  assert.deepEqual(stickVector(22, 0, 44), { x: .5, y: 0 }, "jenseits der Totzone unverändert");
  assert.deepEqual(stickVector(0, 88, 44), { x: 0, y: 1 }, "begrenzt auf 1");
  assert.deepEqual(loadFightControls(), DEFAULT_FIGHT_CONTROLS, "ohne Speicher: Joystick, mittlere Tasten");
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    let saved = JSON.stringify({ pad: "dpad", size: "l" });
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => saved } });
    assert.deepEqual(loadFightControls(), { pad: "dpad", size: "l", moveSide: "left", opacity: 100 }, "K05 bleibt erhalten");
    saved = JSON.stringify({ pad: "stick", size: "x", moveSide: "right", opacity: 5 });
    assert.deepEqual(loadFightControls(), { pad: "stick", size: "m", moveSide: "right", opacity: 100 }, "keine unsichtbaren Tasten");
    saved = JSON.stringify({ pad: "dpad", size: "s", moveSide: "right", opacity: 90 });
    const { unityGameUrl } = await import("../src/unityGames");
    for (const id of ["schulterkampf", "goldenkombat"]) {
      const params = new URL(unityGameUrl(id, undefined, true), "https://example.org").searchParams;
      assert.deepEqual(["steuerung", "tasten", "bewegung", "deckkraft"].map(k => params.get(k)), ["dpad", "s", "right", "90"]);
    }
    assert.ok(!unityGameUrl("sumo", undefined, true).includes("bewegung="));
    // The small driver for heat comparisons is offered to developers in the racing games only.
    const driver = (id: string, developer?: boolean) => new URL(unityGameUrl(id, undefined, false, developer), "https://example.org").searchParams.get("fahrer");
    assert.deepEqual([driver("kart", true), driver("trickytracks", true), driver("kart"), driver("sumo", true)], ["wahl", "wahl", null, null]);
    // The countdown names the buttons of the layout this phone actually shows.
    const { goldenKombatClient } = await import("../src/matches/games/goldenKombat");
    const duel = { id: "goldenkombat", game: { controlsVersion: 2 } } as Parameters<NonNullable<typeof goldenKombatClient.controls>>[0];
    assert.doesNotMatch(MATCH_MODULES.goldenkombat.meta.controls, /Tritt/, "einheitliche Belegung ohne Tritttaste");
    saved = "0";
    assert.equal(goldenKombatClient.controls!(duel), undefined, "einheitliche Belegung nutzt den Text des Moduls");
    saved = "1";
    assert.match(goldenKombatClient.controls!(duel)!, /Schlag · Tritt/, "klassisches Profil behält seine Tasten");
  } finally {
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
  const ring = Math.max(44, FIGHT_LAYOUT.ring * FIGHT_LAYOUT.scale.s);
  assert.ok(FIGHT_LAYOUT.extra >= 44 && ring >= 44 && FIGHT_LAYOUT.main * FIGHT_LAYOUT.scale.s >= 44, "alle Kampftasten ≥ 44 px");
  const settings = renderToString(<FightControlSettings />);
  for (const label of ["Joystick", "Richtungstasten", "Links", "Rechts", "Klein", "Mittel", "Groß", "80 %", "90 %", "100 %"]) assert.match(settings, new RegExp(`>${label}<`));
  for (const label of ["Joystick", "Links", "Mittel", "100 %"]) assert.match(settings, new RegExp(`aria-pressed="true"[^>]*>${label}<`));
}

// Hit feedback of the web view (K06): pose stop on the simulation clock, sounds per class, sparks drawn.
{
  const { poseStop, hitSound, drawHitSparks, SPARK_MS } = await import("../src/matches/games/hitFeedback");
  const { HIT_FEEL } = await import("../shared/matches/combat/feedback");
  const ev = (seq: number, at: number, cls: string, target = "b", by = "a") => ({ seq, at, kind: cls === "block" || cls === "parry" ? "block" : "hit", text: "", ids: [target], hit: { by, move: "jab1", x: 1, y: 1.2, cls } });
  const events = [ev(1, 1000, "light"), ev(2, 1020, "heavy", "c", "a")];
  assert.equal(poseStop(events, "b", 1010)?.cls, "light", "Ziel hält");
  assert.equal(poseStop(events, "a", 1030)?.until, 1020 + HIT_FEEL.heavy.stop, "Angreifer hält bis zum Ende des längsten Stopps");
  assert.equal(poseStop(events, "x", 1010), undefined, "Unbeteiligte halten nicht");
  assert.ok(poseStop(events, "b", 1000 + HIT_FEEL.light.stop)!.until <= 1000 + HIT_FEEL.light.stop, "Stopp endet nach der Klassendauer");
  const shot = ev(4, 1000, "medium");
  shot.hit.move = "taler";
  assert.equal(poseStop([shot], "a", 1010, true), undefined, "Geschoss unterbricht die Folgeaktion des Schützen nicht");
  assert.equal(poseStop([shot], "b", 1010, true)?.cls, "medium");
  const breaker = { ...ev(5, 1000, "break", "a"), kind: "breaker" };
  assert.equal(poseStop([breaker], "b", 1010, true)?.cls, "break", "Befreiung hält beide Duellanten");
  assert.equal(poseStop([breaker], "b", 1010), undefined);
  assert.equal(hitSound(ev(3, 0, "light"), "b"), "slap", "auch Getroffene hören den Schlag");
  assert.equal(hitSound(ev(3, 0, "medium"), "a"), "punch");
  assert.equal(hitSound(ev(3, 0, "heavy"), "z"), "smash");
  assert.equal(hitSound(ev(3, 0, "block"), "a"), "guard");
  assert.equal(hitSound(ev(3, 0, "parry"), "b"), "parry");
  assert.equal(hitSound(ev(3, 0, "block"), "z"), undefined, "fremder Block bleibt leise");
  assert.equal(hitSound({ seq: 4, at: 0, kind: "hit", text: "", ids: ["b"] }, "b"), undefined, "ohne Trefferdetails: Ton wie bisher");
  let strokes = 0;
  const ctx = new Proxy({}, { get: (_t, k) => k === "stroke" ? () => { strokes++; } : () => undefined, set: () => true }) as unknown as CanvasRenderingContext2D;
  drawHitSparks(ctx, events, 1030, x => x, y => y, 30, false);
  assert.equal(strokes, 2, "Funken für beide frischen Kontakte");
  strokes = 0; drawHitSparks(ctx, events, 1000 + SPARK_MS + 50, x => x, y => y, 30, true);
  assert.equal(strokes, 0, "alte Kontakte ohne Funken");
}
