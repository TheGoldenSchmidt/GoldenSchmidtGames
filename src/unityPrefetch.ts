/** Start page of the shared Unity build; its boot script names the hashed build files. */
const UNITY_BUILD_PAGE = "/unity/spiele/index.html";
/** Order of the boot attributes: small files first, the large code and data last. */
const BUILD_FILES = ["loader", "framework", "code", "data"] as const;

let state: "idle" | "waiting" | "running" | "done" = "idle";
let markDone: () => void = () => {};
/** Settles once the build lies completely in the browser cache (never, if the prefetch fails or is skipped). */
const cached = new Promise<void>(resolve => { markDone = resolve; });

/**
 * Warms the browser cache with the shared Unity build while the party is on the board, so the first
 * Unity minigame only has to start the engine instead of downloading ≈ 13 MB during the intro (where
 * the whole room waits for the slowest phone). The build files are immutable (content hashes, one-year
 * cache), the Unity loader then reads them from the HTTP cache. Runs once per page, one file at a time
 * with low priority while the browser is idle; skipped with data saver or without a connection.
 * The returned promise settles once the build is cached (callers may then start the engine early).
 */
export function prefetchUnityBuild(): Promise<void> {
  if (state !== "idle" || typeof window === "undefined" || typeof fetch !== "function") return cached;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData || navigator.onLine === false) return cached;
  state = "waiting";
  const start = () => { state = "running"; void load().then(ok => { state = ok ? "done" : "idle"; if (ok) markDone(); }); };
  const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  // Not while the board is being built: a few seconds later, when the browser has time.
  window.setTimeout(() => idle ? idle(start, { timeout: 5000 }) : start(), 4000);
  return cached;
}

/**
 * Whether this phone may keep a parked Unity engine next to the app's own 3D board (warm start).
 * Phones that report little memory (`navigator.deviceMemory` below 4 GB) only get the cached files.
 */
export function canWarmUnity() {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return memory === undefined || memory >= 4;
}

/** Test hook: the current prefetch state. */
export const unityPrefetchState = () => state;

async function load() {
  try {
    const page = await fetch(UNITY_BUILD_PAGE, { cache: "no-cache" });
    if (!page.ok) return false;
    const boot = new DOMParser().parseFromString(await page.text(), "text/html").getElementById("gsg-boot");
    const base = new URL(UNITY_BUILD_PAGE, window.location.origin);
    const files = BUILD_FILES.map(key => boot?.dataset[key]).filter((file): file is string => typeof file === "string" && /^Build\/[\w.-]+$/.test(file));
    if (files.length !== BUILD_FILES.length) return false;
    for (const file of files) {
      // Read to the end: only complete responses land in the HTTP cache.
      const response = await fetch(new URL(file, base), { priority: "low" } as RequestInit);
      if (!response.ok) return false;
      await response.arrayBuffer();
    }
    return true;
  } catch {
    return false;
  }
}
