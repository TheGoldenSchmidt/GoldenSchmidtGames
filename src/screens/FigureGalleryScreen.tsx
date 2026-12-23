import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { RIGGED_CHARACTERS, characterPortrait, isAdminCharacter } from "../../shared/characters";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { RIGGED_LOOPS, RIGGED_SHOTS, animationName } from "../figures/riggedAnimations";
import { ADMIN_ONLY, BASE_HUMANS, FIGURE_SPECS, LAB_FIGURES, ownLoopClip, ownShotClip, ownShown, isLabFigure, loadCharacterKit, type ClipSet, type FigureId, type LookChoice, type LoopState, type OneShot } from "../three/riggedFigure";
import combatGroups from "../figures/combatAnimations.json";
import { combatFile, loadClips, loadAnimationStyle, stylesOf, type AnimationStyle } from "../three/animationStyles";
import { PLAYER_COLORS } from "../three/sceneKit";
import { ZOOM_MAX, clipDurations, createFigureGallery, figureLooks, type FigureStats, type GalleryView } from "../three/figureGallery";
import "../styles/figureGallery.css";
import { CombatPilotView } from "./CombatPilotView";

/** Designed figures first (MC Goldie, Lil Schmidt, …), then design variants (`ADMIN_ONLY` for admins only, who may also choose them in games), then the six base humans. */
const GROUPS: { name: string; ids: FigureId[] }[] = [
  { name: "Eigene Figuren", ids: RIGGED_CHARACTERS.map(c => c.id).filter(id => !BASE_HUMANS.includes(id)) },
  { name: "Entwürfe", ids: LAB_FIGURES.map(f => f.id) },
  { name: "Basismenschen", ids: [...BASE_HUMANS] }
];
const COLOR_NAMES = ["Rot", "Blau", "Grün", "Lila", "Orange", "Gelb"];
const SPEEDS = [{ value: 1, text: "1×", label: "Normales Tempo" }, { value: .5, text: "½×", label: "Halbes Tempo" }, { value: .25, text: "¼×", label: "Viertel Tempo" }];
const HAIR: Record<string, string> = { simpleparted: "Seitenscheitel", buns: "Dutts", buzzed: "Kurzhaar", long: "Lange Haare", buzzedfemale: "Kurzhaar" };
const EXTRAS: Record<string, string> = { cap: "Cap", shades: "Sonnenbrille", emblem: "Stern-Emblem", mask: "Heldenmaske", beanie: "Beanie", sneakers: "Sneaker" };
const nameOf = (id: FigureId) => (RIGGED_CHARACTERS.find(c => c.id === id) ?? LAB_FIGURES.find(f => f.id === id))!.name;
/** Portraits of design variants lie in characters/lab/ (not precached). */
const portraitOf = (id: FigureId) => isLabFigure(id) ? `/characters/lab/${id}.png` : characterPortrait(id);
/** Zoom buttons step by this factor; just above 1 snaps back to the whole figure. */
const ZOOM_STEP = 1.8;
const clampZoom = (value: number) => { const zoom = Math.min(ZOOM_MAX, Math.max(1, value)); return zoom < 1.03 ? 1 : zoom; };
const seconds = (value: number) => value < .1 ? "Pose" : `${value.toFixed(1).replace(".", ",")} s`;
const combatNames: Record<string, string> = Object.assign({}, ...Object.values(combatGroups));
/** Every look group at its first option (the file's own look). */
const FIRST_LOOK: LookChoice = {};

/** The animations a figure brings in a style: game state, clip name in its file and the file. */
function animationsOf(id: FigureId, style?: AnimationStyle) {
  const spec = FIGURE_SPECS[id];
  if (spec.kind === "own" && !style?.byState) {
    const { loops, shots } = ownShown(id);
    return { file: style?.file ?? `${spec.file}.glb`, loops: loops.map(state => ({ state, clip: ownLoopClip(id, state) })), shots: shots.map(state => ({ state, clip: ownShotClip(id, state)! })) };
  }
  // Named by game state like the shared kit; `jump` (a whole jump in place) only exists in own models' clips.
  return { file: style?.file ?? "anims.glb", loops: RIGGED_LOOPS.map(a => ({ state: a.clip, clip: a.clip as string })), shots: RIGGED_SHOTS.filter(a => a.clip !== "jump").map(a => ({ state: a.clip, clip: a.clip as string })) };
}

