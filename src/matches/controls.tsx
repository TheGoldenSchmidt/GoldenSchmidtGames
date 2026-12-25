import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Shared touch controls for all match games. Every control works with
 * pointer events (touch first) and keeps targets at least 44 CSS px.
 */

/** Large area that reacts on finger down, not on release, for reaction games. */
export function TapZone({ onTap, label, disabled, children, className = "" }: { onTap: (event: React.PointerEvent) => void; label: string; disabled?: boolean; children?: ReactNode; className?: string }) {
  return <button type="button" className={`match-tap-zone ${className}`} aria-label={label} disabled={disabled}
    onPointerDown={event => { if (disabled) return; event.preventDefault(); onTap(event); }}
    onClick={event => { if (event.detail === 0 && !disabled) onTap(event as unknown as React.PointerEvent); }}>
    {children}
  </button>;
}

/** Summed CSS rotation of an element and its ancestors, e.g. the 90° of games turned for landscape in portrait. */
function turnOf(element: Element) {
  let angle = 0;
  for (let node: Element | null = element; node; node = node.parentElement) {
    const transform = getComputedStyle(node).transform;
    if (transform && transform !== "none") { const m = new DOMMatrixReadOnly(transform); angle += Math.atan2(m.b, m.a); }
  }
  return angle;
}

/** Analog stick; reports a vector with length ≤ 1 in the stick's own frame, also when the game is turned. */
export function Stick({ onMove, disabled, label = "Bewegungsstick" }: { onMove: (x: number, y: number) => void; disabled?: boolean; label?: string }) {
  const pointer = useRef<number | undefined>(undefined), turn = useRef(0), [knob, setKnob] = useState({ x: 0, y: 0 });
  const update = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return;
    const box = event.currentTarget.getBoundingClientRect(), radius = box.width / 2 - 17;
    const dx = (event.clientX - box.left - box.width / 2) / radius, dy = (event.clientY - box.top - box.height / 2) / radius;
    const cos = Math.cos(turn.current), sin = Math.sin(turn.current);
    let x = dx * cos + dy * sin, y = dy * cos - dx * sin;
    const length = Math.max(1, Math.hypot(x, y)); x /= length; y /= length;
    setKnob({ x, y }); onMove(x, y);
  };
  const release = () => { pointer.current = undefined; setKnob({ x: 0, y: 0 }); onMove(0, 0); };
  return <div className={`match-stick ${disabled ? "is-disabled" : ""}`} role="group" aria-label={label}
    onPointerDown={event => { if (disabled || pointer.current !== undefined) return; pointer.current = event.pointerId; turn.current = turnOf(event.currentTarget); event.currentTarget.setPointerCapture(event.pointerId); update(event); }}
    onPointerMove={update} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <i style={{ transform: `translate(${knob.x * 34}px, ${knob.y * 34}px)` }} />
  </div>;
}

/** Round action button; `charge` (0…1) draws a cooldown ring. */
export function ActionButton({ icon, label, onPress, onRelease, disabled, charge = 1, tone = "gold", className = "" }: { icon: string; label: string; onPress: () => void; onRelease?: () => void; disabled?: boolean; charge?: number; tone?: "gold" | "pink" | "cyan"; className?: string }) {
  return <button type="button" className={`match-action match-action--${tone} ${charge < 1 ? "is-cooling" : ""} ${className}`} aria-label={label} disabled={disabled}
    style={{ ["--charge" as string]: `${Math.round(Math.max(0, Math.min(1, charge)) * 360)}deg` }}
    onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); onPress(); }}
    onPointerUp={() => onRelease?.()} onPointerCancel={() => onRelease?.()} onLostPointerCapture={() => onRelease?.()}
    onClick={event => { if (event.detail === 0) { onPress(); onRelease?.(); } }}>
    <b aria-hidden="true">{icon}</b><span>{label}</span>
  </button>;
}

export type SwipeDirection = 0 | 1 | 2 | 3;
/** Detects one swipe per touch: 0 up, 1 right, 2 down, 3 left. */
export function SwipeZone({ onSwipe, label, children, className = "" }: { onSwipe: (direction: SwipeDirection) => void; label: string; children?: ReactNode; className?: string }) {
  const start = useRef<{ id: number; x: number; y: number; fired: boolean } | undefined>(undefined);
  return <div className={`match-swipe-zone ${className}`} role="group" aria-label={label}
    onPointerDown={event => { start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, fired: false }; event.currentTarget.setPointerCapture(event.pointerId); }}
    onPointerMove={event => {
      const s = start.current;
      if (!s || s.id !== event.pointerId || s.fired) return;
      const dx = event.clientX - s.x, dy = event.clientY - s.y;
      if (Math.hypot(dx, dy) < 22) return;
      s.fired = true;
      onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
    }}
    onPointerUp={() => { start.current = undefined; }} onPointerCancel={() => { start.current = undefined; }}>
    {children}
  </div>;
}

