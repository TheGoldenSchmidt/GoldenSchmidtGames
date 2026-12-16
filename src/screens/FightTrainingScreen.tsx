import { useEffect, useMemo, useRef, useState } from "react";
import type { CharacterId } from "../../shared/characters";
import type { PartyGame } from "../../shared/party";
import { MATCH_STEP } from "../../shared/matches/framework";
import type { MatchInput, MatchState } from "../../shared/matches/types";
import { TRAINING_MODES, TRAINING_NAMES, type TrainingMode } from "../../shared/matches/combat/training";
import { FACTION_INFO, FACTIONS, type Faction } from "../../shared/matches/goldenKombat";
import { MatchStage } from "../matches/MatchStage";
import { createTraining, fillMeter, PARTNER, setTrainingMode, setTrainingValue, TRAINING_GAMES, trainingControl, trainingStep, trainingValue, trainingView, VALUE_PRESETS, type TrainingGame } from "../matches/fightTraining";
import { ScreenHeader } from "../components/ScreenHeader";
import { IslandWorld } from "../components/IslandWorld";
import { useBackStep } from "../lib/backNavigation";

/**
 * Fight training for developers and admins: the real rules on this device only, against a training
 * partner, with the hit overlay, value tools, pause and single steps. Never a room, never scored.
 */
export function FightTrainingScreen({ playerId, name, characterId, onExit }: { playerId: string; name: string; characterId?: CharacterId; onExit: () => void }) {
  const [game, setGame] = useState<TrainingGame>("schulterkampfvoll");
  const [mode, setMode] = useState<TrainingMode>("stehen");
  const [factions, setFactions] = useState<[Faction, Faction]>(["garde", "schatten"]);
  const [running, setRunning] = useState(false);
  // Back gesture: from the fight to the set-up, from there out.
  useBackStep(() => setRunning(false), running);
  if (running) return <TrainingFight setup={{ game, mode, me: playerId, characters: [characterId, undefined], factions }} name={name} onMode={setMode} onEnd={() => setRunning(false)} />;
  return <main className="page iw-menu screen-enter fight-training">
    <IslandWorld />
    <ScreenHeader title="Kampftraining" onBack={onExit} />
    <div className="page__content entry-frame"><form className="iw-card room-entry" onSubmit={event => { event.preventDefault(); setRunning(true); }}>
      <p>Du gegen einen Trainingspartner nach den echten Regeln, nur auf diesem Handy. Das Trefferbild zeigt Körper, aktive Trefferkreise und den letzten Kontakt.</p>
      <fieldset className="hosting-choice">
        <legend>Spiel</legend>
        {TRAINING_GAMES.map(entry => <label key={entry.id}><input type="radio" name="training-game" checked={game === entry.id} onChange={() => setGame(entry.id)} /><span><strong>{entry.name}</strong></span></label>)}
      </fieldset>
      <fieldset className="hosting-choice fight-training__modes">
        <legend>Trainingspartner</legend>
        {TRAINING_MODES.map(entry => <label key={entry}><input type="radio" name="training-mode" checked={mode === entry} onChange={() => setMode(entry)} /><span><strong>{TRAINING_NAMES[entry]}</strong></span></label>)}
      </fieldset>
      {game === "goldenkombat" && ([0, 1] as const).map(i => <label className="field" key={i}><span>{i === 0 ? "Deine Fraktion" : "Fraktion des Partners"}</span>
        <select value={factions[i]} onChange={event => { const next = [...factions] as [Faction, Faction]; next[i] = event.target.value as Faction; setFactions(next); }}>
          {FACTIONS.map(f => <option key={f} value={f}>{FACTION_INFO[f].name}</option>)}
        </select></label>)}
      <button className="button button--primary button--wide">Training starten</button>
    </form></div>
  </main>;
}

function TrainingFight({ setup, name, onMode, onEnd }: { setup: Parameters<typeof createTraining>[0]; name: string; onMode: (mode: TrainingMode) => void; onEnd: () => void }) {
  const me = setup.me;
  // A new match on every reset, shown at once; `epoch` remounts the stage so its tap counters start at zero again.
  const [sim, setSim] = useState(() => createTraining(setup)), [epoch, setEpoch] = useState(0);
  const [view, setView] = useState<MatchState>(() => trainingView(sim, me));
  const [paused, setPaused] = useState(false), [debug, setDebug] = useState(true), [mode, setModeState] = useState(setup.mode);
  const seq = useRef(0);
  const publish = () => setView(trainingView(sim, me));
  const reset = () => {
    const next = createTraining({ ...setup, mode });
    seq.current = 0; setSim(next); setView(trainingView(next, me)); setEpoch(epoch + 1); setPaused(false);
  };
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => { trainingStep(sim); publish(); }, MATCH_STEP);
    return () => window.clearInterval(timer);
  }, [sim, paused]);
  const control = (input: MatchInput) => { try { trainingControl(sim, me, input, ++seq.current); } catch { /* an invalid packet is dropped like in a room */ } };
  const party = useMemo(() => ({
    phase: "mini-play",
    players: [{ id: me, name, characterId: setup.characters?.[0] }, { id: PARTNER, name: "Trainingspartner", characterId: setup.characters?.[1] }],
    mini: { id: setup.game, match: view, startAt: 0 }
  }) as unknown as PartyGame, [view]);
  const info = TRAINING_GAMES.find(entry => entry.id === setup.game)!;
  const changeMode = (next: TrainingMode) => { setTrainingMode(sim, next); setModeState(next); onMode(next); publish(); };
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
    <div className="fight-training-menu__grid">
      <button type="button" className="is-quiet" aria-pressed={debug} onClick={() => setDebug(!debug)}>Trefferbild {debug ? "aus" : "an"}</button>
      <button type="button" className="is-quiet" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Weiter" : "Pause"}</button>
      <button type="button" className="is-quiet" disabled={!paused} onClick={() => { trainingStep(sim); publish(); }}>Einzelschritt</button>
      <button type="button" className="is-quiet" onClick={reset}>Zurücksetzen</button>
    </div>
    <button type="button" onClick={onEnd}>Training beenden</button>
  </div>;
  const last = (view.game as { training?: { last?: { outcome: string; by: string } } }).training?.last;
  // Simulation state for tests and screenshots: time, partner mode, pause and the last judged contact.
  return <div className="fight-training-stage" data-time={view.time} data-mode={mode} data-paused={paused} data-last={last ? `${last.by === me ? "du" : "partner"}:${last.outcome}` : ""}>
    <MatchStage key={epoch} game={party} id={me} now={1} control={control} debug={debug} note={paused ? "Training · Pause" : "Training"} menu={menu}
      doneActions={<button type="button" onClick={reset}>Neu starten</button>} />
  </div>;
}
