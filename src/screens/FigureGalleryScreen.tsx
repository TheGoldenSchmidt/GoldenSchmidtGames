import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { RIGGED_CHARACTERS, characterPortrait, type RiggedCharacterId } from "../../shared/characters";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { RIGGED_LOOPS, RIGGED_SHOTS, animationName } from "../figures/riggedAnimations";
import { BASE_HUMANS, OWN_LOOPS, OWN_SHOTS, OWN_SHOWN, RIGGED_SPECS, loadCharacterKit, type ClipSet, type LoopState, type OneShot } from "../three/riggedFigure";
import { loadAnimationStyle, stylesOf, type AnimationStyle } from "../three/animationStyles";
import { PLAYER_COLORS } from "../three/sceneKit";
import { clipDurations, createFigureGallery, type FigureStats, type GalleryView } from "../three/figureGallery";
import "../styles/figureGallery.css";

/** Designed figures first (MC Goldie, Lil Schmidt, …), then the six base humans. */
const GROUPS = [
  { name: "Eigene Figuren", ids: RIGGED_CHARACTERS.map(c => c.id).filter(id => !BASE_HUMANS.includes(id)) },
  { name: "Basismenschen", ids: [...BASE_HUMANS] }
];
const COLOR_NAMES = ["Rot", "Blau", "Grün", "Lila", "Orange", "Gelb"];
const SPEEDS = [{ value: 1, text: "1×", label: "Normales Tempo" }, { value: .5, text: "½×", label: "Halbes Tempo" }, { value: .25, text: "¼×", label: "Viertel Tempo" }];
const HAIR: Record<string, string> = { simpleparted: "Seitenscheitel", buns: "Dutts", buzzed: "Kurzhaar", long: "Lange Haare", buzzedfemale: "Kurzhaar" };
const EXTRAS: Record<string, string> = { cap: "Cap", shades: "Sonnenbrille", emblem: "Stern-Emblem", mask: "Heldenmaske", beanie: "Beanie", sneakers: "Sneaker" };
const nameOf = (id: RiggedCharacterId) => RIGGED_CHARACTERS.find(c => c.id === id)!.name;
const seconds = (value: number) => value < .1 ? "Pose" : `${value.toFixed(1).replace(".", ",")} s`;

/** The animations a figure brings in a style: game state, clip name in its file and the file. */
function animationsOf(id: RiggedCharacterId, style?: AnimationStyle) {
  const spec = RIGGED_SPECS[id];
  if (spec.kind === "own" && !style?.byState) return { file: style?.file ?? `${spec.file}.glb`, loops: OWN_SHOWN.loops.map(state => ({ state, clip: OWN_LOOPS[state].clip })), shots: OWN_SHOWN.shots.map(state => ({ state, clip: OWN_SHOTS[state]! })) };
  // Named by game state like the shared kit; `jump` (a whole jump in place) only exists in own models' clips.
  return { file: style?.file ?? "anims.glb", loops: RIGGED_LOOPS.map(a => ({ state: a.clip, clip: a.clip as string })), shots: RIGGED_SHOTS.filter(a => a.clip !== "jump").map(a => ({ state: a.clip, clip: a.clip as string })) };
}

/** How a figure is put together, for developers designing the next ones. */
function construction(id: RiggedCharacterId): [string, string][] {
  const spec = RIGGED_SPECS[id];
  if (spec.kind === "own") return [["Grundlage", "Eigenes Modell mit eigenem Skelett und eigenen Animationen"], ["Farben", "Feste Farbpalette, keine Spielerfarbe"], ["Herkunft", `Eigener Entwurf, Quelle src/3DModels/${spec.source}`]];
  if (spec.kind !== "human") return [["Grundlage", `${spec.kind === "robot" ? "Roboter" : "Monster"} aus Grundformen, jedes Teil folgt einem Knochen`], ["Herkunft", "Eigener Entwurf"]];
  const clothes = [spec.wear?.hoodie !== undefined && "Oversize-Hoodie", spec.wear?.pants !== undefined && "weite Hose", spec.wear ? "" : spec.outfit ? "aufgemalte Kleidung" : "Unterwäsche in Spielerfarbe"].filter(Boolean);
  const extras = [spec.chain && `${spec.chain.heavy ? "schwere" : "feine"} Goldkette mit ${spec.chain.letter}`, ...(spec.accessories ?? []).map(a => EXTRAS[a])].filter(Boolean);
  return [
    ["Grundlage", `Grundkörper ${spec.body === "m" ? "männlich" : "weiblich"}, Haut ${spec.skin === "light" ? "hell" : "dunkel"}${spec.toon ? ", Comic-Look mit Kontur" : ""}`],
    ["Haar", [spec.hair ? HAIR[spec.hair] ?? spec.hair : "", spec.beard ? "Bart" : ""].filter(Boolean).join(", ") || "keins"],
    ["Kleidung", clothes.join(", ")],
    ...(extras.length ? [["Zubehör", extras.join(", ")] as [string, string]] : []),
    ["Herkunft", spec.wear || spec.accessories ? "Quaternius (CC0), Kleidung und Zubehör eigene Gestaltung" : "Quaternius Universal Base Characters (CC0)"]
  ];
}