/** Absolute horizontal slider across the full width: finger position → -1…1. */
export function SliderPad({ onMove, onRelease, label, children, className = "" }: { onMove: (x: number) => void; onRelease?: () => void; label: string; children?: ReactNode; className?: string }) {
  const pointer = useRef<number | undefined>(undefined);
  const update = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    onMove(Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1)));
  };
  const end = (event: React.PointerEvent) => { if (event.pointerId !== pointer.current) return; pointer.current = undefined; onRelease?.(); };
  return <div className={`match-slider ${className}`} role="slider" aria-label={label} aria-valuemin={-1} aria-valuemax={1}
    onPointerDown={event => { pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); update(event); }}
    onPointerMove={update} onPointerUp={end} onPointerCancel={() => { pointer.current = undefined; }}>
    {children}
  </div>;
}

/** Drag from the touch point to aim; reports a vector up to length 1 and the release. */
export function AimPad({ onAim, onRelease, label, radius = 90, children, className = "" }: { onAim: (x: number, y: number) => void; onRelease?: (x: number, y: number) => void; label: string; radius?: number; children?: ReactNode; className?: string }) {
  const start = useRef<{ id: number; x: number; y: number; ax: number; ay: number } | undefined>(undefined);
  const vector = (event: React.PointerEvent) => {
    const s = start.current!;
    let x = (event.clientX - s.x) / radius, y = (event.clientY - s.y) / radius;
    const length = Math.max(1, Math.hypot(x, y)); x /= length; y /= length;
    s.ax = x; s.ay = y; return [x, y] as const;
  };
  const end = (event: React.PointerEvent) => { const s = start.current; if (!s || s.id !== event.pointerId) return; start.current = undefined; onRelease?.(s.ax, s.ay); };
  return <div className={`match-aim-pad ${className}`} role="group" aria-label={label}
    onPointerDown={event => { if (start.current) return; start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ax: 0, ay: 0 }; event.currentTarget.setPointerCapture(event.pointerId); onAim(0, 0); }}
    onPointerMove={event => { if (start.current?.id === event.pointerId) onAim(...vector(event)); }}
    onPointerUp={end} onPointerCancel={end}>
    {children}
  </div>;
}

const CAMERA_HINT = "gsg-camera-swipe-seen";
/**
 * Horizontal swipe area that turns a chase camera (writes `camTurn` into the
 * match IO's local values). Place it before the other controls so stick and
 * buttons stay on top. A short hint shows until the first swipe on this device.
 */
export function CameraSwipe({ local, className = "" }: { local: Record<string, number>; className?: string }) {
  const start = useRef<{ id: number; x: number } | undefined>(undefined);
  const [seen, setSeen] = useState(() => { try { return localStorage.getItem(CAMERA_HINT) === "1"; } catch { return false; } });
  const move = (event: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== event.pointerId) return;
    // About 140° for a swipe across a phone screen; swipe left turns the view left.
    local.camTurn = (local.camTurn ?? 0) + (event.clientX - s.x) * .008;
    s.x = event.clientX;
    if (!seen) { setSeen(true); try { localStorage.setItem(CAMERA_HINT, "1"); } catch { /* private mode */ } }
  };
  return <div className={`match-camera-swipe ${className}`} role="group" aria-label="Kamera drehen: waagrecht wischen"
    onPointerDown={event => { if (start.current) return; start.current = { id: event.pointerId, x: event.clientX }; event.currentTarget.setPointerCapture(event.pointerId); }}
    onPointerMove={move} onPointerUp={() => { start.current = undefined; }} onPointerCancel={() => { start.current = undefined; }}>
    {!seen && <span className="match-camera-hint" aria-hidden="true">↔ wischen: Kamera drehen</span>}
  </div>;
}

/** Position of a pointer in an element's own (unturned) frame: px from its top left, and its centre. */
function localPoint(element: HTMLElement, turn: number, clientX: number, clientY: number) {
  const box = element.getBoundingClientRect(), vx = clientX - (box.left + box.width / 2), vy = clientY - (box.top + box.height / 2);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const x = vx * cos + vy * sin, y = vy * cos - vx * sin;
  return { x: element.offsetWidth / 2 + x, y: element.offsetHeight / 2 + y, cx: x, cy: y };
}

/**
 * Keeps a finger on the joystick or the direction keys away from the browser's own gestures. `touch-action` only stops
 * scrolling: after a quick flick Chromium still lets the swipe run on and swallows the click of the next tap, so the
 * menu would not open. React registers touch listeners as passive, hence by hand.
 */
function useOwnTouch(zone: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const element = zone.current, own = (event: TouchEvent) => { if (event.cancelable) event.preventDefault(); };
    element?.addEventListener("touchstart", own, { passive: false });
    return () => element?.removeEventListener("touchstart", own);
  }, [zone]);
}

/**
 * Floating joystick of the fighting games: it appears where the thumb lands on the chosen side and
 * follows a thumb that slides further than its rim; at rest it sits near the edge. The inner
 * ring marks the neutral area of the attacks; `toVector` turns the thumb's travel into the input.
 */
