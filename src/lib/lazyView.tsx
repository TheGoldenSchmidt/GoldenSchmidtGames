import { useEffect, useState, type ComponentType, type ReactNode, type RefObject } from "react";

/** Shown instead of a view whose files did not arrive (connection lost, or the server already delivers a newer version). */
function ViewMissing() {
  return <section className="iw-card page__content" role="alert">
    <p>Diese Ansicht konnte nicht geladen werden. Prüfe die Verbindung und lade die App neu.</p>
    <button className="button" onClick={() => window.location.reload()}>App neu laden</button>
  </section>;
}

/** Rendered after a view: `open` holds as long as that view is on screen. */
function Opened({ open }: { open: RefObject<boolean> }) {
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, [open]);
  return null;
}

/**
 * A view in a file of its own, so that the start does not wait for it. `preload` fetches it ahead of time; the view
 * then opens at once, otherwise `waiting` stands in. `open.current` says whether the view itself is on screen.
 * Not React.lazy: <Suspense> keeps its stand-in for 300 ms even if the file arrives at once.
 */
export function lazyView<P extends object>(load: () => Promise<ComponentType<P>>, waiting: ReactNode | ((props: P) => ReactNode) = null) {
  let ready: ComponentType<P> | undefined, request: Promise<ComponentType<P>> | undefined;
  const open: RefObject<boolean> = { current: false };
  const preload = () => request ??= load().then(view => ready = view, error => { request = undefined; throw error; });
  function View(props: P) {
    // Chosen once per opening, so that a file arriving later does not rebuild a running game.
    const [Chosen, setChosen] = useState<ComponentType<P> | undefined>(() => ready);
    useEffect(() => {
      if (Chosen) return;
      let here = true;
      preload().then(view => { if (here) setChosen(() => view); }, () => { if (here) setChosen(() => ViewMissing as ComponentType<P>); });
      return () => { here = false; };
    }, [Chosen]);
    return Chosen ? <><Chosen {...props} /><Opened open={open} /></> : <>{typeof waiting === "function" ? waiting(props) : waiting}</>;
  }
  return Object.assign(View, { open, preload: () => { void preload().catch(() => {}); } });
}

/** Runs `task` once the phone has nothing more urgent to do; returns the cancellation. */
export function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(task, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const timer = setTimeout(task, 1200); // Safari
  return () => clearTimeout(timer);
}

/**
 * Like `whenIdle`, but only once the pictures on screen have arrived. Until then the phone is idle too, waiting for the
 * network: whatever loads now would slow them down. Not the `load` event: it comes before React has inserted a picture.
 */
export function whenSettled(task: () => void): () => void {
  let stop = () => {}, stopped = false;
  const pending = [...document.images].filter(image => !image.complete && image.loading !== "lazy");
  void Promise.all(pending.map(image => new Promise<unknown>(done => {
    image.addEventListener("load", done, { once: true }); image.addEventListener("error", done, { once: true });
  }))).then(() => { if (!stopped) stop = whenIdle(task); });
  return () => { stopped = true; stop(); };
}
