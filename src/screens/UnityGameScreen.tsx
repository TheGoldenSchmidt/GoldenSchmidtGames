import { useMemo } from "react";
import { UNITY_GAMES, isReleasedUnityGame, isWideUnityGame, unityGameUrl, type UnityGameId } from "../unityGames";
import "../styles/unityGame.css";

/** Full-screen frame for a local Unity game; the build brings its own HUD, the app only the way back. */
export function UnityGameScreen({ game, characterId, developer, onExit }: { game: UnityGameId; characterId?: string; developer?: boolean; onExit: () => void }) {
  const entry = UNITY_GAMES.find(item => item.id === game)!;
  const src = useMemo(() => unityGameUrl(game, characterId, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false, developer), [game, characterId, developer]);
  return (
    <main className={`unity-game${isWideUnityGame(game) ? " unity-game--wide" : ""}`}>
      <iframe className="unity-game__frame" src={src} title={isReleasedUnityGame(game) ? entry.name : `${entry.name} (Unity-Test)`} allow="autoplay; fullscreen" />
      <button className="unity-game__exit" onClick={onExit} aria-label={`${entry.name} verlassen`}>×</button>
    </main>
  );
}
