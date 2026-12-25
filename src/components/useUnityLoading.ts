import { useEffect, useState } from "react";
import { unityStage } from "../unityMatch";

/** How long a device waits for its Unity build in one intro before it lets the minigame start (Unity then falls back to the web view). */
export const UNITY_LOAD_LIMIT = 60000;
/** Once Unity did not load within the limit, this page stops holding the others up (until it is reloaded). */
let gaveUpOnce = false;
/** Nothing to wait for in a running match: without a connection, or after giving up, the build will not come. */
export const unityOutOfReach = () => !unityStage.ready && (gaveUpOnce || navigator.onLine === false);

/**
 * True while this device still loads the Unity build the coming minigame needs (`needed`: the host
 * chose a Unity look and this browser has WebGL). The room waits for it before the start. Without a
 * connection the build cannot load, so nobody waits; after `UNITY_LOAD_LIMIT` in one intro (`key`)
 * the device gives up for the rest of the visit.
 */
export function useUnityLoading(needed: boolean, key: unknown) {
  const [ready, setReady] = useState(unityStage.ready), [gaveUp, setGaveUp] = useState(gaveUpOnce);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  // A lost WebGL context reloads the frame: the device loads again (or stays with the web view when broken).
  useEffect(() => unityStage.listen(message => {
    if (message.type === "ready") setReady(true);
    else if (message.type === "error" && message.kind === "context") setReady(false);
  }), []);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => {
    if (!needed || unityStage.ready || gaveUpOnce) return;
    const timer = window.setTimeout(() => { gaveUpOnce = true; setGaveUp(true); }, UNITY_LOAD_LIMIT);
    return () => window.clearTimeout(timer);
  }, [needed, key, ready]);
  return needed && online && !ready && !unityStage.ready && !gaveUp && !unityStage.broken;
}
