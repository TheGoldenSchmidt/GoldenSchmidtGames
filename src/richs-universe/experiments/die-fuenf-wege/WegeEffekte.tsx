import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { type Round, type Shot } from "../../../../shared/fuenfWege";

/** The authority has already removed casualties. Reconstruct only the presentation frame. */
export function useImpactFrame(round: Round, revealing: boolean): Round {
  const effects = revealing
    ? round.resolutions?.filter((e) => e.step === round.step)
    : undefined;
  const hasShots = !!effects?.some((e) => e.shots.length);
  const [complete, setComplete] = useState(-1);
  useLayoutEffect(() => {
    if (!hasShots) {
      setComplete(-1);
      return;
    }
    const timer = window.setTimeout(
      () => setComplete(round.step),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 580,
    );
    return () => window.clearTimeout(timer);
  }, [round.step, hasShots]);
  if (!hasShots || complete === round.step) return round;
  const players = round.players.map((p) => ({ ...p, cells: p.cells.slice() }));
  for (const effect of effects!)
    for (const shot of effect.shots) {
      if (!shot.blocked) players[1 - shot.side].cells[shot.to] = shot.victim;
    }
  return { ...round, players };
}

export function Volley({ shots }: { shots: Shot[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<
    { x: number; y: number; dx: number; dy: number; shot: Shot }[]
  >([]);
  useLayoutEffect(() => {
    const layer = ref.current,
      road = layer?.parentElement;
    if (!layer || !road) return;
    function position() {
      const area = layer!.getBoundingClientRect();
      setPaths(
        shots.flatMap((shot) => {
          const tile = (side: number, i: number) =>
            road!
              .querySelector('[data-slot="' + side + "-" + i + '"]')
              ?.getBoundingClientRect();
          const from = tile(shot.side, shot.from),
            to = tile(1 - shot.side, shot.to);
          if (!from?.width || !to?.width) return [];
          const x = from.left + from.width / 2,
            y = from.top + from.height / 2;
          return [
            {
              x: x - area.left,
              y: y - area.top,
              dx: to.left + to.width / 2 - x,
              dy: to.top + to.height / 2 - y,
              shot,
            },
          ];
        }),
      );
    }
    const observer = new ResizeObserver(position);
    observer.observe(road);
    position();
    return () => observer.disconnect();
  }, [shots]);
  return (
    <div ref={ref} className="volley" aria-hidden="true">
      {paths.map(({ x, y, dx, dy, shot }, i) => (
        <span
          key={i}
          style={
            {
              left: x,
              top: y,
              "--dx": dx + "px",
              "--dy": dy + "px",
            } as CSSProperties
          }
        >
          <i style={{ transform: dx < 0 ? "scaleX(-1)" : undefined }}>
            {shot.kind === "bow" ? "➳" : shot.kind === "bolt" ? "➤" : "⚔"}
          </i>
        </span>
      ))}
    </div>
  );
}