/** How a figure is put together, for developers designing the next ones. */
function construction(id: FigureId): [string, string][] {
  const spec = FIGURE_SPECS[id];
  if (spec.kind === "own") return [
    ["Grundlage", spec.skeleton ? `Eigenes Modell auf dem Skelett von ${spec.skeleton}, dieselben Animationen` : spec.rig ? `Eigenes Modell: ${spec.rig}` : "Eigenes Modell mit eigenem Skelett und eigenen Animationen"],
    ["Farben", spec.tint ? "Eigene Texturen aus der Datei, Akzente in Spielerfarbe" : spec.textured ? "Eigene Materialien und Texturen aus der Datei, keine Spielerfarbe" : "Feste Farbpalette, keine Spielerfarbe"],
    ["Herkunft", `Eigener Entwurf${spec.by ? ` von ${spec.by}` : ""}${spec.parts ? `; ${spec.parts}` : ""}. Quelle ${spec.source}`],
    ...(isLabFigure(id) ? [["Verwendung", isAdminCharacter(id) ? `${ADMIN_ONLY.includes(id) ? "Nur für Admins: in dieser Galerie" : "In dieser Galerie, für Admins"} und in der Figurenwahl der Spiele, auch in Unity` : "Nur in dieser Galerie, im Spiel nicht wählbar"] as [string, string]] : [])
  ];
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

/** `admin` also shows the drafts only admins may see (`ADMIN_ONLY`). The combat animation pilot replaces the gallery while open (one 3D stage at a time). */
export function FigureGalleryScreen({ onBack, admin = false }: { onBack: () => void; admin?: boolean }) {
  const [pilot, setPilot] = useState<FigureId | false>(false);
  return pilot ? <CombatPilotView admin={admin} initial={pilot} onBack={() => setPilot(false)}/> : <Gallery onBack={onBack} admin={admin} onPilot={setPilot}/>;
}

function Gallery({ onBack, admin, onPilot }: { onBack: () => void; admin: boolean; onPilot: (figure: FigureId) => void }) {
  const groups = GROUPS.map(group => ({ ...group, ids: group.ids.filter(figure => admin || !(ADMIN_ONLY as readonly FigureId[]).includes(figure)) }));
  const [id, setId] = useState<FigureId>("rig_mc_goldie");
  // Design variants load on first pick (not precached); until then the previous figure stays.
  const [labReady, setLabReady] = useState<readonly FigureId[]>([]);
  const [figureLoad, setFigureLoad] = useState<{ id: FigureId; failed: boolean }>();
  const [color, setColor] = useState(0);
  const [loop, setLoop] = useState<LoopState>("idle");
  // Animation style of figures that have several (Wikinger Max); styles from files load on first use.
  const [styleId, setStyleId] = useState("codex");
  // Loaded style clips by file (Max and Mili both have a Quaternius style, each in a file of its own).
  const [sets, setSets] = useState<Record<string, ClipSet>>({});
  const [combat, setCombat] = useState(false);
  const [move, setMove] = useState("fightIdle");
  const [failedFile, setFailedFile] = useState<string>();
  const [styleLoad, setStyleLoad] = useState<{ id: string; failed: boolean }>();
  const [shot, setShot] = useState<{ clip: OneShot; seq: number }>();
  // Looks per figure (Mili: the dress's colour); they stay when another figure is picked and back.
  const [looks, setLooks] = useState<Partial<Record<FigureId, LookChoice>>>({});
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [angle, setAngle] = useState(.35);
  // Zoom stays when another figure is picked, so faces can be compared at the same size.
  const [zoom, setZoom] = useState(1);
  const [lift, setLift] = useState(0);
  const [mode, setMode] = useState<"loading" | "ready" | "flat">("loading");
  const [stats, setStats] = useState<FigureStats>();
  const [reduce, setReduce] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const wantedStyle = useRef(""), wantedFigure = useRef<FigureId>(id), host = useRef<HTMLDivElement>(null), shots = useRef(0);
  // One finger turns the figure (sideways) or, zoomed in, moves the view (up and down); two fingers zoom.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; angle: number; lift: number; axis?: "turn" | "lift" }>(undefined), pinch = useRef<{ spread: number; zoom: number }>(undefined);
  const view = useRef<GalleryView>(undefined as unknown as GalleryView);
  // A style from a file shows once its file is loaded (each figure has its own); until then the model's own clips.
  const styles = stylesOf(id), chosen = styles.find(s => s.id === styleId);
  const style = chosen && (!chosen.file || sets[chosen.file]) ? chosen : styles[0], clips = style?.file ? sets[style.file] : undefined;
  const look = looks[id] ?? FIRST_LOOK;
  const file = combatFile(id), pack = combat && file ? sets[file] : undefined;
  const preview = pack?.clips.find(c => c.name === move);
  useEffect(() => {
    if (!combat || !file || pack || failedFile === file) return;
    let cancelled = false;
    loadClips(file).then(set => {
      if (!cancelled) setSets(all => ({ ...all, [file]: set }));
    }, () => { if (!cancelled) setFailedFile(file); });
    return () => { cancelled = true; };
  }, [combat, file, pack, failedFile]);
  view.current = { preview, id, color: PLAYER_COLORS[color], loop, style: style?.id ?? "", clips, shot: shot?.clip, shotSeq: shots.current, look, angle, dragging: Boolean(drag.current || pinch.current), reduce, zoom, lift, paused, speed };

  useEffect(() => { if (zoom === 1) setLift(0); }, [zoom]);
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
  const lookGroups = live ? figureLooks(id) : [];
  const dress = (group: string, option: string) => setLooks(all => ({ ...all, [id]: { ...all[id], [group]: option } }));
  const playing = shot ? animationName(shot.clip, animations.shots.find(s => s.state === shot.clip)?.clip) : animationName(loop, animations.loops.find(l => l.state === loop)?.clip);
  const available = (clip: string) => live && clip in durations;
  // Another figure or style may not have the running state (own models bring fewer clips): it starts standing.
  const keepLoop = (figure: FigureId, next?: AnimationStyle) => { if (!animationsOf(figure, next).loops.some(l => l.state === view.current.loop)) setLoop("idle"); };
  // The chosen style goes along to the next figure; its file for that figure loads now (the button says "lädt …").
  const show = (figure: FigureId) => {
    const next = stylesOf(figure).find(s => s.id === styleId), waits = Boolean(next?.file && !sets[next.file]);
    if (!combatFile(figure)) setCombat(false);
    setId(figure); setFigureLoad(undefined); keepLoop(figure, next && !waits ? next : stylesOf(figure)[0]);
    if (next && waits) chooseStyle(next);
  };
  // The last tapped figure wins, as with styles.
  const pick = (figure: FigureId) => {
    wantedFigure.current = figure;
    if (!isLabFigure(figure) || mode === "flat" || labReady.includes(figure)) { show(figure); return; }
    setFigureLoad({ id: figure, failed: false });
    loadCharacterKit([figure], { lab: true }).then(() => {
      setLabReady(ready => [...ready, figure]);
      if (wantedFigure.current === figure) show(figure);
    }, () => { if (wantedFigure.current === figure) setFigureLoad({ id: figure, failed: true }); });
  };
  // The last tapped style wins; one that finishes loading later only fills the cache.
  const chooseStyle = (next: AnimationStyle) => {
    wantedStyle.current = next.id;
    const apply = () => { setStyleId(next.id); setStyleLoad(undefined); keepLoop(view.current.id, next); };
    const file = next.file;
    if (!file || sets[file]) { apply(); return; }
    setStyleLoad({ id: next.id, failed: false });
    loadAnimationStyle({ ...next, file }).then(set => {
      setSets(all => ({ ...all, [file]: set }));
      if (wantedStyle.current === next.id) apply();
    }, () => { if (wantedStyle.current === next.id) setStyleLoad({ id: next.id, failed: true }); });
  };
  const spread = () => { const [a, b] = [...pointers.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) { drag.current = undefined; pinch.current = { spread: Math.max(1, spread()), zoom }; }
    else if (pointers.current.size === 1) drag.current = { x: event.clientX, y: event.clientY, angle, lift };
  };
  const slide = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch.current) { if (pointers.current.size === 2) setZoom(clampZoom(pinch.current.zoom * spread() / pinch.current.spread)); return; }
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x, dy = event.clientY - d.y;
    d.axis ??= Math.hypot(dx, dy) < 6 ? undefined : zoom > 1 && Math.abs(dy) > Math.abs(dx) ? "lift" : "turn";
    if (d.axis === "turn") setAngle(d.angle + dx * .012);
    // The stage shows about 2.7 m of height without zoom: the view follows the finger.
    if (d.axis === "lift") setLift(Math.min(.4, Math.max(-1.4, d.lift + dy * 2.7 / (zoom * Math.max(1, event.currentTarget.clientHeight)))));
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = undefined;
    if (!pointers.current.size) drag.current = undefined;
  };

  return <main className="page iw-menu figure-gallery" data-mode={mode}>
    <IslandWorld/>
    <ScreenHeader title="Figurengalerie" onBack={onBack}/>
    <div className="figure-gallery__layout">
      <section className="figure-stage" aria-label="Bühne">
        <div className="figure-stage__canvas" ref={host} role="img" aria-label={`3D-Ansicht: ${name}`} hidden={mode === "flat"}
          onPointerDown={grab} onPointerMove={slide} onPointerUp={release} onPointerCancel={release} onWheel={event => setZoom(z => clampZoom(z * Math.exp(-event.deltaY * .002)))}/>
        {mode === "flat" && <img className="figure-stage__portrait" src={portraitOf(id)} alt={name}/>}
        <p className="figure-stage__now" role="status"><strong>{name}</strong><span>{mode === "loading" ? "Figuren werden geladen …" : mode === "flat" ? "3D-Ansicht auf diesem Gerät nicht verfügbar"
          : figureLoad ? figureLoad.failed ? `${nameOf(figureLoad.id)} ließ sich nicht laden. Verbindung prüfen und erneut tippen.` : `${nameOf(figureLoad.id)} wird geladen …`
          : preview ? combatNames[move] : style ? `${playing}, Stil ${style.name}` : playing}</span></p>
        <div className="figure-stage__tools">
          <button className="figure-tool" disabled={!live} aria-pressed={paused} onClick={() => setPaused(p => !p)}>{paused ? "Weiter" : "Pause"}</button>
          <div className="figure-tempo" role="group" aria-label="Tempo">
            {SPEEDS.map(s => <button key={s.value} className="figure-tool" disabled={!live} aria-label={s.label} aria-pressed={speed === s.value} onClick={() => setSpeed(s.value)}>{s.text}</button>)}
          </div>
        </div>
        <button className="figure-tool figure-stage__turn" disabled={!live} onClick={() => setAngle(a => a + Math.PI / 2)}>Drehen</button>
        <div className="figure-zoom" role="group" aria-label="Zoom">
          <button className="figure-tool" disabled={!live || zoom >= ZOOM_MAX} aria-label="Heranzoomen" onClick={() => setZoom(z => clampZoom(z * ZOOM_STEP))}>+</button>
          <button className="figure-tool" disabled={!live || zoom <= 1} aria-label="Herauszoomen" onClick={() => setZoom(z => clampZoom(z / ZOOM_STEP))}>−</button>
        </div>
      </section>

      <div className="figure-strip" role="group" aria-label="Figur wählen">
        {groups.map(group => <div key={group.name} className="figure-strip__group" role="group" aria-label={group.name}>
          {group.ids.map(figure => <button key={figure} className="figure-pick" aria-pressed={figure === id} aria-busy={figureLoad?.id === figure && !figureLoad.failed} onClick={() => pick(figure)}>
            <img src={portraitOf(figure)} alt="" width="52" height="56" draggable={false}/><span>{nameOf(figure)}</span>
          </button>)}
        </div>)}
      </div>

      <div className="figure-gallery__panels">

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Animationen</h2>
          {file && <div className="figure-styles figure-styles--mode" role="group" aria-label="Animationsauswahl">
            <button className="figure-style" disabled={!live} aria-pressed={!combat} onClick={() => setCombat(false)}>Spiel</button>
            <button className="figure-style" disabled={!live} aria-pressed={combat} onClick={() => { setFailedFile(undefined); setCombat(true); }}>Kampf</button>
          </div>}
          {(file || id === "lab_mili") && <button className="figure-style combat-pilot-open" disabled={!live} onClick={() => onPilot(id)}>Kampf-Pilot öffnen<small>{file ? "Neue Kampfanimationen in 5 Stufen, mit Vergleich" : "Eigene Haltung und Schläge"}</small></button>}
          {combat ? <>
            {failedFile === file ? <p className="figure-style__note" role="alert">Laden fehlgeschlagen. Tippe erneut auf Kampf.</p>
              : !pack ? <p className="figure-style__note" role="status">Kampfanimationen laden …</p>
              : <>
                <p className="iw-card__lead">Vorschau in Dauerschleife. Mit ¼× siehst du jede Bewegung in Zeitlupe.</p>
                {Object.entries(combatGroups).map(([title, moves]) => <div className="figure-combat" key={title}>
                  <h3>{title}</h3>
                  <ul className="figure-clips">
                    {Object.entries(moves).map(([key, label]) => {
                      const clip = pack.clips.find(c => c.name === key);
                      return <li key={key}><button className="figure-clip" disabled={!live || !clip} aria-pressed={move === key} onClick={() => setMove(key)}>
                        <strong>{label}</strong><code>{key}</code><small>{clip && seconds(clip.duration)}</small>
                      </button></li>;
                    })}
                  </ul>
                </div>)}
              </>}
          </> : <>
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
          </>}
        </section>

        {lookGroups.length > 0 && <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Aussehen</h2>
          {lookGroups.map(group => {
            const chosen = group.options.find(o => o.id === look[group.id]) ?? group.options[0], swatches = group.options.every(o => o.swatch);
            return <div key={group.id} className="figure-look">
              <h3>{group.name}{swatches && <> <small>{chosen.name}</small></>}</h3>
              <div className={swatches ? "figure-colors figure-colors--looks" : "figure-styles"} role="group" aria-label={group.name}>
                {group.options.map(option => swatches
                  ? <button key={option.id} className="figure-color" aria-label={option.name} aria-pressed={option.id === chosen.id} onClick={() => dress(group.id, option.id)}
                    style={{ "--swatch": option.swatch } as CSSProperties}/>
                  : <button key={option.id} className="figure-style" aria-pressed={option.id === chosen.id} onClick={() => dress(group.id, option.id)}>{option.name}</button>)}
              </div>
            </div>;
          })}
        </section>}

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