export function FloatStick({ onMove, disabled, toVector, neutral, label = "Joystick" }: { onMove: (x: number, y: number) => void; disabled?: boolean; toVector: (dx: number, dy: number, radius: number) => { x: number; y: number }; neutral: number; label?: string }) {
  const zone = useRef<HTMLDivElement>(null), base = useRef<HTMLDivElement>(null); useOwnTouch(zone);
  const pointer = useRef<number | undefined>(undefined), turn = useRef(0), origin = useRef({ x: 0, y: 0 });
  const [state, setState] = useState<{ at?: { x: number; y: number }; knob: { x: number; y: number } }>({ knob: { x: 0, y: 0 } });
  const radius = () => (base.current?.offsetWidth ?? 88) / 2;
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return;
    const p = localPoint(event.currentTarget, turn.current, event.clientX, event.clientY), r = radius();
    let dx = p.x - origin.current.x, dy = p.y - origin.current.y;
    const far = Math.hypot(dx, dy);
    if (far > r * 1.25) { origin.current = { x: p.x - dx / far * r * 1.25, y: p.y - dy / far * r * 1.25 }; dx = p.x - origin.current.x; dy = p.y - origin.current.y; }
    const k = 1 / Math.max(1, Math.hypot(dx, dy) / r), out = toVector(dx, dy, r);
    setState({ at: { ...origin.current }, knob: { x: dx / r * k, y: dy / r * k } });
    onMove(out.x, out.y);
  };
  const release = (event?: React.PointerEvent) => {
    if (event && event.pointerId !== pointer.current) return;
    pointer.current = undefined; setState({ knob: { x: 0, y: 0 } }); onMove(0, 0);
  };
  return <div ref={zone} className={`fight-stick-zone ${disabled ? "is-disabled" : ""}`} role="group" aria-label={label}
    onPointerDown={event => {
      if (disabled || pointer.current !== undefined) return;
      pointer.current = event.pointerId; turn.current = turnOf(event.currentTarget); event.currentTarget.setPointerCapture(event.pointerId);
      const p = localPoint(event.currentTarget, turn.current, event.clientX, event.clientY);
      origin.current = { x: p.x, y: p.y }; setState({ at: { x: p.x, y: p.y }, knob: { x: 0, y: 0 } });
    }}
    onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <div ref={base} className={`fight-stick ${state.at ? "is-active" : ""}`} style={state.at ? { left: state.at.x, top: state.at.y, bottom: "auto" } : undefined}>
      <b className="fight-stick__neutral" style={{ ["--neutral" as string]: neutral }} />
      <i style={{ ["--kx" as string]: state.knob.x, ["--ky" as string]: state.knob.y }} />
    </div>
  </div>;
}

const DIR_PARTS = [["up", 0, -1], ["right", 1, 0], ["down", 0, 1], ["left", -1, 0]] as const;
/**
 * Direction keys of the fighting games: a fixed cross on the chosen side. The thumb's position around the
 * centre picks one of eight directions; diagonals by pressing between two arms, sliding changes them.
 */
export function DirectionPad({ onMove, disabled, toVector, label = "Richtungstasten" }: { onMove: (x: number, y: number) => void; disabled?: boolean; toVector: (dx: number, dy: number, half: number) => { x: number; y: number }; label?: string }) {
  const zone = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, { x: number; y: number }>()), turn = useRef(0); useOwnTouch(zone);
  const [dir, setDir] = useState({ x: 0, y: 0 });
  // Each arm counts once. Opposite arms cancel their axis until one finger lifts.
  const combine = () => {
    let left = false, right = false, up = false, down = false;
    for (const { x, y } of fingers.current.values()) {
      left ||= x < 0; right ||= x > 0; up ||= y < 0; down ||= y > 0;
    }
    const next = toVector(Number(right) - Number(left), Number(down) - Number(up), 1);
    setDir(next); onMove(next.x, next.y);
  };
  const update = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.has(event.pointerId)) return;
    const p = localPoint(event.currentTarget, turn.current, event.clientX, event.clientY);
    fingers.current.set(event.pointerId, toVector(p.cx, p.cy, event.currentTarget.offsetWidth / 2));
    combine();
  };
  const release = (event: React.PointerEvent) => {
    if (fingers.current.delete(event.pointerId)) combine();
  };
  return <div ref={zone} className={`fight-dpad ${disabled ? "is-disabled" : ""}`} role="group" aria-label={label}
    onPointerDown={event => {
      if (disabled) return;
      fingers.current.set(event.pointerId, { x: 0, y: 0 });
      turn.current = turnOf(event.currentTarget); event.currentTarget.setPointerCapture(event.pointerId); update(event);
    }}
    onPointerMove={update} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    {DIR_PARTS.map(([name, x, y]) => <span key={name} className={`fight-dpad__arm fight-dpad__arm--${name} ${(x && Math.sign(dir.x) === x) || (y && Math.sign(dir.y) === y) ? "is-on" : ""}`} aria-hidden="true" />)}
  </div>;
}
