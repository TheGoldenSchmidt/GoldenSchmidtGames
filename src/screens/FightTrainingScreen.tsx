import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_CHARACTERS, RIGGED_CHARACTERS, type CharacterId } from "../../shared/characters";
import { lookChoices, type MiniRenderer } from "../../shared/minigameLooks";
import type { PartyGame } from "../../shared/party";
import { MATCH_STEP } from "../../shared/matches/framework";
import type { MatchInput, MatchState } from "../../shared/matches/types";
import { TRAINING_MODES, TRAINING_NAMES, type TrainingMode } from "../../shared/matches/combat/training";
import { FACTION_INFO, figureFaction, FREE_FACTIONS, type Faction } from "../../shared/matches/goldenKombat";
import { MatchStage } from "../matches/MatchStage";
import { createTraining, fillMeter, PARTNER, setTrainingMode, setTrainingValue, TRAINING_GAMES, trainingControl, trainingDebug, trainingDirName, trainingFactions, trainingStep, trainingValue, trainingView, VALUE_PRESETS, type TrainingGame } from "../matches/fightTraining";
import { combatDebugLines, unityHitView } from "../matches/games/combatDebug";
import { liveArrow, newInputTape, readInputs } from "../matches/inputTape";
import { InputTapeView } from "../matches/InputTapeView";
import { UnityMatchHost } from "../components/UnityMatchHost";
import { unityStage } from "../unityMatch";
import { webglAvailable } from "../lib/webgl";
import { AdminFigures } from "../components/RoomGalleries";
import { ScreenHeader } from "../components/ScreenHeader";
import { IslandWorld } from "../components/IslandWorld";
import { useBackStep } from "../lib/backNavigation";

/**
 * Fight training for developers and admins: the real rules on this device only, against a training
 * partner, with value tools, pause, single steps and a strip with the last own inputs and the moves
 * they became. Never a room, never scored. Unity draws the fight
 * with its figures and animations (like a room's Unity rendering, the rules stay in TypeScript) and a
 * data panel above it and the hit view (bodies, hit circles, last contact) from the same rule data as
 * the web overlay.
 */
