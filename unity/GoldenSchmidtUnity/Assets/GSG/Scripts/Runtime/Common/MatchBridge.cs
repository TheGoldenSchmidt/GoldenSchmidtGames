using System;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace GSG
{
    [Serializable] public class OnlinePlayer { public string id, name, figure; public int slot; public bool bot; }
    /// <summary>`role` "host": this scene simulates for the room (pilot "Unity · Host rechnet"), otherwise it draws. `resume`: last report for a reloaded host. `pad`, `size`, `moveSide`, `opacity`: the phone's fight controls.</summary>
    [Serializable] public class OnlineSetup { public string type, game, view, viewer, role, resume, pad, size, moveSide; public int opacity; public bool reduced, sound, duelV2; public int startIn; public OnlinePlayer[] players;
        /// <summary>Races: the track (index of the fixed ones, otherwise the random one with its number), the luck of this race, who drives the bots, and the times of those who are in the finish (0 = driving).</summary>
        public int track, number, seed; public bool pilot; public float[] times;
        /// <summary>GoldenSchmidts Tricky Tracks: people take turns, „race-turn" says who drives.</summary>
        public bool versus; }
    [Serializable] class OnlineEnvelope { public string type; }
    [Serializable] class OnlineSnapTime { public double time; public bool done; }
    /// <summary>One event of the room (kind, short text, player ids) for sounds, toasts and effects.</summary>
    [Serializable] public class OnlineEvent { public int seq; public double at; public string kind, text; public string[] ids; public OnlineHit hit; }
    /// <summary>Contact of a fighting game (MatchHit): attacker, move, point in field metres, class; empty <c>cls</c> when the event has none.</summary>
    [Serializable] public class OnlineHit { public string by = "", move = "", cls = ""; public float x, y; }
    [Serializable] class OnlineAim { public float x, y; }
    [Serializable] class OnlineTurn { public float delta; }
    [Serializable] class OnlineReady { public string type = "ready"; }
    [Serializable] class OnlineError { public string type = "error"; public string text; }
    [Serializable] class OnlineCam { public string type = "cam"; public float yaw; }
    [Serializable] class OnlinePlaying { public string type = "playing"; }
    [Serializable] class OnlinePanel { public string type = "panel"; public bool open; }
    [Serializable] class OnlineSound { public bool on; }
    [Serializable] class OnlineControls { public string pad, size, moveSide; public int opacity; }
    [Serializable] class OnlineInput { public string type = "input"; public float x, y, ax, ay; public bool ha, hb; }
    [Serializable] class OnlinePress { public string type = "press"; public string kind; }
    [Serializable] class OnlineCommand { public string type = "command"; public int value; }

    /// <summary>A game scene that draws the room's match (<c>?spiel=online</c>).</summary>
    /// <summary>Pilot "Unity · Host rechnet": the simulating scene gets everyone's inputs from the room.</summary>
    public interface IOnlineInputs
    {
        void OnInputs(string json);
    }

    /// <summary>A race of the room: every phone drives itself (<c>race</c>, <c>race-go</c>, <c>race-pilot</c>, <c>race-turn</c>).</summary>
    public interface IOnlineRace
    {
        void OnRace(string type, string json);
    }

    public interface IOnlineMatch
    {
        void OnSnapshot(string json);
        /// <summary>Own aim as a field direction (x right, y down), zero when not aiming.</summary>
        void OnAim(Vector2 aim);
        /// <summary>Camera turn by hand (radians) from the app's swipe area.</summary>
        void OnTurn(float delta);
    }

    /// <summary>
    /// The GameObject "Bridge" for Unity as the rendering of a room's match: the app's room authority
    /// computes with the rules from shared/, Unity draws its snapshots. "setup" loads the game scene,
    /// "snap" carries the newest snapshot, "aim"/"turn" the own aim and camera turns, "idle" parks the
    /// hidden build between rounds, "controls" the fight controls chosen in the app's menu, "debug" the
    /// fight training's hit view (<see cref="HitView"/>). Back to the app:
    /// "ready" once, "cam" with the chase camera heading, "panel" when a list covers the screen.
    /// </summary>
    public class MatchBridge : MonoBehaviour
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void GSG_BridgeStart();
        [DllImport("__Internal")] static extern void GSG_Post(string json);
#else
        static void GSG_BridgeStart() { }
        static void GSG_Post(string json) { if (Hud.DebugInput) Debug.Log("[GSG] → App: " + json); }
#endif

        public static OnlineSetup Setup { get; private set; }
        public static bool Online => Setup != null;
        static IOnlineMatch game;
        static IOnlineRace race;
        static MatchBridge instance;
        string pending;
        static readonly OnlineInput lastInput = new();
        static float lastInputAt = -1f;

        // Playout buffer: snapshots arrive unevenly over Wi-Fi; drawing them at the room's own pace keeps
        // the interpolation smooth. Each snapshot is held until local time reaches its room time plus the
        // fastest arrival seen lately plus a delay that covers the recent arrival spread (at most MaxDelay).
        // Not for scenes that predict the own figure (Floor is Lava, Super Schulterkampf, Golden Kombat): they need every snapshot at once.
        const double MaxDelay = 90.0, Window = 2500.0;
        static readonly System.Collections.Generic.HashSet<string> Unbuffered = new() { "lava", "schulterkampf", "goldenkombat" };
        readonly System.Collections.Generic.Queue<(double due, string json)> queue = new();
        readonly System.Collections.Generic.List<(double at, double offset)> arrivals = new();
        double lastSnapTime = double.NegativeInfinity, delay;
        /// <summary>Current extra delay of the playout buffer in ms (0 without buffering).</summary>
        public static double PlayoutDelay => instance ? instance.delay : 0.0;
        static double Now => Time.realtimeSinceStartupAsDouble * 1000.0;

        public static void Create()
        {
            if (instance) return;
            var go = new GameObject("Bridge");
            instance = go.AddComponent<MatchBridge>();
            DontDestroyOnLoad(go);
        }

        void Start()
        {
            Application.targetFrameRate = 30;
            GSG_BridgeStart();
            GSG_Post(JsonUtility.ToJson(new OnlineReady()));
        }

        /// <summary>Called from JavaScript with one JSON message.</summary>
        public void OnMessage(string json)
        {
            var type = JsonUtility.FromJson<OnlineEnvelope>(json)?.type;
            switch (type)
            {
                case "setup":
                    var setup = JsonUtility.FromJson<OnlineSetup>(json);
                    if (setup?.players == null || setup.players.Length == 0 || !GameSwitch.Scenes.TryGetValue(setup.game ?? "", out var scene) || !Application.CanStreamedLevelBeLoaded(scene))
                    {
                        GSG_Post(JsonUtility.ToJson(new OnlineError { text = "Unbekanntes Spiel: " + setup?.game }));
                        return;
                    }
                    Setup = setup;
                    game = null; race = null;
                    pending = null;
                    ResetBuffer();
                    Fx.Reduced = setup.reduced || AppLink.ReducedMotion;
                    // Unity plays the match sounds (the app stays quiet); no music, like the app's matches.
                    Sfx.SfxOn = setup.sound;
                    Sfx.MusicOn = false;
                    FightControls.Set(setup.pad, setup.size, setup.moveSide, setup.opacity);
                    Application.targetFrameRate = AppLink.FrameRate;
                    LabFigures.Game = scene;
                    SceneManager.LoadScene(scene);
                    break;
                case "race": case "race-go": case "race-pilot": case "race-turn":
                    race?.OnRace(type, json);
                    break;
                case "snap":
                    Buffer(json);
                    break;
                case "inputs":
                    (game as IOnlineInputs)?.OnInputs(json);
                    break;
                case "aim":
                    var aim = JsonUtility.FromJson<OnlineAim>(json);
                    game?.OnAim(new Vector2(aim.x, aim.y));
                    break;
                case "turn":
                    game?.OnTurn(JsonUtility.FromJson<OnlineTurn>(json).delta);
                    break;
                case "sound":
                    Sfx.SfxOn = JsonUtility.FromJson<OnlineSound>(json).on;
                    if (Sfx.Instance) Sfx.Instance.ApplyGain();
                    break;
                case "controls":
                    var controls = JsonUtility.FromJson<OnlineControls>(json);
                    FightControls.Set(controls.pad, controls.size, controls.moveSide, controls.opacity);
                    break;
                case "debug":
                    (game as IOnlineHitView)?.OnHitView(JsonUtility.FromJson<OnlineHitView>(json));
                    break;
                case "idle":
                    game = null; race = null;
                    pending = null;
                    ResetBuffer();
                    Application.targetFrameRate = 4;
                    break;
            }
        }

        void Deliver(string json) { if (game != null) game.OnSnapshot(json); else pending = json; }

        void ResetBuffer() { queue.Clear(); arrivals.Clear(); lastSnapTime = double.NegativeInfinity; delay = 0.0; }

        void Buffer(string json)
        {
            var stamp = JsonUtility.FromJson<OnlineSnapTime>(json);
            // Not buffered: no scene yet, predicting scenes, the host's own pilot, and the last snapshot.
            if (game == null || Setup == null || Unbuffered.Contains(Setup.game) || Host || stamp == null || stamp.done)
            {
                while (queue.Count > 0) Deliver(queue.Dequeue().json);
                Deliver(json);
                return;
            }
            double now = Now;
            // A jump back (new round on the room's clock) starts the measurement over.
            if (stamp.time < lastSnapTime - 1000.0) { while (queue.Count > 0) Deliver(queue.Dequeue().json); arrivals.Clear(); }
            lastSnapTime = stamp.time;
            arrivals.Add((now, now - stamp.time));
            arrivals.RemoveAll(a => now - a.at > Window);
            double fastest = double.PositiveInfinity;
            foreach (var a in arrivals) fastest = Math.Min(fastest, a.offset);
            // Spread: 90th percentile of how much later than the fastest the snapshots arrived.
            var late = new System.Collections.Generic.List<double>(arrivals.Count);
            foreach (var a in arrivals) late.Add(a.offset - fastest);
            late.Sort();
            double spread = late.Count >= 5 ? Math.Min(MaxDelay, late[(int)(late.Count * 0.9)]) : 0.0;
            // Grows at once, shrinks slowly (no visible speed-up after a single hiccup).
            delay = spread > delay ? spread : delay + (spread - delay) * 0.05;
            queue.Enqueue((stamp.time + fastest + delay, json));
            Release(now);
        }

        void Release(double now)
        {
            while (queue.Count > 0 && (queue.Peek().due <= now || queue.Count > 6)) Deliver(queue.Dequeue().json);
        }

        void Update() { if (queue.Count > 0) Release(Now); }

        /// <summary>A game scene is ready: it gets the newest snapshot that arrived while it loaded.</summary>
        public static void Register(IOnlineMatch match)
        {
            game = match;
            lastInputAt = -1f;
            // From now on Unity's own HUD takes the touches; the app hides its controls.
            GSG_Post(JsonUtility.ToJson(new OnlinePlaying()));
            if (instance && instance.pending != null) { var json = instance.pending; instance.pending = null; match.OnSnapshot(json); }
        }

        /// <summary>A race is built and waits for the start.</summary>
        public static void Register(IOnlineRace scene)
        {
            race = scene;
            GSG_Post(JsonUtility.ToJson(new OnlinePlaying()));
        }

        /// <summary>
        /// Held input for the room (field directions: x right, y down; aim zero when not aiming). Sent on change,
        /// at most every 33 ms; the app repeats it every 100 ms so the authority keeps it alive.
        /// </summary>
        public static void Input(float x, float y, float ax, float ay, bool ha = false, bool hb = false, bool now = false)
        {
            x = Mathf.Round(x * 100f) / 100f; y = Mathf.Round(y * 100f) / 100f;
            ax = Mathf.Round(ax * 100f) / 100f; ay = Mathf.Round(ay * 100f) / 100f;
            bool same = lastInput.x == x && lastInput.y == y && lastInput.ax == ax && lastInput.ay == ay && lastInput.ha == ha && lastInput.hb == hb;
            if (same || (!now && Time.unscaledTime - lastInputAt < 0.033f)) return;
            lastInput.x = x; lastInput.y = y; lastInput.ax = ax; lastInput.ay = ay; lastInput.ha = ha; lastInput.hb = hb;
            lastInputAt = Time.unscaledTime;
            GSG_Post(JsonUtility.ToJson(lastInput));
        }

        /// <summary>A tap of button "a" or "b" at this moment (counted by the room like the app's buttons).</summary>
        public static void Press(string kind) => GSG_Post(JsonUtility.ToJson(new OnlinePress { kind = kind }));

        /// <summary>A game command (e.g. Floor is Lava's dive = 1), like the app's own command buttons.</summary>
        public static void Command(int value) => GSG_Post(JsonUtility.ToJson(new OnlineCommand { value = value }));

        /// <summary>Heading of the chase camera (0 = up on the overview), so the app keeps the stick relative to it.</summary>
        public static void Camera(float yaw) => GSG_Post(JsonUtility.ToJson(new OnlineCam { yaw = yaw }));

        /// <summary>A list of the own HUD covers the screen (or closed again): the app hides what it lays over Unity.</summary>
        public static void Panel(bool open) => GSG_Post(JsonUtility.ToJson(new OnlinePanel { open = open }));

        /// <summary>This scene simulates for the room (pilot "Unity · Host rechnet").</summary>
        public static bool Host => Setup != null && Setup.role == "host";

        /// <summary>A message to the app (the host's snapshots and end, checked there and by the room).</summary>
        public static void Post(string json) => GSG_Post(json);
    }
}
