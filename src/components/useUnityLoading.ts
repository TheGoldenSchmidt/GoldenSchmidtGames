import { useEffect, useState } from "react";
import { unityStage } from "../unityMatch";

/** How long a device waits for its Unity build in one intro before it lets the minigame start (Unity then falls back to the web view). */
export const UNITY_LOAD_LIMIT = 60000;

/**
 * True while this device still loads the Unity build the coming minigame needs (`needed`: the host
 * chose a Unity look and this browser has WebGL). The room waits for it before the start; after
 * `UNITY_LOAD_LIMIT` in the same intro (`key`) the device stops holding the others up.
 */
export function useUnityLoading(needed: boolean, key: unknown) {
  const [ready, setReady] = useState(unityStage.ready), [gaveUp, setGaveUp] = useState(false);
  useEffect(() => unityStage.listen(message => { if (message.type === "ready") setReady(true); }), []);
  useEffect(() => {
    setGaveUp(false);
    if (!needed || unityStage.ready) return;
    const timer = window.setTimeout(() => setGaveUp(true), UNITY_LOAD_LIMIT);
    return () => window.clearTimeout(timer);
  }, [needed, key]);
  return needed && !ready && !unityStage.ready && !gaveUp;
}