type Renderer = Extract<MiniRenderer, "unity" | "web">;
/** Games without a Unity view (Golden Kombat, see MINI_LOOKS) always show the web view. */
const hasUnity = (game: TrainingGame) => Boolean(lookChoices(game)?.unity) && webglAvailable();
export function FightTrainingScreen({ playerId, name, characterId, onExit }: { playerId: string; name: string; characterId?: CharacterId; onExit: () => void }) {
  /** Rigged figures have the fight animations, admins also try their drafts; the partner defaults to another one than the developer's. */
  const admin = useContext(AdminFigures), choices: readonly { id: CharacterId; name: string }[] = admin ? [...RIGGED_CHARACTERS, ...ADMIN_CHARACTERS] : RIGGED_CHARACTERS;
  const [game, setGame] = useState<TrainingGame>("schulterkampfvoll");
  const [mode, setMode] = useState<TrainingMode>("stehen");
  const [factions, setFactions] = useState<[Faction, Faction]>(["garde", "schatten"]);
  const [renderer, setRenderer] = useState<Renderer>(() => webglAvailable() ? "unity" : "web");
  const [figures, setFigures] = useState<[CharacterId, CharacterId]>(() => {
    const mine = choices.find(f => f.id === characterId)?.id ?? choices[0].id;
    return [mine, choices.find(f => f.id !== mine && f.id !== "rig_sonnenschmied")?.id ?? choices[1].id];
  });
  const [running, setRunning] = useState(false);
  // Back gesture: from the fight to the set-up, from there out.
  useBackStep(() => setRunning(false), running);
  const unity = hasUnity(game), shown: Renderer = unity ? renderer : "web";
  if (running) return <TrainingFight setup={{ game, mode, me: playerId, characters: figures, factions }} name={name} renderer={shown} onRenderer={setRenderer} onMode={setMode} onEnd={() => setRunning(false)} />;
  return <main className="page iw-menu screen-enter fight-training">
    <IslandWorld />
    <ScreenHeader title="Kampftraining" onBack={onExit} />
    <div className="page__content entry-frame"><form className="iw-card room-entry" onSubmit={event => { event.preventDefault(); setRunning(true); }}>
      <p>Du gegen einen Trainingspartner nach den echten Regeln, nur auf diesem Handy. Unity zeigt Figuren und Animationen wie im Spiel, beide Darstellungen das Trefferbild mit Körpern, Trefferkreisen und letztem Kontakt. Unten stehen deine letzten Eingaben und der Angriff, der daraus wurde.</p>
      <fieldset className="hosting-choice">
        <legend>Spiel</legend>
        {TRAINING_GAMES.map(entry => <label key={entry.id}><input type="radio" name="training-game" checked={game === entry.id} onChange={() => setGame(entry.id)} /><span><strong>{entry.name}</strong></span></label>)}
      </fieldset>
      <fieldset className="hosting-choice">
        <legend>Darstellung</legend>
        <label><input type="radio" name="training-renderer" checked={shown === "unity"} disabled={!unity} onChange={() => setRenderer("unity")} /><span><strong>Unity</strong><small>Figuren und Animationen wie im Spiel, mit Trefferbild</small></span></label>
        <label><input type="radio" name="training-renderer" checked={shown === "web"} onChange={() => setRenderer("web")} /><span><strong>Web</strong><small>mit Trefferbild</small></span></label>
      </fieldset>
      {([0, 1] as const).map(i => <label className="field" key={`figure-${i}`}><span>{i === 0 ? "Deine Figur" : "Figur des Partners"}</span>
        <select value={figures[i]} onChange={event => { const next = [...figures] as [CharacterId, CharacterId]; next[i] = event.target.value as CharacterId; setFigures(next); }}>
          {choices.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select></label>)}
      <fieldset className="hosting-choice fight-training__modes">
        <legend>Trainingspartner</legend>
        {TRAINING_MODES.map(entry => <label key={entry}><input type="radio" name="training-mode" checked={mode === entry} onChange={() => setMode(entry)} /><span><strong>{TRAINING_NAMES[entry]}</strong></span></label>)}
      </fieldset>
      {game === "goldenkombat" && ([0, 1] as const).map(i => { const own = figureFaction(figures[i]); return <label className="field" key={i}><span>{i === 0 ? "Deine Fraktion" : "Fraktion des Partners"}</span>
        <select value={own ?? factions[i]} disabled={Boolean(own)} onChange={event => { const next = [...factions] as [Faction, Faction]; next[i] = event.target.value as Faction; setFactions(next); }}>
          {(own ? [own] : FREE_FACTIONS).map(f => <option key={f} value={f}>{FACTION_INFO[f].name}</option>)}
        </select></label>; })}
      <button className="button button--primary button--wide">Training starten</button>
    </form></div>
  </main>;
}

function TrainingFight({ setup, name, renderer, onRenderer, onMode, onEnd }: { setup: Parameters<typeof createTraining>[0]; name: string; renderer: Renderer; onRenderer: (renderer: Renderer) => void; onMode: (mode: TrainingMode) => void; onEnd: () => void }) {
  const me = setup.me;
  // A new match on every reset, shown at once; `epoch` remounts the stage so its tap counters start at zero again.
  const [sim, setSim] = useState(() => createTraining(setup)), [epoch, setEpoch] = useState(0);
  const [view, setView] = useState<MatchState>(() => trainingView(sim, me));
  const [paused, setPaused] = useState(false), [debug, setDebug] = useState(true), [mode, setModeState] = useState(setup.mode);
  const tape = useMemo(newInputTape, [sim]), [showInputs, setShowInputs] = useState(true);
  // Unity's combo list fills the screen: the app's overlays leave while it is open.
  const [listOpen, setListOpen] = useState(false);
  useEffect(() => unityStage.listen(message => { if (message.type === "panel") setListOpen(!!message.open); }), []);
  const seq = useRef(0);
  // The Unity frame stays loaded once used, so switching back and resets need no new start.
  const [unityLoaded, setUnityLoaded] = useState(renderer === "unity");
  useEffect(() => { if (renderer === "unity") setUnityLoaded(true); }, [renderer]);
  const publish = () => setView(trainingView(sim, me));
  const reset = () => {
    const next = createTraining({ ...setup, mode });
    seq.current = 0; setSim(next); setView(trainingView(next, me)); setEpoch(epoch + 1); setPaused(false); setListOpen(false);
  };
  const step = () => { trainingStep(sim); readInputs(tape, sim, me); publish(); };
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(step, MATCH_STEP);
    return () => window.clearInterval(timer);
  }, [sim, paused]);
  // Unity's hit view: the shapes of the current step, or none when switched off. A message before the scene is up is dropped; the next step repeats it.
  useEffect(() => {
    if (renderer !== "unity") return;
    const shapes = debug ? unityHitView(trainingDebug(sim, me)) : { type: "debug", boxes: [], circles: [] };
    unityStage.post({ ...shapes, paused });
  }, [view, debug, paused, renderer]);
  const control = (input: MatchInput) => { try { trainingControl(sim, me, input, ++seq.current); readInputs(tape, sim, me); } catch { /* an invalid packet is dropped like in a room */ } };
  const party = useMemo(() => ({
    phase: "mini-play",
    players: [{ id: me, name, characterId: setup.characters?.[0] }, { id: PARTNER, name: "Trainingspartner", characterId: setup.characters?.[1] }],
    mini: { id: setup.game, match: view, startAt: 0, look: { renderer, view: "side" } }
  }) as unknown as PartyGame, [view, renderer]);
  const info = TRAINING_GAMES.find(entry => entry.id === setup.game)!;
  const changeMode = (next: TrainingMode) => { setTrainingMode(sim, next, trainingFactions(setup)); setModeState(next); onMode(next); publish(); };
  const set = (id: string, value: number) => { setTrainingValue(sim, id, value); publish(); };
  const menu = <div className="fight-training-menu">
    <p>Partner: {TRAINING_NAMES[mode]}</p>
    <div className="fight-training-menu__grid">
      {TRAINING_MODES.map(entry => <button type="button" key={entry} className={entry === mode ? "" : "is-quiet"} aria-pressed={entry === mode} onClick={() => changeMode(entry)}>{TRAINING_NAMES[entry]}</button>)}
    </div>
    {([[me, "Du"], [PARTNER, "Partner"]] as const).map(([id, label]) => <div key={id}>
      <p>{label}: {info.value} {Math.round(trainingValue(sim, id))}</p>
      <div className="fight-training-menu__grid fight-training-menu__grid--four">
        {VALUE_PRESETS[setup.game].map(value => <button type="button" key={value} className="is-quiet" onClick={() => set(id, value)}>{value}</button>)}
      </div>
    </div>)}
    {setup.game === "goldenkombat" && <button type="button" className="is-quiet" onClick={() => { fillMeter(sim, me); publish(); }}>Eigene Leiste füllen</button>}
    {hasUnity(setup.game) && <div className="fight-training-menu__grid">
      {(["unity", "web"] as const).map(entry => <button type="button" key={entry} className={entry === renderer ? "" : "is-quiet"} aria-pressed={entry === renderer}
        onClick={() => onRenderer(entry)}>{entry === "unity" ? "Unity" : "Web"}</button>)}
    </div>}
    <div className="fight-training-menu__grid">
      <button type="button" className="is-quiet" aria-pressed={debug} onClick={() => setDebug(!debug)}>Trefferbild {debug ? "aus" : "an"}</button>
      <button type="button" className="is-quiet" aria-pressed={showInputs} onClick={() => setShowInputs(!showInputs)}>Eingaben {showInputs ? "aus" : "an"}</button>
      <button type="button" className="is-quiet" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Weiter" : "Pause"}</button>
      <button type="button" className="is-quiet" disabled={!paused} onClick={step}>Einzelschritt</button>
      <button type="button" className="is-quiet" onClick={reset}>Zurücksetzen</button>
    </div>
    <button type="button" onClick={onEnd}>Training beenden</button>
  </div>;
  const last = (view.game as { training?: { last?: { outcome: string; by: string } } }).training?.last;
  // Simulation state for tests and screenshots: time, partner mode, pause, the direction the rules read, the own move and the last judged contact.
  const names = { [me]: "Du", [PARTNER]: "Partner" };
  const covered = renderer === "unity" && listOpen;
  const panel = debug && renderer === "unity" && !covered ? <pre className="fight-training-data" aria-label="Trefferdaten">{combatDebugLines(trainingDebug(sim, me), names, trainingDirName(sim, me)).join("\n")}</pre> : undefined;
  const act = (sim.game as { players: Record<string, { act: string }> }).players[me].act;
  return <div className="fight-training-stage" data-act={act} data-time={view.time} data-mode={mode} data-paused={paused} data-renderer={renderer} data-dir={trainingDirName(sim, me)} data-last={last ? `${last.by === me ? "du" : "partner"}:${last.outcome}` : ""}>
    {unityLoaded && <UnityMatchHost />}
    <MatchStage key={`${epoch}-${renderer}`} game={party} id={me} now={1} control={control} debug={debug && renderer === "web"} unityOverlay={panel}
      strip={showInputs && !covered && <InputTapeView entries={tape.entries} live={liveArrow(sim, me)} />}
      note={paused ? "Training · Pause" : "Training"} menu={menu} doneActions={<button type="button" onClick={reset}>Neu starten</button>} />
  </div>;
}