export function FigureGalleryScreen({ onBack }: { onBack: () => void }) {
  const [id, setId] = useState<RiggedCharacterId>("rig_mc_goldie");
  const [color, setColor] = useState(0);
  const [loop, setLoop] = useState<LoopState>("idle");
  // Animation style of figures that have several (Wikinger Max); styles from files load on first use.
  const [styleId, setStyleId] = useState("codex");
  const [sets, setSets] = useState<Record<string, ClipSet>>({});
  const [styleLoad, setStyleLoad] = useState<{ id: string; failed: boolean }>();
  const [shot, setShot] = useState<{ clip: OneShot; seq: number }>();
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [angle, setAngle] = useState(.35);
  const [mode, setMode] = useState<"loading" | "ready" | "flat">("loading");
  const [stats, setStats] = useState<FigureStats>();
  const [reduce, setReduce] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const wantedStyle = useRef(""), host = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; angle: number }>(undefined), shots = useRef(0);
  const view = useRef<GalleryView>(undefined as unknown as GalleryView);
  const styles = stylesOf(id), style = styles.find(s => s.id === styleId) ?? styles[0], clips = style?.file ? sets[style.id] : undefined;
  view.current = { id, color: PLAYER_COLORS[color], loop, style: style?.id ?? "", clips, shot: shot?.clip, shotSeq: shots.current, angle, dragging: Boolean(drag.current), reduce, paused, speed };

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)"), change = () => setReduce(media.matches);
    media.addEventListener("change", change); return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (mode === "flat") return;
    let cancelled = false, stage: { dispose: () => void } | undefined;
    const fail = () => { if (!cancelled) setMode("flat"); };
    void loadCharacterKit(RIGGED_CHARACTERS.map(c => c.id)).then(() => {
      if (cancelled || !host.current) return;
      try {
        stage = createFigureGallery(host.current, () => view.current, { onStats: setStats, onError: fail, onShotEnd: seq => setShot(s => s?.seq === seq ? undefined : s) });
        setMode("ready");
      } catch { fail(); }
    }).catch(fail);
    return () => { cancelled = true; stage?.dispose(); };
  }, [mode === "flat"]);

  const name = nameOf(id), live = mode === "ready", animations = animationsOf(id, style), durations = live ? clipDurations(id, clips) : {};
  const playing = shot ? animationName(shot.clip, animations.shots.find(s => s.state === shot.clip)?.clip) : animationName(loop, animations.loops.find(l => l.state === loop)?.clip);
  const available = (clip: string) => live && clip in durations;
  // Another figure or style may not have the running state (own models bring fewer clips): it starts standing.
  const keepLoop = (figure: RiggedCharacterId, next?: AnimationStyle) => { if (!animationsOf(figure, next).loops.some(l => l.state === view.current.loop)) setLoop("idle"); };
  const pick = (figure: RiggedCharacterId) => { setId(figure); keepLoop(figure, stylesOf(figure).find(s => s.id === styleId) ?? stylesOf(figure)[0]); };
  // The last tapped style wins; one that finishes loading later only fills the cache.
  const chooseStyle = (next: AnimationStyle) => {
    wantedStyle.current = next.id;
    const apply = () => { setStyleId(next.id); setStyleLoad(undefined); keepLoop(view.current.id, next); };
    if (!next.file || sets[next.id]) { apply(); return; }
    setStyleLoad({ id: next.id, failed: false });
    loadAnimationStyle({ ...next, file: next.file }).then(set => {
      setSets(all => ({ ...all, [next.id]: set }));
      if (wantedStyle.current === next.id) apply();
    }, () => { if (wantedStyle.current === next.id) setStyleLoad({ id: next.id, failed: true }); });
  };
  const grab = (event: PointerEvent<HTMLDivElement>) => { if (event.button !== 0) return; drag.current = { x: event.clientX, angle }; event.currentTarget.setPointerCapture(event.pointerId); };
  const release = () => { drag.current = undefined; };

  return <main className="page iw-menu figure-gallery" data-mode={mode}>
    <IslandWorld/>
    <ScreenHeader title="Figurengalerie" onBack={onBack}/>
    <div className="figure-gallery__layout">
      <section className="figure-stage" aria-label="Bühne">
        <div className="figure-stage__canvas" ref={host} role="img" aria-label={`3D-Ansicht: ${name}`} hidden={mode === "flat"}
          onPointerDown={grab} onPointerMove={event => { if (drag.current) setAngle(drag.current.angle + (event.clientX - drag.current.x) * .012); }} onPointerUp={release} onPointerCancel={release}/>
        {mode === "flat" && <img className="figure-stage__portrait" src={characterPortrait(id)} alt={name}/>}
        <p className="figure-stage__now" role="status"><strong>{name}</strong><span>{mode === "loading" ? "Figuren werden geladen …" : mode === "flat" ? "3D-Ansicht auf diesem Gerät nicht verfügbar" : style ? `${playing}, Stil ${style.name}` : playing}</span></p>
        <div className="figure-stage__tools">
          <button className="figure-tool" disabled={!live} aria-pressed={paused} onClick={() => setPaused(p => !p)}>{paused ? "Weiter" : "Pause"}</button>
          <div className="figure-tempo" role="group" aria-label="Tempo">
            {SPEEDS.map(s => <button key={s.value} className="figure-tool" disabled={!live} aria-label={s.label} aria-pressed={speed === s.value} onClick={() => setSpeed(s.value)}>{s.text}</button>)}
          </div>
        </div>
        <button className="figure-tool figure-stage__turn" disabled={!live} onClick={() => setAngle(a => a + Math.PI / 2)}>Drehen</button>
      </section>

      <div className="figure-strip" role="group" aria-label="Figur wählen">
        {GROUPS.map(group => <div key={group.name} className="figure-strip__group" role="group" aria-label={group.name}>
          {group.ids.map(figure => <button key={figure} className="figure-pick" aria-pressed={figure === id} onClick={() => pick(figure)}>
            <img src={characterPortrait(figure)} alt="" width="52" height="56" draggable={false}/><span>{nameOf(figure)}</span>
          </button>)}
        </div>)}
      </div>

      <div className="figure-gallery__panels">

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Animationen</h2>
          {styles.length > 1 && style && <>
            <h3 id="figure-style-title">Animationsstil</h3>
            <div className="figure-styles" role="group" aria-labelledby="figure-style-title">
              {styles.map(s => <button key={s.id} className="figure-style" disabled={!live} aria-pressed={s.id === style.id} aria-busy={styleLoad?.id === s.id && !styleLoad.failed} onClick={() => chooseStyle(s)}>
                {s.name}{styleLoad?.id === s.id && !styleLoad.failed && <small>lädt …</small>}
              </button>)}
            </div>
            <p className="figure-style__note" role={styleLoad?.failed ? "alert" : undefined}>
              {styleLoad?.failed ? `${styles.find(s => s.id === styleLoad.id)?.name} ließ sich nicht laden. Verbindung prüfen und erneut tippen.` : style.note}
            </p>
          </>}
          <p className="iw-card__lead">Dauerzustände laufen weiter. Einmal-Aktionen laufen einmal und kehren dann zum Dauerzustand zurück. Kennungen wie in <code>{animations.file}</code>.</p>
          <h3>Dauerzustände</h3>
          <ul className="figure-clips">
            {animations.loops.map(a => <li key={a.state}><button className="figure-clip" disabled={!available(a.clip)} aria-pressed={loop === a.state} onClick={() => setLoop(a.state)}>
              <strong>{animationName(a.state, a.clip)}</strong><code>{a.clip}</code><small>{durations[a.clip] !== undefined ? seconds(durations[a.clip]) : ""}</small>
            </button></li>)}
          </ul>
          <h3>Einmal-Aktionen</h3>
          <ul className="figure-clips">
            {animations.shots.map(a => <li key={a.state}><button className="figure-clip" disabled={!available(a.clip)} aria-pressed={shot?.clip === a.state} onClick={() => setShot({ clip: a.state, seq: ++shots.current })}>
              <strong>{animationName(a.state, a.clip)}</strong><code>{a.clip}</code><small>{durations[a.clip] !== undefined ? seconds(durations[a.clip]) : ""}</small>
            </button></li>)}
          </ul>
        </section>

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Spielerfarbe</h2>
          <p className="iw-card__lead">Färbt je nach Figur Hoodie, Hose, Unterwäsche oder Akzente.</p>
          <div className="figure-colors" role="group" aria-label="Spielerfarbe">
            {PLAYER_COLORS.map((value, index) => <button key={value} className="figure-color" aria-label={COLOR_NAMES[index]} aria-pressed={color === index} onClick={() => setColor(index)}
              style={{ "--swatch": `#${value.toString(16).padStart(6, "0")}` } as CSSProperties}/>)}
          </div>
        </section>

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Aufbau</h2>
          <dl className="figure-facts">
            <div><dt>Kennung</dt><dd><code>{id}</code></dd></div>
            {construction(id).map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}
            {stats && live && <>
              <div><dt>Skelett</dt><dd>{stats.bones} Knochen</dd></div>
              {stats.boneNames && <div><dt>Knochen</dt><dd className="figure-bones">{stats.boneNames.map(bone => <code key={bone}>{bone}</code>)}</dd></div>}
              <div><dt>Zeichenlast</dt><dd>{stats.meshes} Netze, {Math.round(stats.triangles).toLocaleString("de-DE")} Dreiecke</dd></div>
            </>}
          </dl>
        </section>
      </div>
    </div>
  </main>;
}
