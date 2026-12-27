import { GAMES, getGame, isMinigameMode, isPartyMode, RACE_KINDS } from "../shared/games";
import type { PlayableMiniId } from "../shared/minigameCatalog";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameId, GuestProfile, RoomState } from "../shared/types";
import { displayName, loadGuestProfile, loadProfile, saveProfile } from "./lib/profile";
import { accountProfile, accountRequest } from "./lib/account";
import { canDevelop, type Account } from "../shared/accounts";
import { GuestPair, HostInvite } from "./nearby/Pairing";
import { joinedSocket, socket, useTableTransport } from "./lib/socket";
import { clearActiveSession, loadActiveSession, loadLastHost, storeActiveSession, type ActiveSession } from "./lib/roomSession";
import { HomeScreen } from "./screens/HomeScreen";
import { IslandWorld } from "./components/IslandWorld";
import type { LocalSection } from "./screens/LocalSetupScreen";
import { PARTY_ONLINE_SAVE, readPartySave, type PartySavedSession } from "./lib/partySave";
import { lazyView, whenSettled } from "./lib/lazyView";
import { SittingOutScreen } from "./screens/SittingOutScreen";
import { playMenuClick, setSoundEnabled } from "./matches/sfx";
import { GameIntro } from "./components/GameIntro";
import {savedCharacter,type CharacterId} from "../shared/characters";
import { isReleasedUnityGame, type UnityGameId } from "./unityGames";
import { useBackStep } from "./lib/backNavigation";
import { clearInviteAddress, invitedRoom } from "./lib/invite";
import { rememberLastGame } from "./lib/lastGame";
import { useWakeLock } from "./lib/wakeLock";
import { LeaveGameDialog } from "./components/LeaveGameDialog";

/** Stands in while a menu loads; the island behind it stays. */
const menuLoading=<main className="page iw-menu"><IslandWorld /><p className="iw-note" role="status">Wird geladen …</p></main>;
const gameLoading=(id:GameId)=><p className="iw-note" role="status">{getGame(id).name} wird geladen …</p>;
// Everything behind the start screen loads on its own; `preload` (below) fetches it before it is needed.
const LocalSetupScreen=lazyView(()=>import("./screens/LocalSetupScreen").then(m=>m.LocalSetupScreen),menuLoading);
const AccountDialog=lazyView(()=>import("./components/AccountDialog").then(m=>m.AccountDialog));
const OnlineEntryScreen=lazyView(()=>import("./screens/OnlineEntryScreen").then(m=>m.OnlineEntryScreen),menuLoading);
const RoomEntryForm=lazyView(()=>import("./screens/OnlineEntryScreen").then(m=>m.RoomEntryForm),menuLoading);
const RoomScreen=lazyView(()=>import("./screens/RoomScreen").then(m=>m.RoomScreen),menuLoading);
const RichsUniverseScreen=lazyView(()=>import("./richs-universe/RichsUniverseScreen").then(m=>m.RichsUniverseScreen),menuLoading);
const QwixxGameScreen=lazyView(()=>import("./screens/QwixxGameScreen").then(m=>m.QwixxGameScreen),gameLoading("qwixx"));
const DurakGameScreen=lazyView(()=>import("./screens/DurakGameScreen").then(m=>m.DurakGameScreen),gameLoading("durak"));
const KribbelnGameScreen=lazyView(()=>import("./screens/KribbelnGameScreen").then(m=>m.KribbelnGameScreen),gameLoading("kribbeln"));
const PartyGameScreen=lazyView(()=>import("./screens/PartyGameScreen").then(m=>m.PartyGameScreen),({initialRoom})=>gameLoading(initialRoom.config.gameId));
const MENU_VIEWS=[LocalSetupScreen,OnlineEntryScreen,RoomEntryForm,AccountDialog,RoomScreen,RichsUniverseScreen],GAME_VIEWS=[QwixxGameScreen,DurakGameScreen,KribbelnGameScreen,PartyGameScreen];
const PracticeWorldScreen=lazy(()=>import("./screens/PracticeWorldScreen").then(m=>({default:m.PracticeWorldScreen})));
const FightTrainingScreen=lazy(()=>import("./screens/FightTrainingScreen").then(m=>({default:m.FightTrainingScreen})));
const UnityGameScreen=lazy(()=>import("./screens/UnityGameScreen").then(m=>({default:m.UnityGameScreen})));
const FigureGalleryScreen=lazy(()=>import("./screens/FigureGalleryScreen").then(m=>({default:m.FigureGalleryScreen})));
// Das Reihen Spiel uses the Burgfeld and styles of its Rich’s Universe experiment; both load only with the game.
const ReihenSpielGameScreen=lazyView(()=>Promise.all([import("./screens/ReihenSpielGameScreen"),
  import("./richs-universe/experiments/das-reihen-spiel/dasReihenSpiel.css"),import("./styles/reihenSpielOnline.css")]).then(([m])=>m.ReihenSpielGameScreen),gameLoading("reihen-spiel"));
