import { lazy, useState, type ComponentType } from "react";

/** Shown instead of a view whose files did not arrive (connection lost, or the server already delivers a newer version). */
function ViewMissing() {
  return <section className="iw-card page__content" role="alert">
    <p>Diese Ansicht konnte nicht geladen werden. Prüfe die Verbindung und lade die App neu.</p>
    <button className="button" onClick={() => window.location.reload()}>App neu laden</button>
  </section>;
}

/**
 * A view in a file of its own, so that the start does not wait for it. `preload` fetches it ahead of time; the view
 * then opens at once. Needs a <Suspense> around it.
 */
export function lazyView<P extends object>(load: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | undefined, request: Promise<ComponentType<P>> | undefined;
  const preload = () => request ??= load().then(view => ready = view, error => { request = undefined; throw error; });
  const Late = lazy(() => preload().then(view => ({ default: view }), () => ({ default: ViewMissing as ComponentType<P> })));
  function View(props: P) {
    // Chosen once per opening: switching from the late to the ready view would rebuild a running game.
    const [Chosen] = useState<ComponentType<P>>(() => ready ?? (Late as unknown as ComponentType<P>));
    return <Chosen {...props} />;
  }
  return Object.assign(View, { preload: () => { void preload().catch(() => {}); } });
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
