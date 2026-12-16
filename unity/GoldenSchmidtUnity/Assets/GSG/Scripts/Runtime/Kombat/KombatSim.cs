using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace GSG.Kombat
{
    /// <summary>Held input of one fighter: stick (x right, y down as on every device) and the held block button.</summary>
    public struct KombatInput { public double x, y; public bool ha; }

    /// <summary>A bot's wish for the next step (port of BotIntent).</summary>
    public struct KombatIntent { public double x, y; public bool ha, pressA, pressB; public int command; }

    public sealed class KombatEvent { public int seq; public double at; public string kind, text; public string[] ids; }

    /// <summary>One hit: a circle relative to the feet (x along the facing), active from…to ms into the move.</summary>
    public sealed class KombatHit
    {
        public double from, to, x, y, r, dmg, stun, block, push, chip;
        public string level;
        public double[] launch;
        public bool link;
    }

    public sealed class KombatMove
    {
        public double ms;
        public KombatHit[] hits;
        /// <summary>Next move of a string for Schlag (a) or Tritt (b), pressed from <see cref="nextFrom"/> ms on.</summary>
        public string nextA, nextB; public double nextFrom;
        public string name;
        public double[] step, inv, rise;
        public bool low, air, special;
        public string shotKind; public double shotAt;
    }

    public sealed class KombatShotDef { public double speed, r, y; public KombatHit hit; }

    public sealed class KombatQueued { public string k; public double x, y, at; }
    public sealed class KombatDirAt { public int d; public double at; }

    public sealed class Kombatant
    {
        public string id; public int slot;
        public string faction = "";
        public double x, y, vx, vy; public int face;
        public bool ground, crouch, guard, airUsed;
        public double hp, meter, dealt; public int rounds; public bool fatality;
        public string act = ""; public double actAt;
        public string stun = ""; public double stunUntil, invUntil;
        public int combo, juggle;
        public double hurtAt;
        public List<string> hitIds = new List<string>(); public int landed, blocked;
        public bool fired;
        public List<KombatDirAt> hist = new List<KombatDirAt>(); public int dir;
        public List<KombatQueued> queue = new List<KombatQueued>();
        public string Faction => faction == "" ? "garde" : faction;
    }

    public sealed class KombatShot { public int id; public string kind, owner; public double x, y, vx, born; }

    /// <summary>
    /// Golden Kombat rules: a line-by-line port of shared/matches/goldenKombat.ts (and the framework
    /// parts it uses: 50 ms steps, seeded random, events, bots). Doubles as in JavaScript, so the Unity
    /// test area and the drawing of room snapshots move like the room. scripts/unity-kombat-sim-test
    /// compares it with the TypeScript rules.
    /// </summary>
    public sealed class KombatSim
    {
        public const int StepMs = 50, Substeps = 5;
        public const double ArenaX0 = -7, ArenaX1 = 7, StartX = 2.3, MaxGap = 9;
        public const double HalfW = .36, Height = 1.8, Crouch = 1.1;
        public static double Walk(string faction) => faction == "schatten" ? 3.6 : 3;
        public static double Back(string faction) => faction == "schatten" ? 2.8 : 2.3;
        const double Gravity = 34, JumpVy = 12.5, JumpVx = 3.4, JuggleGravity = 28, JuggleWeight = .14, Friction = 28;
        public const double Hp = 100; public const int Wins = 2, MaxRounds = 5;
        public const double RoundMs = 60000, SelectMs = 15000, VsMs = 2000, IntroMs = 1800, FightCall = 1100, KoMs = 2600, FinishMs = 6500, FatalityMs = 4600, EndMs = 2200;
        const double Buffer = 200;
        public const double MeterMax = 100, BreakerCost = 50;
        public const double DownMs = 650, GetupMs = 320, LandMs = 80;
        const double ThrowRange = 1.3, ThrowAt = 110;
        public const double ParryFrom = 70, ParryTo = 520;
        public const double HistoryMs = 2200;
        /// <summary>Match length of the module (meta.seconds).</summary>
        public const double Seconds = 360;

        /// <summary>Commands carried in MatchInput.n (GK_CMD).</summary>
        public const int CmdSpecial = 1, CmdSuper = 2, CmdThrow = 3, CmdBlock = 4, CmdGarde = 10, CmdSchatten = 11;
        public static readonly string[] Factions = { "garde", "schatten" };
        public static readonly Dictionary<string, string> FactionNames = new Dictionary<string, string> { ["garde"] = "Goldene Garde", ["schatten"] = "Schattenklan" };

        public sealed class FatalityDef { public string name; public int[] seq; public string button, range; public double min, max; }
        public static readonly Dictionary<string, FatalityDef> Fatalities = new Dictionary<string, FatalityDef>
        {
            ["garde"] = new FatalityDef { name = "Goldene Statue", seq = new[] { 1, 1, 3 }, button = "a", range = "nah", min = 0, max = 1.9 },
            ["schatten"] = new FatalityDef { name = "Schattenschlund", seq = new[] { 2, 3, 2 }, button = "b", range = "weit", min = 3, max = 99 }
        };

        static KombatHit H(double from, double to, double x, double y, double r, double dmg, string level, double stun, double block, double push,
            double[] launch = null, double chip = 0, bool link = false) =>
            new KombatHit { from = from, to = to, x = x, y = y, r = r, dmg = dmg, level = level, stun = stun, block = block, push = push, launch = launch, chip = chip, link = link };
        static double[] V(params double[] v) => v;

        /// <summary>All moves (MOVES in the TypeScript rules), prefixed by faction: g = Goldene Garde, s = Schattenklan.</summary>
        public static readonly Dictionary<string, KombatMove> Moves = new Dictionary<string, KombatMove>
        {
            ["gS1"] = new KombatMove { ms = 300, hits = new[] { H(90, 150, .72, 1.5, .36, 4, "high", 300, 200, 2.2) }, nextA = "gS2", nextB = "gT2", nextFrom = 110 },
            ["gS2"] = new KombatMove { ms = 340, hits = new[] { H(100, 160, .75, 1.45, .38, 5, "high", 320, 210, 2.4) }, nextB = "gK3", nextFrom = 120 },
            ["gK3"] = new KombatMove { ms = 560, step = V(40, 200, 2), hits = new[] { H(160, 240, .95, 1.05, .46, 9, "mid", 560, 260, 6.5) }, name = "Goldkette" },
            ["gT1"] = new KombatMove { ms = 400, hits = new[] { H(130, 200, .95, .95, .42, 6, "mid", 360, 220, 2.6) }, nextB = "gT2", nextFrom = 160 },
            ["gT2"] = new KombatMove { ms = 430, hits = new[] { H(140, 210, .95, 1.25, .42, 6, "mid", 380, 230, 2.6) }, nextA = "gS3", nextFrom = 170 },
            ["gS3"] = new KombatMove { ms = 640, hits = new[] { H(170, 270, .7, 1.6, .52, 10, "mid", 0, 280, 0, V(2.4, 11)) }, name = "Kronenbrecher" },
            ["gFS"] = new KombatMove { ms = 620, step = V(0, 220, 2.2), hits = new[] { H(270, 350, .85, 1.35, .5, 9, "over", 420, 260, 2.4) }, nextA = "gFS2", nextFrom = 300 },
            ["gFS2"] = new KombatMove { ms = 480, hits = new[] { H(120, 190, .95, 1.3, .45, 8, "mid", 500, 250, 7) }, name = "Hammerfaust" },
            ["gFT"] = new KombatMove { ms = 520, step = V(0, 200, 3), hits = new[] { H(170, 250, 1.05, .95, .45, 8, "mid", 420, 240, 5) } },
            ["gBS"] = new KombatMove { ms = 380, hits = new[] { H(110, 170, .7, 1.25, .4, 6, "mid", 340, 210, 3) } },
            ["gBT"] = new KombatMove { ms = 600, hits = new[] { H(220, 300, 1.05, 1.45, .45, 10, "high", 0, 260, 0, V(6, 5)) } },
            ["gDS"] = new KombatMove { ms = 720, hits = new[] { H(190, 290, .6, 1.5, .55, 13, "mid", 0, 300, 0, V(3, 13.5)) } },
            ["gDT"] = new KombatMove { ms = 680, low = true, hits = new[] { H(190, 290, 1.05, .22, .45, 8, "low", 0, 280, 0, V(1.5, 4.5)) } },
            ["gJS"] = new KombatMove { ms = 900, air = true, hits = new[] { H(90, 480, .6, .95, .5, 8, "over", 420, 250, 2) } },
            ["gJT"] = new KombatMove { ms = 900, air = true, hits = new[] { H(90, 480, .8, .55, .5, 9, "over", 440, 260, 2.4) } },
            ["gThrow"] = new KombatMove { ms = 650 },
            ["gTaler"] = new KombatMove { ms = 620, special = true, shotKind = "taler", shotAt = 260 },
            ["gSturz"] = new KombatMove { ms = 860, special = true, inv = V(0, 170), step = V(0, 220, 2), rise = V(110, 10), hits = new[] { H(110, 380, .6, 1.8, .6, 12, "mid", 0, 300, 0, V(2, 14), .2) } },
            ["gSchild"] = new KombatMove { ms = 760, special = true },
            ["gKonter"] = new KombatMove { ms = 560, special = true, inv = V(0, 560) },
            ["gSuper"] = new KombatMove { ms = 1150, special = true, inv = V(0, 220), step = V(0, 260, 9), hits = new[] {
                H(150, 300, .85, 1.2, .6, 10, "mid", 1000, 420, 0, null, .25),
                H(480, 560, .9, 1.2, .9, 8, "mid", 800, 0, 0, null, 0, true),
                H(800, 880, .9, 1.2, .9, 12, "mid", 0, 0, 0, V(7, 9), 0, true) } },
            ["sS1"] = new KombatMove { ms = 260, hits = new[] { H(70, 130, .7, 1.5, .34, 3, "high", 280, 180, 2) }, nextA = "sS2", nextB = "sK2", nextFrom = 100 },
            ["sS2"] = new KombatMove { ms = 280, hits = new[] { H(80, 140, .72, 1.45, .36, 4, "high", 300, 190, 2.2) }, nextA = "sS3", nextFrom = 110 },
            ["sS3"] = new KombatMove { ms = 520, step = V(40, 200, 3), hits = new[] { H(150, 220, .9, 1.25, .45, 8, "mid", 520, 250, 7) }, name = "Rauchstoß" },
            ["sK2"] = new KombatMove { ms = 330, hits = new[] { H(100, 160, .9, 1.0, .4, 4, "mid", 320, 200, 2.2) }, nextA = "sS4", nextFrom = 120 },
            ["sS4"] = new KombatMove { ms = 320, hits = new[] { H(90, 150, .75, 1.4, .38, 4, "high", 320, 200, 2.2) }, nextB = "sK5", nextFrom = 120 },
            ["sK5"] = new KombatMove { ms = 600, hits = new[] { H(160, 260, .95, 1.2, .5, 9, "mid", 0, 280, 0, V(4.5, 8.5)) }, name = "Schattenwirbel" },
            ["sT1"] = new KombatMove { ms = 360, hits = new[] { H(110, 170, .95, .9, .4, 5, "mid", 330, 210, 2.6) } },
            ["sFS"] = new KombatMove { ms = 440, step = V(0, 180, 3.5), hits = new[] { H(130, 200, .9, 1.3, .42, 6, "mid", 380, 220, 3) } },
            ["sFT"] = new KombatMove { ms = 580, step = V(0, 260, 3), hits = new[] { H(240, 320, .8, 1.2, .48, 8, "over", 420, 250, 3) } },
            ["sBS"] = new KombatMove { ms = 340, hits = new[] { H(100, 160, .7, 1.2, .4, 5, "mid", 330, 200, 2.6) } },
            ["sBT"] = new KombatMove { ms = 420, hits = new[] { H(130, 200, .95, 1.0, .42, 5, "mid", 360, 220, 2.4) }, nextB = "sBT2", nextFrom = 170 },
            ["sBT2"] = new KombatMove { ms = 580, hits = new[] { H(230, 310, .85, 1.3, .5, 8, "over", 0, 260, 0, V(3, 6)) }, name = "Nachtsichel" },
            ["sDS"] = new KombatMove { ms = 700, hits = new[] { H(180, 280, .6, 1.5, .55, 12, "mid", 0, 300, 0, V(3, 13)) } },
            ["sDT"] = new KombatMove { ms = 360, low = true, hits = new[] { H(100, 160, .95, .2, .4, 4, "low", 300, 190, 2) } },
            ["sJS"] = new KombatMove { ms = 900, air = true, hits = new[] { H(80, 460, .6, .95, .48, 7, "over", 400, 240, 2) } },
            ["sJT"] = new KombatMove { ms = 900, air = true, hits = new[] { H(80, 460, .8, .55, .48, 8, "over", 420, 250, 2.4) } },
            ["sThrow"] = new KombatMove { ms = 620 },
            ["sKlinge"] = new KombatMove { ms = 520, special = true, shotKind = "klinge", shotAt = 180 },
            ["sSchritt"] = new KombatMove { ms = 820, special = true, inv = V(0, 300), hits = new[] { H(380, 460, .85, 1.25, .48, 9, "mid", 520, 260, 6, null, .2) } },
            ["sRutsch"] = new KombatMove { ms = 680, special = true, low = true, step = V(80, 430, 8), hits = new[] { H(100, 420, .7, .3, .45, 8, "low", 0, 280, 0, V(2, 5), .2) } },
            ["sSuper"] = new KombatMove { ms = 1250, special = true, inv = V(0, 240), step = V(0, 240, 10), hits = new[] {
                H(150, 280, .85, 1.2, .6, 8, "mid", 1100, 420, 0, null, .25),
                H(450, 520, .9, 1.2, .9, 5, "mid", 900, 0, 0, null, 0, true),
                H(650, 720, .9, 1.2, .9, 5, "mid", 700, 0, 0, null, 0, true),
                H(850, 930, .9, 1.2, .9, 9, "mid", 0, 0, 0, V(6, 9), 0, true) } },
            ["land"] = new KombatMove { ms = LandMs },
            ["getup"] = new KombatMove { ms = GetupMs, inv = V(0, GetupMs) },
            ["breaker"] = new KombatMove { ms = 420, inv = V(0, 420) },
            ["fatality"] = new KombatMove { ms = FatalityMs, inv = V(0, FatalityMs) }
        };

        public static readonly Dictionary<string, KombatShotDef> Shots = new Dictionary<string, KombatShotDef>
        {
            ["taler"] = new KombatShotDef { speed = 9, r = .32, y = 1.3, hit = H(0, 0, 0, 0, 0, 8, "mid", 420, 250, 3, null, .25) },
            ["klinge"] = new KombatShotDef { speed = 13, r = .26, y = 1.3, hit = H(0, 0, 0, 0, 0, 6, "mid", 360, 220, 2.6, null, .25) }
        };

        static readonly Dictionary<string, Dictionary<string, string>> ActBySlot = new Dictionary<string, Dictionary<string, string>>
        {
            ["garde"] = new Dictionary<string, string> { ["S1"] = "gS1", ["T1"] = "gT1", ["FS"] = "gFS", ["FT"] = "gFT", ["BS"] = "gBS", ["BT"] = "gBT", ["DS"] = "gDS", ["DT"] = "gDT",
                ["JS"] = "gJS", ["JT"] = "gJT", ["Throw"] = "gThrow", ["Shot"] = "gTaler", ["Down"] = "gSturz", ["Back"] = "gSchild", ["Super"] = "gSuper" },
            ["schatten"] = new Dictionary<string, string> { ["S1"] = "sS1", ["T1"] = "sT1", ["FS"] = "sFS", ["FT"] = "sFT", ["BS"] = "sBS", ["BT"] = "sBT", ["DS"] = "sDS", ["DT"] = "sDT",
                ["JS"] = "sJS", ["JT"] = "sJT", ["Throw"] = "sThrow", ["Shot"] = "sKlinge", ["Down"] = "sSchritt", ["Back"] = "sRutsch", ["Super"] = "sSuper" }
        };
        public static string ActFor(string faction, string slot) => ActBySlot[faction == "" ? "garde" : faction][slot];
        public static KombatMove MoveOf(string act) => act != null && act != "" && Moves.TryGetValue(act, out var m) ? m : null;

        // ---- state ---------------------------------------------------------------------------

        public readonly List<Kombatant> players = new List<Kombatant>();
        public readonly bool[] gone;
        public readonly KombatInput[] inputs;
        /// <summary>Player indices by id (ordinal, as JavaScript compares strings): the canonical processing order.</summary>
        readonly int[] order;
        public string phase = "select"; public double phaseAt;
        public int round; public double roundStart;
        /// <summary>Winner of the last decided round ("" = draw, null = none yet) and how it ended.</summary>
        public string roundWinner, roundEnd; public bool flawless;
        public List<KombatShot> shots = new List<KombatShot>();
        public int nextId = 1;
        public string winner, loser, finisher;
        public bool decided, done;
        public double time;
        public readonly List<KombatEvent> events = new List<KombatEvent>();
        int eventSeq;
        uint rng;
        readonly uint seed;

        public KombatSim(IList<string> ids, uint seed)
        {
            this.seed = seed;
            rng = seed ^ 0x9e3779b9u;
            gone = new bool[ids.Count];
            inputs = new KombatInput[ids.Count];
            for (int i = 0; i < ids.Count; i++) players.Add(NewFighter(ids[i], i));
            order = Enumerable.Range(0, players.Count).OrderBy(i => players[i].id, StringComparer.Ordinal).ToArray();
        }

        public Kombatant ById(string id) => players.Find(p => p.id == id);
        public Kombatant OpponentOf(string id) => players.Find(o => o.id != id);
        public bool Fighting => phase == "fight" || phase == "finish";
        static bool Free(Kombatant me) => me.act == "" && me.stun == "";

        double Random() { rng = unchecked(rng * 1664525u + 1013904223u); return rng / 4294967296.0; }

        void Emit(string kind, string text, params string[] ids)
        {
            events.Add(new KombatEvent { seq = ++eventSeq, at = time, kind = kind, text = text, ids = ids });
            if (events.Count > 64) events.RemoveAt(0);
        }

        public static uint Hash(string text)
        {
            uint h = 2166136261;
            foreach (char c in text) h = unchecked((h ^ c) * 16777619u);
            return h;
        }

        static int Sign(double v) => v < 0 ? -1 : 1;
        /// <summary>A number as JavaScript prints it in a template string (shortest round trip, invariant culture).</summary>
        static string Js(double v) => v.ToString("R", CultureInfo.InvariantCulture);
        static double Approach(double v, double target, double delta) => v < target ? Math.Min(target, v + delta) : Math.Max(target, v - delta);
        /// <summary>JavaScript's Math.round (halves up).</summary>
        static double Round(double v) => Math.Floor(v + .5);

        /// <summary>Stick to a relative direction (1 forward, 2 back, 3 down, 4 up): the dominant axis wins, a light touch is neutral.</summary>
        public static int DirOf(double x, double y, int face)
        {
            if (Math.Abs(y) >= Math.Abs(x)) return y > .5 ? 3 : y < -.5 ? 4 : 0;
            return x * face > .5 ? 1 : x * face < -.5 ? 2 : 0;
        }

        static Kombatant NewFighter(string id, int slot) => new Kombatant
        {
            id = id, slot = slot, x = slot == 0 ? -StartX : StartX, face = slot == 0 ? 1 : -1, ground = true, hp = Hp, hurtAt = -1e9
        };

        static void StartAct(Kombatant me, string act, double now) { me.act = act; me.actAt = now; me.hitIds.Clear(); me.landed = 0; me.blocked = 0; me.fired = false; }
        static void EndAct(Kombatant me) { me.act = ""; me.hitIds.Clear(); me.landed = 0; me.blocked = 0; me.fired = false; }

        public static bool Invulnerable(Kombatant me, double now)
        {
            if (now < me.invUntil || me.stun == "down" || me.stun == "ko" || me.stun == "fatal") return true;
            var inv = MoveOf(me.act)?.inv;
            return inv != null && now - me.actAt >= inv[0] && now - me.actAt < inv[1];
        }
        public static bool Ducking(Kombatant me) => me.ground && (me.crouch || (MoveOf(me.act)?.low ?? false));
        static double HurtHeight(Kombatant me) => Ducking(me) ? Crouch : Height;
        static bool Touches(Kombatant o, double cx, double cy, double r)
        {
            double nx = Math.Max(o.x - HalfW, Math.Min(cx, o.x + HalfW)), ny = Math.Max(o.y, Math.Min(cy, o.y + HurtHeight(o)));
            return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) <= r * r;
        }

        // ---- rounds and phases ---------------------------------------------------------------

        void SetPhase(string next, double now) { phase = next; phaseAt = now; }

        void StartRound(int number, double now)
        {
            round = number; shots = new List<KombatShot>(); roundWinner = null; roundEnd = null; flawless = false;
            foreach (var me in players)
            {
                me.x = me.slot == 0 ? -StartX : StartX; me.y = 0; me.vx = 0; me.vy = 0; me.face = me.slot == 0 ? 1 : -1; me.ground = true; me.crouch = false; me.guard = false;
                me.airUsed = false; me.hp = Hp; me.stun = ""; me.stunUntil = 0; me.invUntil = 0; me.combo = 0; me.juggle = 0; me.hurtAt = -1e9;
                me.hist = new List<KombatDirAt>(); me.dir = 0; me.queue = new List<KombatQueued>();
                EndAct(me);
            }
            SetPhase("intro", now);
            Emit("round", "");
        }

        void EndRound(double now, string how)
        {
            var a = players[0]; var b = players[1];
            Kombatant win;
            if (how == "ko") win = a.hp <= 0 && b.hp <= 0 ? null : a.hp <= 0 ? b : a;
            else win = a.hp == b.hp ? null : a.hp > b.hp ? a : b;
            roundWinner = win?.id ?? ""; roundEnd = how;
            flawless = win != null && win.hp >= Hp;
            shots = new List<KombatShot>();
            if (win != null) win.rounds++;
            var lost = win != null ? players.Find(o => o != win) : null;
            if (win != null && lost != null && win.rounds >= Wins)
            {
                // Deciding round: the loser stays up dizzy (after landing) and waits for the finisher.
                winner = win.id; loser = lost.id; decided = true;
                lost.queue = new List<KombatQueued>(); EndAct(lost);
                SetPhase("finish", -1);
                Emit(how == "ko" ? "ko" : "time", "", lost.id);
                return;
            }
            foreach (var me in players) { me.queue = new List<KombatQueued>(); if (me.hp <= 0 && me.stun != "air") { EndAct(me); me.stun = "ko"; } }
            SetPhase("ko", now);
            if (lost != null) Emit(how == "ko" ? "ko" : "time", "", lost.id); else Emit(how == "ko" ? "ko" : "time", "");
        }

        /// <summary>Without a decided winner after the last round: more rounds, then more health, then more damage dealt.</summary>
        Kombatant DecideByPoints()
        {
            var a = players[0]; var b = players[1];
            double[] ka = { a.rounds, a.hp, a.dealt }, kb = { b.rounds, b.hp, b.dealt };
            for (int i = 0; i < ka.Length; i++) if (ka[i] != kb[i]) return ka[i] > kb[i] ? a : b;
            return null;
        }

        void PhaseTick(double now)
        {
            double since = now - phaseAt;
            switch (phase)
            {
                case "select":
                    if (players.Where((p, i) => !gone[i]).All(me => me.faction != "") || since >= SelectMs)
                    {
                        foreach (int i in order) if (players[i].faction == "") players[i].faction = Factions[(int)Math.Floor(Random() * Factions.Length)];
                        SetPhase("vs", now);
                        Emit("vs", "");
                    }
                    break;
                case "vs": if (since >= VsMs) StartRound(1, now); break;
                case "intro":
                    if (since >= IntroMs) { SetPhase("fight", now); roundStart = now; Emit("fight", ""); }
                    break;
                case "fight": if (now - roundStart >= RoundMs) EndRound(now, "time"); break;
                case "ko":
                    if (since >= KoMs)
                    {
                        if (round >= MaxRounds)
                        {
                            var best = DecideByPoints();
                            winner = best?.id; loser = best != null ? OpponentOf(best.id)?.id : null; decided = true; finisher = "";
                            SetPhase("end", now);
                            if (best != null) Emit("win", "", best.id);
                        }
                        else StartRound(round + 1, now);
                    }
                    break;
                case "finish":
                {
                    var lost = ById(loser);
                    if (phaseAt < 0)
                    {
                        // Waiting for the loser to land; then the dizzy stand.
                        if (lost.ground && lost.stun != "air")
                        {
                            EndAct(lost); lost.stun = "dizzy"; lost.vx = 0; lost.crouch = false; lost.guard = false;
                            ById(winner).hist = new List<KombatDirAt>();
                            phaseAt = now;
                            Emit("finish", "", winner);
                        }
                    }
                    else if (since >= FinishMs)
                    {
                        lost.stun = "ko"; finisher = "";
                        SetPhase("end", now);
                        Emit("win", "", winner);
                    }
                    break;
                }
                case "fatality":
                    if (since >= FatalityMs) { SetPhase("end", now); Emit("win", "", winner); }
                    break;
                case "end": if (since >= EndMs) done = true; break;
            }
        }

        // ---- fighters ------------------------------------------------------------------------

        static string SlotAct(Kombatant me, string slot) => ActFor(me.Faction, slot);

        /// <summary>Runs queued presses that fit the current state; others wait up to the buffer.</summary>
        void HandleQueue(Kombatant me, Kombatant opp, double now)
        {
            me.queue = me.queue.Where(q => now - q.at <= Buffer).ToList();
            while (me.queue.Count > 0)
            {
                var q = me.queue[0]; int dir = DirOf(q.x, q.y, me.face);
                // Breaker: block tap while taking a combo, paid with half the meter.
                if (q.k == "bl")
                {
                    me.queue.RemoveAt(0);
                    if ((me.stun == "hit" || me.stun == "air") && me.meter >= BreakerCost && phase == "fight") Breaker(me, opp, now);
                    continue;
                }
                if (me.stun != "" || !Fighting) return;
                var def = MoveOf(me.act); double t = now - me.actAt;
                // Strings: the next button inside the chain window continues the move (also on whiff or block).
                string next = def == null ? null : q.k == "a" ? def.nextA : q.k == "b" ? def.nextB : null;
                if ((q.k == "a" || q.k == "b") && next != null && t >= def.nextFrom)
                {
                    me.queue.RemoveAt(0); StartAct(me, next, now); continue;
                }
                // Specials and the super cancel a normal that connected.
                bool cancel = (q.k == "sp" || q.k == "su") && def != null && !def.special && !def.air && me.act != "gThrow" && me.act != "sThrow" && me.landed + me.blocked > 0;
                if (me.act != "" && !cancel) return;
                me.queue.RemoveAt(0);
                if (cancel) EndAct(me);
                StartPress(me, opp, q, dir, now);
            }
        }

        void StartPress(Kombatant me, Kombatant opp, KombatQueued q, int dir, double now)
        {
            if (q.k == "a" || q.k == "b")
            {
                if (phase == "finish" && winner == me.id && phaseAt >= 0 && TryFatality(me, opp, q.k, now)) return;
                bool punch = q.k == "a";
                if (!me.ground) { if (!me.airUsed) { me.airUsed = true; StartAct(me, SlotAct(me, punch ? "JS" : "JT"), now); } return; }
                string slot = dir == 3 ? (punch ? "DS" : "DT") : dir == 1 ? (punch ? "FS" : "FT") : dir == 2 ? (punch ? "BS" : "BT") : (punch ? "S1" : "T1");
                me.crouch = dir == 3;
                StartAct(me, SlotAct(me, slot), now);
                return;
            }
            if (!me.ground) return;
            me.crouch = false;
            if (q.k == "th") { StartAct(me, SlotAct(me, "Throw"), now); return; }
            if (q.k == "su")
            {
                if (me.meter < MeterMax) return;
                me.meter = 0; StartAct(me, SlotAct(me, "Super"), now);
                Emit("super", "", me.id);
                return;
            }
            // Spezial: direction picks one of three.
            string special = dir == 3 ? "Down" : dir == 2 ? "Back" : "Shot";
            if (special == "Shot" && shots.Any(shot => shot.owner == me.id)) return;
            StartAct(me, SlotAct(me, special), now);
        }

        bool TryFatality(Kombatant me, Kombatant opp, string button, double now)
        {
            var def = Fatalities[me.Faction]; double dist = Math.Abs(opp.x - me.x);
            if (button != def.button || dist < def.min || dist > def.max) return false;
            var recent = me.hist.Where(h => now - h.at <= HistoryMs).Select(h => h.d).ToList();
            if (recent.Count < def.seq.Length) return false;
            for (int i = 0; i < def.seq.Length; i++) if (recent[recent.Count - def.seq.Length + i] != def.seq[i]) return false;
            me.fatality = true; me.queue = new List<KombatQueued>(); me.vx = 0; StartAct(me, "fatality", now);
            opp.stun = "fatal"; opp.vx = 0;
            finisher = "fatality";
            SetPhase("fatality", now);
            Emit("fatality", "", me.id, opp.id);
            return true;
        }

        void Breaker(Kombatant me, Kombatant opp, double now)
        {
            me.meter -= BreakerCost; me.stun = ""; me.combo = 0; me.vx = 0; StartAct(me, "breaker", now);
            int away = Sign(opp.x - me.x);
            // The attacker is knocked back and loses the rest of the string.
            EndAct(opp); opp.queue = new List<KombatQueued>();
            opp.vx = away * 9; opp.stun = "hit"; opp.stunUntil = now + 450;
            Emit("breaker", "", me.id);
        }

        /// <summary>One sub-step of movement for a fighter during a fight phase.</summary>
        void MoveFighter(int index, Kombatant me, Kombatant opp, double now, double h)
        {
            var input = gone[index] ? default : inputs[index];
            bool controlled = phase == "fight" || (phase == "finish" && winner == me.id && phaseAt >= 0);
            // Stuns run out.
            if ((me.stun == "hit" || me.stun == "block") && now >= me.stunUntil) me.stun = "";
            if (me.stun == "down" && now >= me.stunUntil) { me.stun = ""; StartAct(me, "getup", now); }
            if (me.stun == "" && me.act == "") me.combo = 0;
            // Moves end (jump attacks on landing).
            var def = MoveOf(me.act);
            if (def != null && now - me.actAt >= def.ms && !(def.air && !me.ground)) EndAct(me);

            // Direction history (fatality inputs) and held stance.
            int dir = controlled ? DirOf(input.x, input.y, me.face) : 0;
            if (dir != me.dir)
            {
                if (dir != 0)
                {
                    var kept = me.hist.Where(e => now - e.at <= HistoryMs).ToList();
                    if (kept.Count > 7) kept = kept.Skip(kept.Count - 7).ToList();
                    kept.Add(new KombatDirAt { d = dir, at = now });
                    me.hist = kept;
                }
                me.dir = dir;
            }
            if (me.ground && (Free(me) || me.stun == "block"))
            {
                me.crouch = controlled && input.y > .5;
                me.guard = controlled && input.ha && (Free(me) || me.stun == "block");
            }
            else if (!me.ground) { me.crouch = false; me.guard = false; }
            else me.guard = false;
            if (Free(me) && me.ground && Math.Abs(opp.x - me.x) > .05) me.face = Sign(opp.x - me.x);

            if (controlled) HandleQueue(me, opp, now);
            else me.queue = new List<KombatQueued>();
            ActEffects(me, opp, now);

            // Horizontal motion.
            double t = now - me.actAt; var d = MoveOf(me.act);
            if (me.ground)
            {
                if (Free(me) && controlled && !me.guard && !me.crouch && input.y >= -.55 && Math.Abs(input.x) > .3)
                {
                    bool forward = Sign(input.x) == me.face;
                    me.vx = Sign(input.x) * (forward ? Walk(me.Faction) : Back(me.Faction));
                }
                else if (d?.step != null && t >= d.step[0] && t < d.step[1]) me.vx = me.face * d.step[2];
                else me.vx = Approach(me.vx, 0, Friction * h);
                // Jump: stick up from a free stance.
                if (Free(me) && controlled && !me.guard && input.y < -.55)
                {
                    me.ground = false; me.vy = JumpVy; me.airUsed = false; me.crouch = false; me.guard = false;
                    me.vx = Math.Abs(input.x) > .3 ? Sign(input.x) * JumpVx : 0;
                }
            }
            // Rising uppercut.
            if (d?.rise != null && me.ground && t >= d.rise[0] && t < d.rise[0] + 30) { me.ground = false; me.vy = d.rise[1]; me.airUsed = true; }
            // Vertical.
            if (!me.ground)
            {
                double gravity = me.stun == "air" ? JuggleGravity * (1 + JuggleWeight * me.juggle) : Gravity;
                me.vy -= gravity * h;
            }
            me.x += me.vx * h; me.y += me.vy * h;
            // Walls.
            double lo = ArenaX0 + HalfW, hi = ArenaX1 - HalfW;
            if (me.x < lo) { me.x = lo; if (me.stun == "air") me.vx = Math.Abs(me.vx) * .3; else me.vx = Math.Max(0, me.vx); }
            if (me.x > hi) { me.x = hi; if (me.stun == "air") me.vx = -Math.Abs(me.vx) * .3; else me.vx = Math.Min(0, me.vx); }
            // Landing.
            if (!me.ground && me.y <= 0 && me.vy <= 0) Land(me, now);
        }

        void Land(Kombatant me, double now)
        {
            me.y = 0; me.vy = 0; me.ground = true; me.juggle = 0;
            if (me.stun == "air")
            {
                me.vx *= .3;
                // Knocked out: lies down, except the loser of the deciding round, who gets up dizzy for the finisher.
                if (me.hp <= 0) { EndAct(me); me.stun = phase == "finish" && loser == me.id && phaseAt < 0 ? "" : "ko"; return; }
                me.stun = "down"; me.stunUntil = now + DownMs; EndAct(me);
                Emit("down", "", me.id);
                return;
            }
            me.vx = 0;
            var def = MoveOf(me.act);
            if ((def != null && def.air) || me.act == "gSturz") StartAct(me, "land", now);
        }

        /// <summary>Projectiles and the teleport at their moment in the move (throws: ResolveThrows).</summary>
        void ActEffects(Kombatant me, Kombatant opp, double now)
        {
            double t = now - me.actAt; var def = MoveOf(me.act);
            if (def == null || me.fired) return;
            if (def.shotKind != null && t >= def.shotAt)
            {
                me.fired = true;
                var shot = Shots[def.shotKind];
                shots.Add(new KombatShot { id = nextId++, kind = def.shotKind, owner = me.id, x = me.x + me.face * .7, y = shot.y, vx = me.face * shot.speed, born = now });
                Emit("shot", "", me.id);
            }
            else if (me.act == "sSchritt" && t >= 260)
            {
                me.fired = true;
                // Appear behind the opponent; in a corner in front of them.
                int side = Sign(opp.x - me.x); double lo = ArenaX0 + HalfW, hi = ArenaX1 - HalfW;
                double x = opp.x + side * 1.1;
                if (x < lo || x > hi) x = Math.Max(lo, Math.Min(hi, opp.x - side * 1.1));
                me.x = x; me.y = 0; me.ground = true; me.vx = 0; me.face = Sign(opp.x - me.x);
                Emit("teleport", "", me.id);
            }
        }

        void Damage(Kombatant by, Kombatant o, double amount, double now, string act = null)
        {
            act ??= by.act;
            double dealt = Math.Min(o.hp, amount);
            o.hp = Math.Max(0, o.hp - amount); o.hurtAt = now;
            by.dealt += dealt;
            // The super pays with the whole meter; its own hits do not refill it (act: the move that hit).
            if (act != "gSuper" && act != "sSuper") by.meter = Math.Min(MeterMax, by.meter + amount * .9);
            o.meter = Math.Min(MeterMax, o.meter + amount * .6);
        }

        /// <summary>Combo scaling: full damage for two hits, then −10 % per hit down to half.</summary>
        static double ScaleOf(int combo) => combo < 2 ? 1 : Math.Max(.5, 1 - (combo - 1) * .1);

        /// <summary>A hit box or projectile touching the opponent in this sub-step, with the attacker's move at that moment; without an attacker two projectiles cancelled.</summary>
        sealed class Contact { public Kombatant by, o; public KombatHit h; public int dirX; public bool projectile; public string act = "", name; }

        /// <summary>Contacts of the current sub-step in canonical order: attackers by id, then projectiles by id.</summary>
        readonly List<Contact> contacts = new List<Contact>();

        /// <summary>
        /// Throws whose moment came, judged together against the state before any of them (resolveThrows in
        /// the rules: a mutual throw trades, a throw beats a strike of the same sub-step).
        /// </summary>
        void ResolveThrows(double now)
        {
            List<(Kombatant me, Kombatant opp, double x, int face, string act)> grabs = null;
            foreach (int i in order)
            {
                var me = players[i];
                if (gone[i] || me.stun == "ko" || me.stun == "fatal" || (me.act != "gThrow" && me.act != "sThrow") || me.fired || now - me.actAt < ThrowAt) continue;
                me.fired = true;
                var opp = OpponentOf(me.id);
                bool reach = Math.Abs(opp.x - me.x) <= ThrowRange && opp.ground && Math.Abs(opp.y - me.y) < .3;
                if (reach && !Invulnerable(opp, now) && (opp.stun == "" || opp.stun == "block"))
                    (grabs ??= new List<(Kombatant, Kombatant, double, int, string)>()).Add((me, opp, me.x, me.face, me.act));
            }
            if (grabs == null) return;
            foreach (var (me, opp, x, face, act) in grabs)
            {
                EndAct(opp); opp.queue = new List<KombatQueued>(); opp.guard = false; opp.crouch = false;
                bool over = act == "gThrow";
                if (over) opp.x = Math.Max(ArenaX0 + HalfW, Math.Min(ArenaX1 - HalfW, x - face * 1.1));
                double dmg = over ? 12 : 11;
                Damage(me, opp, dmg, now, act);
                opp.combo++;
                opp.ground = false; opp.y = .05; opp.vy = over ? 7 : 6; opp.vx = (over ? -face : face) * (over ? 3 : 5); opp.stun = "air"; opp.juggle = 3;
                Emit("throw", "", opp.id);
            }
            CheckKo(now);
        }

        /// <summary>Collects the active hit boxes touching the opponent; each box hits once per move, link hits only after a landed one.</summary>
        void CollectMelee(Kombatant a, Kombatant b, double now)
        {
            foreach (var me in new[] { a, b })
            {
                var o = me == a ? b : a; var def = MoveOf(me.act); double t = now - me.actAt;
                if (def?.hits == null || me.stun != "" || Invulnerable(o, now) || (phase == "finish" && o.stun != "dizzy")) continue;
                if (o.stun == "ko" || o.stun == "fatal") continue;
                for (int i = 0; i < def.hits.Length; i++)
                {
                    var box = def.hits[i]; string key = o.id + ":" + i;
                    if (t < box.from || t >= box.to || me.hitIds.Contains(key)) continue;
                    if (box.link && me.landed == 0) continue;
                    if (!Touches(o, me.x + me.face * box.x, me.y + box.y, box.r)) continue;
                    me.hitIds.Add(key);
                    contacts.Add(new Contact { by = me, o = o, h = box, dirX = me.face, act = me.act, name = def.name });
                }
            }
        }

        /// <summary>Moves projectiles: two meeting cancel each other, a hit joins the sub-step's contacts.</summary>
        void MoveShots(double now, double h)
        {
            var list = shots; var removed = new HashSet<KombatShot>();
            foreach (var shot in list) shot.x += shot.vx * h;
            foreach (var shot in list)
            {
                if (removed.Contains(shot)) continue;
                if (shot.x < ArenaX0 - .5 || shot.x > ArenaX1 + .5) { removed.Add(shot); continue; }
                var clash = list.Find(o => o != shot && !removed.Contains(o) && o.owner != shot.owner && Math.Abs(o.x - shot.x) < Shots[o.kind].r + Shots[shot.kind].r);
                if (clash != null) { removed.Add(shot); removed.Add(clash); contacts.Add(new Contact()); continue; }
                var owner = ById(shot.owner); var o = OpponentOf(shot.owner); var def = Shots[shot.kind];
                if (o != null && owner != null && Fighting && !Invulnerable(o, now) && o.stun != "ko" && o.stun != "fatal" && !(phase == "finish" && o.stun != "dizzy") && Touches(o, shot.x, shot.y, def.r))
                {
                    removed.Add(shot);
                    contacts.Add(new Contact { by = owner, o = o, h = def.hit, dirX = Sign(shot.vx), projectile = true, act = owner.act });
                }
            }
            shots = shots.Where(shot => !removed.Contains(shot)).ToList();
        }

        /// <summary>
        /// Applies the contacts of a sub-step together, each judged against the state before any of them
        /// (resolveContacts in the rules): mirrored hits trade, a double K.o. is a drawn round.
        /// </summary>
        void ResolveContacts(double now)
        {
            var list = contacts; int n = list.Count;
            if (n == 0) return;
            var outcome = new string[n];
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null) { outcome[i] = ""; continue; }
                var o = c.o; var h = c.h;
                if (o.act == "gSchild" && now - o.actAt >= ParryFrom && now - o.actAt < ParryTo) outcome[i] = "parry";
                else if (o.stun == "dizzy") outcome[i] = "finish";
                else
                {
                    bool stands = !Ducking(o);
                    outcome[i] = o.guard && o.ground && (h.level == "high" || h.level == "mid" || (h.level == "low" && !stands) || (h.level == "over" && stands)) ? "block" : "hit";
                }
            }
            // The attackers first: sliding back from a fighter at the wall, string counters.
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null) continue;
                var o = c.o;
                if (outcome[i] == "hit" && c.h.launch == null && o.ground && o.stun != "air" && (o.x <= ArenaX0 + HalfW + .05 || o.x >= ArenaX1 - HalfW - .05)) c.by.vx = -c.dirX * c.h.push * .6;
                if (c.projectile) continue;
                if (outcome[i] == "hit" || outcome[i] == "finish") c.by.landed++;
                else if (outcome[i] == "block") c.by.blocked++;
            }
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null) { Emit("clash", ""); continue; }
                var by = c.by; var o = c.o; var h = c.h; int dirX = c.dirX;
                if (outcome[i] == "parry")
                {
                    // Goldschild: catches the hit and counters a close attacker.
                    StartAct(o, "gKonter", now);
                    o.meter = Math.Min(MeterMax, o.meter + 5);
                    Emit("parry", "", o.id);
                    if (!c.projectile)
                    {
                        EndAct(by); by.queue = new List<KombatQueued>();
                        Damage(o, by, 12, now); by.combo = 1;
                        by.ground = false; by.y = Math.Max(by.y, .05); by.vy = 9; by.vx = -dirX * 4; by.stun = "air"; by.juggle = 2;
                        Emit("hit", "", by.id);
                    }
                    continue;
                }
                if (outcome[i] == "finish")
                {
                    // Dizzy loser: any hit finishes the fight.
                    o.stun = "air"; o.ground = false; o.y = .05; o.vy = 7; o.vx = dirX * 5; o.hurtAt = now; o.hp = 0;
                    finisher = "hit";
                    SetPhase("end", now);
                    Emit("finished", "", by.id, o.id);
                    if (c.name != null && o.combo >= 3) Emit("combo", c.name, by.id);
                    return;
                }
                if (outcome[i] == "block")
                {
                    o.stun = "block"; o.stunUntil = now + h.block; o.vx = dirX * h.push * .7;
                    if (h.chip > 0) { double chip = Math.Max(1, Round(h.dmg * h.chip)); o.hp = Math.Max(1, o.hp - chip); o.hurtAt = now; }
                    o.meter = Math.Min(MeterMax, o.meter + 3); by.meter = Math.Min(MeterMax, by.meter + 2);
                    Emit("block", "", o.id);
                    continue;
                }
                double dmg = Math.Max(1, Round(h.dmg * ScaleOf(o.combo)));
                EndAct(o); o.queue = new List<KombatQueued>(); o.guard = false;
                Damage(by, o, dmg, now, c.act);
                o.combo++;
                if (h.launch != null || !o.ground || o.stun == "air")
                {
                    // Launch or juggle: into the air until landing; each juggle hit lifts less.
                    double lift = h.launch != null ? h.launch[1] : 5.5;
                    o.vy = lift * Math.Max(.45, 1 - .12 * o.juggle); o.vx = dirX * (h.launch != null ? h.launch[0] : 1.5);
                    o.ground = false; o.y = Math.Max(o.y, .05); o.stun = "air"; o.juggle++; o.crouch = false;
                }
                else
                {
                    o.stun = "hit"; o.stunUntil = now + h.stun; o.vx = dirX * h.push;
                }
                Emit(dmg >= 10 ? "bighit" : "hit", "", o.id);
                if (c.name != null && o.combo >= 3) Emit("combo", c.name, by.id);
            }
            CheckKo(now);
        }

        void CheckKo(double now)
        {
            if (phase != "fight") return;
            if (players.Any(me => me.hp <= 0)) EndRound(now, "ko");
        }

        /// <summary>Bodies push each other apart on the ground; a jump can pass over the head.</summary>
        static void Separate(Kombatant a, Kombatant b)
        {
            bool over = a.y > b.y + Height * .75 || b.y > a.y + Height * .75;
            double dx = b.x - a.x, min = HalfW * 2;
            if (!over && Math.Abs(dx) < min)
            {
                double push = (min - Math.Abs(dx)) / 2; int side = dx == 0 ? (a.slot < b.slot ? 1 : -1) : Sign(dx);
                a.x -= side * push; b.x += side * push;
            }
            // Keep both on screen: the gap closes from both sides.
            double gap = Math.Abs(b.x - a.x);
            if (gap > MaxGap) { double pull = (gap - MaxGap) / 2; int side = Sign(b.x - a.x); a.x += side * pull; b.x -= side * pull; }
            double lo = ArenaX0 + HalfW, hi = ArenaX1 - HalfW;
            a.x = Math.Max(lo, Math.Min(hi, a.x)); b.x = Math.Max(lo, Math.Min(hi, b.x));
            // A body pushed into the wall moves the other one instead.
            if (!over && Math.Abs(b.x - a.x) < min - 1e-6)
            {
                int side = Sign(b.x - a.x);
                if (a.x <= lo + 1e-6 || a.x >= hi - 1e-6) b.x = a.x + side * min; else a.x = b.x - side * min;
            }
        }

        /// <summary>One 50 ms step (advanceMatch: the time moves first, then the rules run; at the time limit the match finishes).</summary>
        public void Advance()
        {
            if (done) return;
            time += StepMs;
            Step(StepMs / 1000.0);
            if (!done && time >= Seconds * 1000) Finish();
        }

        void Finish()
        {
            if (done) return;
            if (winner == null) { var best = DecideByPoints(); winner = best?.id; loser = best != null ? OpponentOf(best.id)?.id : null; }
            decided = true;
            done = true;
        }

        void Step(double dt)
        {
            double h = dt / Substeps;
            for (int k = 0; k < Substeps; k++)
            {
                double now = time - dt * 1000 + (k + 1) * h * 1000;
                if (done) return;
                PhaseTick(now);
                var ids = order.Where(i => !gone[i]).Select(i => players[i]).ToList();
                if (ids.Count < 2 || phase == "select" || phase == "vs" || phase == "intro") continue;
                if (phase == "fatality") continue;
                ResolveThrows(now);
                foreach (int i in order)
                {
                    if (gone[i]) continue;
                    var me = players[i]; var opp = OpponentOf(me.id);
                    if (me.stun == "ko" || me.stun == "fatal") { me.vx = Approach(me.vx, 0, Friction * h); continue; }
                    MoveFighter(i, me, opp, now, h);
                }
                Separate(ids[0], ids[1]);
                // Hits of this sub-step: first all contacts, then all at once.
                if (Fighting) { contacts.Clear(); CollectMelee(ids[0], ids[1], now); MoveShots(now, h); ResolveContacts(now); }
                else shots = new List<KombatShot>();
            }
        }

        /// <summary>A tap: "a" (Schlag), "b" (Tritt) or a command (GK_CMD), with the stick at that moment.</summary>
        public void Press(int index, string kind, int value = 0)
        {
            var me = players[index];
            if (gone[index] || done) return;
            if (kind == "n" && (value == CmdGarde || value == CmdSchatten))
            {
                if (phase == "select" && me.faction == "") { me.faction = value == CmdGarde ? "garde" : "schatten"; Emit("pick", "", me.id); }
                return;
            }
            string k = kind == "a" ? "a" : kind == "b" ? "b"
                : value == CmdSpecial ? "sp" : value == CmdSuper ? "su" : value == CmdThrow ? "th" : value == CmdBlock ? "bl" : null;
            if (k == null || !Fighting || me.queue.Count >= 3) return;
            me.queue.Add(new KombatQueued { k = k, x = inputs[index].x, y = inputs[index].y, at = time });
        }

        /// <summary>Giving up or leaving (removeMatchPlayer): the other fighter wins; with one left the match ends.</summary>
        public void Remove(int index)
        {
            if (gone[index]) return;
            gone[index] = true; inputs[index] = default;
            var me = players[index]; var other = OpponentOf(me.id);
            if (winner == null && other != null) { winner = other.id; loser = me.id; decided = true; finisher = ""; }
            if (gone.Count(g => !g) <= 1) Finish();
        }

        /// <summary>Order best first (keys as in the rules' standings): still in, match winner, rounds, health, damage dealt.</summary>
        public List<Kombatant> Standings() => players
            .OrderByDescending(p => gone[p.slot] ? -1 : 0).ThenByDescending(p => winner == p.id ? 1 : 0)
            .ThenByDescending(p => p.rounds).ThenByDescending(p => p.hp).ThenByDescending(p => p.dealt).ToList();

        // ---- bots ----------------------------------------------------------------------------

        /// <summary>Applies a bot's intent like botMatchInput/setMatchControl: held input first, then its taps.</summary>
        public void ApplyBot(int index, KombatIntent intent)
        {
            double n = Math.Max(1, Math.Sqrt(intent.x * intent.x + intent.y * intent.y));
            inputs[index] = new KombatInput { x = intent.x / n, y = intent.y / n, ha = intent.ha };
            if (intent.pressA) Press(index, "a");
            if (intent.pressB) Press(index, "b");
            if (intent.command != 0) Press(index, "n", intent.command);
        }

        struct BotString { public string open; public int dir; public string[] rest; }
        static readonly Dictionary<string, BotString[]> BotStrings = new Dictionary<string, BotString[]>
        {
            ["garde"] = new[] { new BotString { open = "a", rest = new[] { "a", "b" } }, new BotString { open = "b", rest = new[] { "b", "a" } }, new BotString { open = "a", dir = 1, rest = new[] { "a" } } },
            ["schatten"] = new[] { new BotString { open = "a", rest = new[] { "b", "a", "b" } }, new BotString { open = "a", rest = new[] { "a", "a" } }, new BotString { open = "b", dir = 2, rest = new[] { "b" } } }
        };

        /// <summary>Port of botIntent (the room's bots see a public view with seed 0, so the faction pick uses ":0").</summary>
        public KombatIntent Bot(int index)
        {
            var me = players[index]; var opp = OpponentOf(me.id);
            if (gone[index] || opp == null || done) return default;
            string id = me.id;
            uint salt = Hash(id + ":" + (long)Math.Floor(time / 300)); double roll = salt % 1000 / 1000.0;
            if (phase == "select")
                return me.faction == "" && time - phaseAt > 900 + Hash(id) % 1400 ? new KombatIntent { command = Hash(id + ":0") % 2 == 1 ? CmdSchatten : CmdGarde } : default;
            int fwd = Sign(opp.x - me.x); double dx = Math.Abs(opp.x - me.x);
            // Finisher: walk to the distance, enter the fatality (about two thirds of the time), else a plain hit.
            if (phase == "finish")
            {
                if (winner != id || phaseAt < 0) return default;
                var fat = Fatalities[me.Faction]; bool wants = Hash(id + ":" + Js(phaseAt)) % 3 != 0; double since = time - phaseAt;
                if (!wants) return dx > 1.3 ? new KombatIntent { x = fwd } : since > 900 ? new KombatIntent { pressA = true } : default;
                if (dx > fat.max - .3) return new KombatIntent { x = fwd };
                if (dx < fat.min + .3) return new KombatIntent { x = -fwd };
                if (since < 1200) return default;
                // Each direction for 100 ms with a neutral gap, then the button.
                long beatNo = (long)Math.Floor((since - 1200) / 100) % (fat.seq.Length * 2 + 2);
                if (beatNo < fat.seq.Length * 2)
                {
                    if (beatNo % 2 == 1) return default;
                    int d = fat.seq[(int)(beatNo / 2)];
                    return d == 1 ? new KombatIntent { x = me.face } : d == 2 ? new KombatIntent { x = -me.face } : d == 3 ? new KombatIntent { y = 1 } : new KombatIntent { y = -1 };
                }
                return beatNo == fat.seq.Length * 2 ? (fat.button == "a" ? new KombatIntent { pressA = true } : new KombatIntent { pressB = true }) : default;
            }
            if (phase != "fight") return default;
            // Breaker when a combo hurts and the meter allows it.
            if (me.stun == "hit" && me.meter >= BreakerCost && me.combo >= 3 && roll < .3) return new KombatIntent { command = CmdBlock, ha = true };
            if (me.stun == "air" || me.stun == "down") return default;
            var oppDef = MoveOf(opp.act); double oppT = time - opp.actAt;
            // Defence: block a coming attack (crouching against lows), sometimes too late.
            bool threat = (oppDef?.hits != null && oppDef.hits.Any(box => oppT < box.to && box.from - oppT < 260))
                || shots.Any(shot => shot.owner == opp.id && Math.Abs(shot.x - me.x) < 4 && Sign(me.x - shot.x) == Sign(shot.vx));
            if (threat && dx < 3.2 + (shots.Count > 0 ? 2 : 0) && roll < .62)
            {
                bool low = oppDef?.hits != null && oppDef.hits.Any(box => box.level == "low");
                return new KombatIntent { ha = true, y = low ? 1 : 0 };
            }
            // Anti-air: uppercut against a jump-in.
            if (!opp.ground && opp.stun == "" && dx < 2.2 && opp.vy < 2 && roll < .55) return new KombatIntent { y = 1, pressA = true };
            if (me.act != "")
            {
                // Continue the chosen string inside the chain window.
                var def = MoveOf(me.act); var plan = BotStrings[me.Faction][salt % 3];
                if (def != null && (def.nextA != null || def.nextB != null) && time - me.actAt >= def.nextFrom)
                {
                    string next = plan.rest.FirstOrDefault(k => (k == "a" ? def.nextA : def.nextB) != null);
                    if (next != null && roll < .9) return next == "a" ? new KombatIntent { pressA = true } : new KombatIntent { pressB = true };
                }
                // Cancel a landed normal into a special now and then.
                if (def != null && !def.special && me.landed > 0 && roll > .82 && def.nextA == null && def.nextB == null) return new KombatIntent { command = CmdSpecial, x = fwd };
                return default;
            }
            if (me.stun != "") return default;
            // Presses on the bot's own beat (every 150 ms), walking in between.
            bool beat = ((long)Math.Floor(time / 50) + Hash(id)) % 3 == 0;
            if (me.meter >= MeterMax && dx < 2.2 && beat) return new KombatIntent { command = CmdSuper };
            if (dx > 4.2)
            {
                if (beat && roll < .18 && !shots.Any(shot => shot.owner == id)) return new KombatIntent { command = CmdSpecial };
                if (me.Faction == "schatten" && beat && roll > .93) return new KombatIntent { command = CmdSpecial, y = 1 };
                return new KombatIntent { x = fwd };
            }
            if (dx > 1.5)
            {
                if (beat && roll < .1) return new KombatIntent { command = CmdSpecial, x = -fwd };
                if (beat && roll > .92) return new KombatIntent { x = fwd, y = -1 };
                return new KombatIntent { x = fwd };
            }
            if (!beat) return roll < .2 ? new KombatIntent { x = -fwd * .6 } : default;
            if (opp.guard && roll < .35) return new KombatIntent { command = CmdThrow };
            if (roll < .14) return new KombatIntent { y = 1, pressB = true };
            if (roll < .22) return new KombatIntent { y = 1, pressA = true };
            var open = BotStrings[me.Faction][salt % 3];
            int x0 = open.dir == 1 ? fwd : open.dir == 2 ? -fwd : 0;
            return open.open == "a" ? new KombatIntent { x = x0, pressA = true } : new KombatIntent { x = x0, pressB = true };
        }
    }
}