// Die Fünf Wege likewise keeps the look of its experiment (Feldkarte, feldkarte.css).
const FuenfWegeGameScreen=lazyView(()=>Promise.all([import("./screens/FuenfWegeGameScreen"),
  import("./richs-universe/experiments/die-fuenf-wege/feldkarte.css"),import("./styles/fuenfWegeOnline.css")]).then(([m])=>m.FuenfWegeGameScreen),gameLoading("fuenf-wege"));
const RaceGameScreen=lazyView(()=>Promise.all([import("./screens/RaceGameScreen"),import("./styles/unityGame.css"),import("./styles/race.css")]).then(([m])=>m.RaceGameScreen),({initialRoom})=>gameLoading(initialRoom.config.gameId));
const BluffGameScreen=lazyView(()=>Promise.all([import("./screens/BluffGameScreen"),import("./styles/bluff.css")]).then(([m])=>m.BluffGameScreen),gameLoading("bluff"));
const QuizGameScreen=lazyView(()=>Promise.all([import("./screens/QuizGameScreen"),import("./styles/quiz.css")]).then(([m])=>m.QuizGameScreen),gameLoading("quiz"));
/** Views that take over the room's messages once they are on screen; until then the app does. */
const ROOM_VIEWS=[RoomScreen,QwixxGameScreen,DurakGameScreen,KribbelnGameScreen,ReihenSpielGameScreen,FuenfWegeGameScreen,QuizGameScreen,BluffGameScreen,RaceGameScreen,PartyGameScreen];
const viewListens=()=>ROOM_VIEWS.some(view=>view.open.current);

type View = "practice-world" | "fight-training" | "unity" | "figure-gallery" | "home" | "local-setup" | "online-entry" | "host" | "join" | "test" | "room" | "game-local" | "game-online" | "richs-universe";


export default function App() {
  const [profile, setProfile] = useState<GuestProfile>(() => loadProfile());
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const [account, setAccount] = useState<Account>();
  const accountRevision = useRef(0);
  const [accountError, setAccountError] = useState("");
  /** Room code of the invitation link the app was opened with; the join form stands open for it. */
  const [invite, setInvite] = useState(() => { const code = invitedRoom(); return code === loadActiveSession(profile.id)?.code ? undefined : code; });
  /** The own room when an invitation leads to another one: rejoined only on request. */
  const [otherSession, setOtherSession] = useState(() => invite ? loadActiveSession(profile.id) : undefined);
  const [session, setSession] = useState(() => invite ? undefined : loadActiveSession(profile.id));
  const [reconnecting, setReconnecting] = useState(Boolean(session));
  const [needsPairing, setNeedsPairing] = useState(session?.nearby?.role === "guest");
  const lobbyRequest = useRef(0);
  const [view, setView] = useState<View>(invite ? "join" : "home");
  const viewRef = useRef(view);
  viewRef.current = view;
  const inviteRef = useRef(invite);
  inviteRef.current = invite;
  useEffect(clearInviteAddress, []);
  const [showProfile, setShowProfile] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [room, setRoom] = useState<RoomState>();
  const roomReceivedAt = useMemo(() => Date.now(), [room]);
  const [localNames, setLocalNames] = useState<string[]>([]);
  const [localCharacters,setLocalCharacters]=useState<CharacterId[]>([]);
  const [localGameId, setLocalGameId] = useState<GameId>("qwixx");
  const [testGameId, setTestGameId] = useState<GameId>("party");
  const [testMiniId, setTestMiniId] = useState<PlayableMiniId>();
  const [unityGame, setUnityGame] = useState<UnityGameId>("parcours");
  /** Developer test: the next Roll It Up! test match uses the Unity board. */
  const [unityBoard, setUnityBoard] = useState(false);
  const [localDurakCheatMode, setLocalDurakCheatMode] = useState(false);
  const [playIntro, setPlayIntro] = useState(false);
  const [resumeError,setResumeError]=useState("");
  const [canResumeParty,setCanResumeParty]=useState(false);
  const [lobbyError,setLobbyError]=useState("");
  const [leaveAsk,setLeaveAsk]=useState(false);
  /** Which list „Lokal spielen“ shows; kept when returning from a Unity game. */
  const [localSection,setLocalSection]=useState<LocalSection>("games");

  function acceptAccount(accepted?: Account) {
    accountRevision.current++;
    // A saved figure that no longer exists would make the server refuse every later change of the settings.
    const next = accepted && { ...accepted, settings: { ...accepted.settings, characterId: savedCharacter(accepted.settings.characterId) } };
    const current = profileRef.current;
    if (next && !current.id.startsWith("acct_")) saveProfile(current);
    const nextProfile = next ? accountProfile(next) : loadGuestProfile();
    saveProfile(nextProfile); setProfile(nextProfile); profileRef.current = nextProfile;
    setAccount(next); setAccountError("");
    if (next) setSoundEnabled(next.settings.sound, false);
    if (nextProfile.id !== current.id) { socket.disconnect(); openSavedSession(loadActiveSession(nextProfile.id)); }
    if (!canDevelop(next?.role) && (viewRef.current === "practice-world" || viewRef.current === "fight-training")) setView("local-setup");
    if (!canDevelop(next?.role) && viewRef.current === "figure-gallery") setView("home");
  }
  useEffect(() => {
    let active = true;
    // Also for the join form of an invitation, which skips the start screen.
    const outside = () => viewRef.current === "home" || (viewRef.current === "join" && inviteRef.current !== undefined);
    const refresh = () => {
      if (!outside()) return;
      const revision = accountRevision.current;
      void accountRequest<{ account: Account | null }>("/me").then(result => {
        if (active && outside() && revision === accountRevision.current) acceptAccount(result.account ?? undefined);
      }).catch(() => { /* Public and local games remain usable without the account server. */ });
    };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("online", refresh); window.removeEventListener("focus", refresh); };
  }, []);
  useEffect(() => {
    const update = (event: Event) => {
      const { on, sync } = (event as CustomEvent<{ on: boolean; sync: boolean }>).detail;
      if (!account || !sync) return;
      const revision = accountRevision.current;
      void accountRequest<{ account: Account }>("/settings", "PUT", { ...account.settings, sound: on })
        .then(result => { if (revision === accountRevision.current) setAccount(result.account); })
        .catch(error => { if (revision === accountRevision.current) setAccountError(error.message); });
    };
    window.addEventListener("gsg:sound", update);
    return () => window.removeEventListener("gsg:sound", update);
  }, [account]);

  /** Rejoins the saved room, unless an invitation to another room is open. */
  function openSavedSession(saved?: ActiveSession) {
    if (inviteRef.current && saved?.code !== inviteRef.current) return setOtherSession(saved);
    setInvite(undefined);
    setSession(saved);
  }
  /** Back from creating, joining or a game against bots. An invitation declined there leads back to the own room. */
  function closeEntry() {
    socket.disconnect();
    setInvite(undefined);
    setOtherSession(undefined);
    if (otherSession) { setReconnecting(true); setSession(otherSession); setView("home"); }
    else setView(view === "test" ? "local-setup" : "online-entry");
  }

  async function openPractice() {
    const revision = accountRevision.current;
    try {
      await accountRequest("/developer");
      if (revision === accountRevision.current && viewRef.current === "local-setup") { setAccountError(""); setView("practice-world"); }
    }
    catch (error) { setAccountError(error instanceof Error ? error.message : "Zugriff nicht möglich."); }
  }

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      socket.disconnect();
    };
  }, []);

  const openOnlineGame = useCallback((nextRoom: RoomState, intro = true) => {
    rememberLastGame(nextRoom);
    setRoom(nextRoom);
    setPlayIntro(intro);
    setView("game-online");
  }, []);

  // First the menus one tap away, then the games, as soon as someone heads for one.
  const outsideMenus = view === "home";
  useEffect(() => whenSettled(() => { for (const part of outsideMenus ? MENU_VIEWS : [...MENU_VIEWS, ...GAME_VIEWS]) part.preload(); }), [outsideMenus]);

  useEffect(()=>{
    const closed=({code,reason}:{code:string;reason?:string})=>{
      if(session?.code===code){clearActiveSession(session,true);setSession(undefined);}
      if(readPartySave<PartySavedSession>(PARTY_ONLINE_SAVE)?.code===code){localStorage.removeItem(PARTY_ONLINE_SAVE);setCanResumeParty(false);}
      // The host ended the party from the lobby: everyone returns to the start menu.
      if(reason==="closed"&&room?.code===code){
        joinedSocket.current=undefined;socket.disconnect();setRoom(undefined);setView("home");
        setResumeError(room.hostId===profile.id?"":"Der Host hat die Party beendet.");
      }
    };
    socket.on("party:closed",closed);return()=>{socket.off("party:closed",closed);};
  },[session,room?.code,room?.hostId,profile.id]);
  useEffect(()=>{
    if(view!=="game-online"&&view!=="room")return;
    const follow=(next:RoomState)=>{
      if(next.code!==room?.code)return;
      // Another player returned to the lobby: follow them.
      if(view==="game-online"&&next.phase==="lobby"){setRoom(next);setView("room");}
      // Neither the waiting screen nor a view that is still loading listens itself.
      else if(!viewListens()||next.sittingOut?.includes(profile.id)&&view==="game-online")setRoom(next);
    };
    const start=(next:RoomState)=>{if(view==="room"&&!viewListens()&&next.code===room?.code)openOnlineGame(next);};
    socket.on("room:updated",follow);socket.on("game:started",start);
    return()=>{socket.off("room:updated",follow);socket.off("game:started",start);};
  },[view,room?.code,profile.id,openOnlineGame]);
  useEffect(()=>{
    if(view!=="home" || session)return;let cancelled=false;setCanResumeParty(false);
    const check=()=>{
      const saved=readPartySave<PartySavedSession>(PARTY_ONLINE_SAVE);if(!saved?.partyToken||!online){setCanResumeParty(false);return;}
      useTableTransport();socket.connect();socket.timeout(8000).emit("party:session-status",{...saved,playerId:profile.id},(err:Error|null,response:{ok:boolean;data?:{available:boolean}})=>{
        if(cancelled)return;const available=!err&&response?.ok&&response.data?.available===true;setCanResumeParty(available);
        if(!err&&response?.ok&&!available&&readPartySave<PartySavedSession>(PARTY_ONLINE_SAVE)?.code===saved.code)localStorage.removeItem(PARTY_ONLINE_SAVE);
      });
    };
    check();window.addEventListener("focus",check);window.addEventListener("online",check);
    return()=>{cancelled=true;window.removeEventListener("focus",check);window.removeEventListener("online",check);};
  },[view,profile.id,online,session]);

  useEffect(()=>{if(view!=="game-online")setLobbyError("");},[view]);

  function keepSession(next: RoomState) {
    const token = next.sessionToken ?? next.partyToken;
    if (!token) return;
    const saved: ActiveSession = { code: next.code, playerId: profile.id, sessionToken: token, nearby: socket.tableRoute };
    storeActiveSession(saved);
    joinedSocket.current = socket.id;
    setSession(saved);
    setReconnecting(false);
  }

  useEffect(() => {
    if (!session) return;
    useTableTransport(session.nearby);
    let active = true;
    let inFlight: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      joinedSocket.current = undefined;
      inFlight = undefined;
      setReconnecting(true);
      setNeedsPairing(true);
      clearTimeout(timer);
      timer = setTimeout(wake, 1500);
    };
    function rejoin() {
      const id = socket.id;
      if (!id || !socket.connected || inFlight === id || joinedSocket.current === id) return;
      inFlight = id;
      setReconnecting(true);
      socket.timeout(8000).emit("room:join", { ...session, resumeOnly: true },
        (err: Error | null, response?: { ok: boolean; retryable?: boolean; data?: RoomState; error?: string }) => {
          if (!active || id !== socket.id) return;
          inFlight = undefined;
          if (err || response?.retryable) {
            clearTimeout(timer);
            timer = setTimeout(rejoin, 1500);
            return;
          }
          if (response?.ok && response.data) {
            joinedSocket.current = id;
            setRoom(response.data);
            setPlayIntro(false);
            setView(response.data.phase === "playing" ? "game-online" : "room");
          } else {
            clearActiveSession(session,true);
            setSession(undefined);
            setRoom(undefined);
            setView("home");
            setResumeError(response?.error ?? "Der Raum ist geschlossen.");
          }
          setReconnecting(false);
        });
    }
    const waiting = (paused:boolean) => {
      if (!active) return;
      if (paused) { lost(); setNeedsPairing(false); }
      else rejoin(); // Refresh the view that was unmounted during the host pause.
    };
    const wake = () => { if (socket.connected) rejoin(); else socket.connect(); };
    socket.on("host:waiting", waiting);
    socket.on("connect", rejoin);
    socket.on("disconnect", lost);
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);
    // Socket.IO retries network errors. Middleware refusals need an explicit retry.
    const unavailable = () => { clearTimeout(timer); timer = setTimeout(wake, 2000); };
    socket.on("connect_error", unavailable);
    wake();
    return () => {
      active = false;
      clearTimeout(timer);
      socket.off("connect", rejoin);
      socket.off("disconnect", lost);
      socket.off("connect_error", unavailable);
      socket.off("host:waiting", waiting);
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
    };
  }, [session]);

  function updateProfile(nextProfile: GuestProfile) {
    if (account) {
      const revision = accountRevision.current;
      void accountRequest<{ account: Account }>("/settings", "PUT", {
        ...account.settings, displayName: nextProfile.username, characterId: nextProfile.characterId
      }).then(result => { if (revision === accountRevision.current) { acceptAccount(result.account); setShowProfile(false); } })
        .catch(error => { if (revision === accountRevision.current) setAccountError(error.message); });
      return;
    }
    saveProfile(nextProfile);
    setProfile(nextProfile);
    setShowProfile(false);
  }

  function leaveOnline(closed=false) {
    lobbyRequest.current++;
    setLobbyError("");
    clearActiveSession(session,closed);
    setSession(undefined);
    joinedSocket.current = undefined;
    socket.disconnect();
    setReconnecting(false);
    setRoom(undefined);
    setView("home");
  }

  // Returning to the lobby never drops the player out of the room. A lost connection or a
  // paused host phone is retried; otherwise the session is rejoined, which shows the end
  // screen again (or the lobby if another player was faster) and keeps the room.
  function backToLobby(attempt=0,request=++lobbyRequest.current) {
    setLobbyError("");
    socket.timeout(8000).emit("room:lobby",(err:Error|null,response?:{ok:boolean;data?:RoomState;error?:string;retryable?:boolean})=>{
      if(request!==lobbyRequest.current)return; // Left the room or asked again meanwhile.
      if(!err&&response?.ok&&response.data){keepSession(response.data);setRoom(response.data);setView("room");return;}
      if((err||response?.retryable)&&attempt<4){window.setTimeout(()=>{if(request===lobbyRequest.current)backToLobby(attempt+1,request);},1500);return;}
      setLobbyError(response?.error&&!response.retryable?`${response.error} Tippe erneut auf „Zurück zur Lobby“.`:"Die Lobby ist gerade nicht erreichbar. Die Verbindung wird wiederhergestellt.");
      if(session){joinedSocket.current=undefined;setSession({...session});}
    });
  }

  function leaveLobby(done:(error?:string)=>void) {
    socket.timeout(8000).emit("room:leave",(err:Error|null,response?:{ok:boolean;error?:string})=>{
      // Without an answer the seat stays reserved for a rejoin, as when the app is closed.
      if(!err&&response&&!response.ok)return done(response.error);
      leaveOnline();
    });
  }

  function closeParty(done:(error?:string)=>void) {
    socket.timeout(8000).emit("room:close",(err:Error|null,response?:{ok:boolean;error?:string})=>{
      if(err||!response?.ok)return done(response?.error??"Die Party konnte nicht beendet werden. Prüfe die Verbindung und versuche es erneut.");
      leaveOnline(true);
    });
  }

  function resumeHost() {
    const saved=loadLastHost(profile.id);
    if(saved){joinedSocket.current=undefined;storeActiveSession(saved);setSession(saved);setReconnecting(true);}
  }

  function resumeParty() {
    setResumeError("");
    const saved=readPartySave<PartySavedSession>(PARTY_ONLINE_SAVE);
    if(!saved?.partyToken)return setResumeError("Keine Online-Sitzung gespeichert.");
    socket.connect();socket.timeout(8000).emit("room:join",{code:saved.code,playerId:profile.id,name:profile.username,partyToken:saved.partyToken},(err:Error|null,response:{ok:boolean;data?:RoomState;error?:string})=>{if(err||!response.ok||!response.data){setCanResumeParty(false);if(!err)localStorage.removeItem(PARTY_ONLINE_SAVE);setResumeError(response?.error??"Der Raum ist nicht erreichbar. Versuche es erneut.");return;}keepSession(response.data);openOnlineGame(response.data, false);});
  }

  const inGame = view === "game-local" || view === "game-online";
  // Keep the screen on in lobbies and games (other players' turns, hosting phone).
  useWakeLock(inGame || view === "room" || view === "practice-world" || view === "fight-training" || view === "unity" || view === "figure-gallery");
  useEffect(() => { if (!inGame) setLeaveAsk(false); }, [inGame]);
  // Android back gesture: the same step as the visible back button; in a game first ask.
  useBackStep(() => {
    if (showProfile) return setShowProfile(false);
    switch (view) {
      case "local-setup": case "online-entry": case "richs-universe": case "figure-gallery": return setView("home");
      case "unity": case "practice-world": case "fight-training": return setView("local-setup");
      case "host": case "join": case "test": return closeEntry();
      case "room": return leaveOnline();
      case "game-local": case "game-online": return setLeaveAsk(true);
    }
  }, view !== "home" || showProfile);
  function leaveGame() {
    setLeaveAsk(false);
    if (view === "game-online") leaveOnline(); else setView("home");
  }

  const sittingOut = Boolean(room?.sittingOut?.includes(profile.id));
  // These games stay in place while the connection returns: rebuilding them would reload the 3D view and cost seconds.
  const staysOpen = view === "game-online" && room && !sittingOut && (isPartyMode(room.config.gameId) || Boolean(RACE_KINDS[room.config.gameId]));
  const connection = session && reconnecting && <section className="page__content party-connection iw-card">
    <h2 className="iw-plank iw-card__title" role="status">Verbindung wird wiederhergestellt …</h2>
    {session.nearby?.role === "guest" && (needsPairing
      ? <GuestPair expectedTable={session.nearby.table} onOffer={()=>{}}/>
      : <p>Die Partie wartet auf das Host-Handy. Dort die App wieder öffnen.</p>)}
    <button className="button button--secondary" onClick={()=>leaveOnline()}>Zum Startmenü</button>
  </section>;
  if (connection && !staysOpen) return <main className="page iw-menu"><IslandWorld />{connection}</main>;

  return (
    <div className="app-shell" onClickCapture={event => {
      const control = event.target instanceof Element ? event.target.closest("button, summary") : null;
      if (!control?.closest(".expedition-home, .iw-menu, .iw-dialog") || control.matches(".menu-sound, :disabled")) return;
      void playMenuClick(control.matches('[data-menu-direction="back"], [aria-expanded="true"], details[open] > summary') ? "back" : "forward");
    }}>
      {view === "home" && (
        <HomeScreen
          profile={profile}
          signedIn={Boolean(account)}
          showVersion={canDevelop(account?.role)}
          online={online}
          onProfile={() => setShowProfile(true)}
          onLocal={() => { setLocalSection("games"); setView("local-setup"); }}
          onOnline={() => {useTableTransport(); setView("online-entry");}}
          onUniverse={() => setView("richs-universe")}
          onGallery={canDevelop(account?.role) ? () => setView("figure-gallery") : undefined}
          onResumeHost={loadLastHost(profile.id)?resumeHost:undefined}
          resumeGameName={GAMES.find(game=>game.id===readPartySave<PartySavedSession>(PARTY_ONLINE_SAVE)?.gameId)?.name??"Inselparty"}
          onResumeOnline={canResumeParty?resumeParty:undefined}
          resumeError={resumeError}
        />
      )}
      {view === "practice-world" && canDevelop(account?.role) && <Suspense fallback={<p role="status">Proberaum wird geladen …</p>}><PracticeWorldScreen characterId={profile.characterId} onExit={()=>setView("local-setup")}/></Suspense>}
      {view === "fight-training" && canDevelop(account?.role) && <Suspense fallback={<p role="status">Kampftraining wird geladen …</p>}><FightTrainingScreen playerId={profile.id} name={displayName(profile)} characterId={profile.characterId} onExit={()=>setView("local-setup")}/></Suspense>}
      {view === "figure-gallery" && canDevelop(account?.role) && <Suspense fallback={<p className="iw-note" role="status">Figurengalerie wird geladen …</p>}><FigureGalleryScreen onBack={()=>setView("home")}/></Suspense>}
      {view === "unity" && (isReleasedUnityGame(unityGame) || canDevelop(account?.role)) && <Suspense fallback={<p role="status">Spiel wird geladen …</p>}><UnityGameScreen game={unityGame} characterId={profile.characterId} developer={canDevelop(account?.role)} onExit={()=>setView("local-setup")}/></Suspense>}
      {view === "local-setup" && (
        <LocalSetupScreen
          section={localSection}
          onSection={setLocalSection}
          onPractice={canDevelop(account?.role) ? openPractice : undefined}
          onFightTraining={canDevelop(account?.role) ? () => setView("fight-training") : undefined}
          online={online}
          onRace={id => { setUnityGame(id); setView("unity"); }}
          onUnity={canDevelop(account?.role) ? id => { setUnityGame(id); setView("unity"); } : undefined}
          onUnityRollItUp={canDevelop(account?.role) ? () => { setUnityBoard(true); setTestGameId("roll-it-up"); setTestMiniId(undefined); setView("test"); } : undefined}
          onTest={(gameId, miniId) => { setUnityBoard(false); setTestGameId(gameId); setTestMiniId(miniId); setView("test"); }}
          onBack={() => setView("home")}
          onStart={(gameId, names, options) => {
            setLocalGameId(gameId);
            setLocalNames(names);
            setLocalCharacters(options?.characters??[]);
            setLocalDurakCheatMode(options?.durakCheatMode ?? false);
            setPlayIntro(true);
            setView("game-local");
          }}
        />
      )}
      {view === "richs-universe" && (
        <RichsUniverseScreen profile={profile} onBack={() => setView("home")} />
      )}
      {view === "online-entry" && (
        <OnlineEntryScreen onBack={() => setView("home")} onSelect={setView} />
      )}
      {(view === "host" || view === "join" || view === "test") && (
        <RoomEntryForm key={view} mode={view} testGameId={testGameId} testMiniId={testMiniId}
          developer={canDevelop(account?.role)} invite={invite} ownRoom={otherSession?.code}
          profile={profile}
          onBack={closeEntry}
          onCharacterChange={id=>updateProfile({...profile,characterId:id})}
          onNameChange={username=>updateProfile({...profile,username})}
          onJoined={(nextRoom) => {
            setInvite(undefined);
            setOtherSession(undefined);
            keepSession(nextRoom);
            setResumeError("");
            setRoom(nextRoom);
            setPlayIntro(false);
            setView(nextRoom.phase==="playing"?"game-online":"room");
          }}
        />
      )}
      {view === "room" && room && (
        <RoomScreen
          profile={profile}
          initialRoom={room}
          onBack={()=>leaveOnline()}
          onLeave={leaveLobby}
          onClose={closeParty}
          onGameStart={openOnlineGame}
        />
      )}
      {view === "game-local" && (
        <GameIntro gameId={localGameId} players={localNames.map((name, index) => ({ id: `local-${index}`, name, characterId:localCharacters[index] }))} enabled={playIntro}>
          {localGameId === "qwixx"
            ? <QwixxGameScreen profile={profile} localNames={localNames} localCharacters={localCharacters} onExit={() => setView("home")} />
            : localGameId === "durak" ? <DurakGameScreen profile={profile} localNames={localNames} localCharacters={localCharacters} cheatMode={localDurakCheatMode} onExit={() => setView("home")} />
            : localGameId === "kribbeln" && <KribbelnGameScreen profile={profile} localNames={localNames} localCharacters={localCharacters} onExit={() => setView("home")} />}
        </GameIntro>
      )}
      {view === "game-online" && room && sittingOut && <SittingOutScreen room={room} onBack={()=>leaveOnline()} onLobby={()=>backToLobby()} />}
      {view === "game-online" && room && !sittingOut && (
        <GameIntro gameId={room.config.gameId} players={room.players.filter(player => player.connected && !room.sittingOut?.includes(player.id))} enabled={playIntro&&!isMinigameMode(room.config.gameId)&&room.config.gameId!=="reihen-spiel"&&room.config.gameId!=="fuenf-wege"&&room.config.gameId!=="quiz"&&room.config.gameId!=="bluff"&&!RACE_KINDS[room.config.gameId]}>
          {room.config.gameId === "qwixx"
            ? <QwixxGameScreen profile={profile} initialRoom={room} onExit={()=>leaveOnline()} onLobby={()=>backToLobby()} />
            : room.config.gameId === "durak" ? <DurakGameScreen profile={profile} initialRoom={room} onExit={()=>leaveOnline()} onLobby={()=>backToLobby()} />
            : room.config.gameId === "kribbeln" ? <KribbelnGameScreen profile={profile} initialRoom={room} onExit={()=>leaveOnline()} onLobby={()=>backToLobby()} />
            : room.config.gameId === "reihen-spiel" ? <ReihenSpielGameScreen profile={profile} initialRoom={room} onExit={()=>setLeaveAsk(true)} onLobby={()=>backToLobby()} />
            : room.config.gameId === "fuenf-wege" ? <FuenfWegeGameScreen profile={profile} initialRoom={room} onExit={()=>setLeaveAsk(true)} onLobby={()=>backToLobby()} />
            : room.config.gameId === "bluff" ? <BluffGameScreen profile={profile} initialRoom={room} onExit={()=>setLeaveAsk(true)} onLobby={()=>backToLobby()} />
            : room.config.gameId === "quiz" ? <QuizGameScreen profile={profile} initialRoom={room} onExit={()=>setLeaveAsk(true)} onLobby={()=>backToLobby()} />
            : RACE_KINDS[room.config.gameId] ? <RaceGameScreen profile={profile} initialRoom={room} connected={!reconnecting} onExit={()=>setLeaveAsk(true)} onLobby={()=>backToLobby()} />
            : isPartyMode(room.config.gameId) && <PartyGameScreen profile={profile} initialRoom={room} receivedAt={roomReceivedAt} onExit={()=>leaveOnline()} onLobby={room.partyTest ? undefined : ()=>backToLobby()} developer={canDevelop(account?.role)} unityBoard={unityBoard && Boolean(room.partyTest) && room.config.gameId === "roll-it-up" && canDevelop(account?.role)}/>}
        </GameIntro>
      )}
      {view==="game-online" && room && !room.partyTest && session?.nearby?.role==="host" && <HostInvite code={room.code}/>}
      {connection && session?.nearby && <div className="iw-menu connection-cover">{connection}</div>}
      {view==="game-online" && lobbyError && <p className="error-message lobby-return-error" role="alert">{lobbyError}</p>}
      {showProfile && (
        <AccountDialog account={account} profile={profile} onAccount={acceptAccount} onGuestSave={updateProfile} onClose={() => setShowProfile(false)} />
      )}
      {accountError && <p className="error-message account-sync-error" role="alert">{accountError}</p>}
      {leaveAsk && inGame && <LeaveGameDialog online={view === "game-online"} onStay={() => setLeaveAsk(false)} onLeave={leaveGame} />}
    </div>
  );
}
