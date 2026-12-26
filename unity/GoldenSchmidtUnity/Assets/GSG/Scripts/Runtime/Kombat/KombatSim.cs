using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace GSG.Kombat
{
    /// <summary>Held input of one fighter: stick (x right, y down as on every device) and the held block button.</summary>
    public struct KombatInput { public double x, y; public bool ha, hb; }

    /// <summary>A bot's wish for the next step (port of BotIntent).</summary>
    public struct KombatIntent { public double x, y; public bool ha, hb, pressA, pressB; public int command; }

    public sealed class KombatImpact { public string by, move, cls; public double x, y; }
    public sealed class KombatEvent { public int seq; public double at; public string kind, text; public string[] ids; public KombatImpact hit; }

    /// <summary>One hit: a circle relative to the feet (x along the facing), active from…to ms into the move.</summary>
    public sealed class KombatHit
    {
        public double from, to, x, y, r, dmg, stun, block, push, chip;
        public string level;
        public double[] launch;
        public bool link;
        /// <summary>Knocks down; once up again the target stays dazed for this many ms (0: none).</summary>
        public double daze;
        /// <summary>First blow of an ulti: if it lands, the opponent is caught and the ulti runs to its end.</summary>
        public bool seize;
    }

    public sealed class KombatMove
    {
        public double ms;
        public KombatHit[] hits;
        /// <summary>Next move of a string for Schlag (a) or Tritt (b), pressed from <see cref="nextFrom"/> ms on.</summary>
        public string nextA, nextB; public double nextFrom;
        public string name;
        public double[] step, inv, rise;
        /// <summary>Air specials: dive speed along the facing and vertically; teleport above the opponent at <see cref="port"/> ms (-1: none).</summary>
        public double[] dive; public double port = -1;
        /// <summary>Air special that strikes the ground: highest speed towards the opponent (m/s) and when it lands, from any height (ms).</summary>
        public double[] slam;
        /// <summary>Dash: from this ms on any press or the held block ends the move early (-1: never).</summary>
        public double cancel = -1;
        public bool low, air, special;
        /// <summary>An ulti after its first blow: its hits need no contact, each lands at <c>from</c> ms on the caught opponent.</summary>
        public bool ulti;
        public string shotKind; public double shotAt;
    }

    /// <summary>A projectile (SHOTS in the rules). life/arm 0: none; spawn 0: 0.7 m in front; pull -1: no pull; strong: clears an ordinary one and goes on.</summary>
    public sealed class KombatShotDef
    {
        public double speed, r, y; public KombatHit hit;
        public double life, spawn, arm, pull = -1; public bool target, strong;
    }

    public sealed class KombatQueued { public string k; public double x, y, at; /* Spezial pressed with the block */ public bool boost; }
    public sealed class KombatDirAt { public int d; public double at; }

    public sealed class Kombatant
    {
        public string id; public int slot;
        public string faction = "";
        public double x, y, vx, vy; public int face;
        public bool ground, crouch, guard, airUsed;
        public double hp, meter, dealt; public int rounds; public bool fatality;
        /// <summary>A dodge that counts at this moment unless the blow still lands (−1: none), and when the last one began.</summary>
        public double dodgeAt = -1, dodgedAt = -1e9;
        /// <summary>The comeback was announced in this fight.</summary>
        public bool comeback;
        /// <summary>Combo scaling of the running ulti, fixed at its first blow.</summary>
        public double force = 1;
        /// <summary>Hit by a super in this combo: no breaker until the fighter is on the ground again.</summary>
        public bool noBreak;
        public string act = ""; public double actAt;
        /// <summary>The running special is boosted; last time the block was held.</summary>
        public bool boost; public double blockAt = -1e9;
        public string stun = ""; public double stunUntil, invUntil;
        public int combo, juggle;
        public double hurtAt;
        /// <summary>Giftwolke: daze waiting until the fighter is up again, end of the running daze, end of the protection against the next one.</summary>
        public double gassed, dazedUntil, gasSafeUntil;
        public List<string> hitIds = new List<string>(); public int landed, blocked;
        public bool fired;
        public List<KombatDirAt> hist = new List<KombatDirAt>(); public int dir;
        public List<KombatQueued> queue = new List<KombatQueued>();
        public string Faction => faction == "" ? "garde" : faction;
    }

    public sealed class KombatShot { public int id; public string kind, owner; public double x, y, vx, born; public bool boost; }

    /// <summary>
    /// Golden Kombat rules: a line-by-line port of shared/matches/goldenKombat.ts (and the framework
    /// parts it uses: 50 ms steps, seeded random, events, bots). Doubles as in JavaScript, so the Unity
    /// test area and the drawing of room snapshots move like the room. scripts/unity-kombat-sim-test
    /// compares it with the TypeScript rules.
    /// </summary>
    public sealed partial class KombatSim
    {
        // Numbers and tables (moves, shots, factions, fatalities, input slots, bot strings): KombatData.g.cs, written from the TypeScript rules.
        public sealed class FatalityDef { public string id, name; public int[] seq; public string button, range; public double min, max, ms = FatalityMs; }
        public static string ActFor(string faction, string slot) => ActBySlot[faction == "" ? "garde" : faction][slot];
        /// <summary>Double tap of a side: dash forward or evade step back.</summary>
        public static bool IsStep(string act) => IsDash(act) || IsEvade(act);
        static bool IsEvade(string act) => act == "gEvade" || act == "sEvade" || act == "fEvade";
        static bool IsDash(string act) => act == "gDash" || act == "sDash" || act == "fDash";
        public static bool IsUlti(string act) => act == "gUlti" || act == "sUlti" || act == "fUlti";
        static bool IsSuper(string act) => IsUlti(act) || act == "gSuper" || act == "sSuper" || act == "fSuper";
        /// <summary>Rising blows that end with the landing.</summary>
        public static bool IsRiser(string act) => act == "gSturz" || act == "fHaken";
        /// <summary>Teleports on the ground, behind the opponent.</summary>
        public static bool IsWarp(string act) => act == "sSchritt" || act == "fSprung";
        /// <summary>The fatality that ended this match, once there is a winner (fatalityOf in the rules).</summary>
        public FatalityDef Finisher()
        {
            var by = finisher == "fatality" && winner != null ? ById(winner) : null;
            return by == null ? null : Fatalities[by.Faction].FirstOrDefault(f => f.id == fatality) ?? Fatalities[by.Faction][0];
        }
        public static KombatMove MoveOf(string act, bool boost = false) => string.IsNullOrEmpty(act) ? null
            : boost && BoostMoves.TryGetValue(act, out var strong) ? strong : Moves.TryGetValue(act, out var m) ? m : null;
        /// <summary>The move a fighter is in, in its boosted version if paid for.</summary>
        public static KombatMove DefOf(Kombatant me) => MoveOf(me.act, me.boost);
        /// <summary>Data of a projectile, in its boosted version if thrown so.</summary>
        public static KombatShotDef ShotOf(string kind, bool boost) => (boost ? BoostShots : Shots)[kind];
        public static bool SuperReady(Kombatant me) => me.meter >= MeterMax;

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
        /// <summary>Which fatality runs (null on older hosts: the first one of the faction).</summary>
        public string fatality;
        public bool decided, done;
        public double time;
        public readonly List<KombatEvent> events = new List<KombatEvent>();
        int eventSeq;
        uint rng;
        readonly uint seed;

        public KombatSim(IList<string> ids, uint seed, IList<string> figures = null)
        {
            this.seed = seed;
            rng = seed ^ 0x9e3779b9u;
            gone = new bool[ids.Count];
            inputs = new KombatInput[ids.Count];
            for (int i = 0; i < ids.Count; i++)
            {
                var me = NewFighter(ids[i], i);
                // Figures with fixed skills skip the pick.
                if (figures?[i] != null && FigureFaction.TryGetValue(figures[i], out var own)) me.faction = own;
                players.Add(me);
            }
            order = CombatKit.IdOrder(players.Select(p => p.id).ToList());
        }

        public Kombatant ById(string id) => players.Find(p => p.id == id);
        public Kombatant OpponentOf(string id) => players.Find(o => o.id != id);
        public bool Fighting => phase == "fight" || phase == "finish";
        static bool Free(Kombatant me) => me.act == "" && me.stun == "";
        /// <summary>The command that picks a faction.</summary>
        public static int CommandOf(string faction) => faction == "garde" ? CmdGarde : faction == "schatten" ? CmdSchatten : CmdFlammen;
        public static bool IsThrow(string act) => act == "gThrow" || act == "sThrow" || act == "fThrow";

        double Random() { rng = unchecked(rng * 1664525u + 1013904223u); return rng / 4294967296.0; }

        static KombatImpact Impact(Kombatant by, Kombatant target, string move, string cls, double x, double y)
        {
            static double Cm(double v) => Math.Floor(v * 100 + .5) / 100;
            return new KombatImpact {
                by = by.id, move = move, cls = cls,
                x = Cm(Math.Clamp(x, target.x - HalfW, target.x + HalfW)),
                y = Cm(Math.Clamp(y, target.y, target.y + HurtHeight(target)))
            };
        }

        void Emit(string kind, string text, params string[] ids) => Emit(kind, text, null, ids);
        void Emit(string kind, string text, KombatImpact hit, params string[] ids)
        {
            events.Add(new KombatEvent { seq = ++eventSeq, at = time, kind = kind, text = text, ids = ids, hit = hit });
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

        /// <summary>Stick to a relative direction (profile „Duell“: 1 forward, 2 back, 3 down, 4 up): the dominant axis wins, a light touch is neutral.</summary>
        public static int AttackDirection(double x, double y, int face)
        {
            int dir = DirOf(x, y, face);
            if (dir == 0 || !CombatKit.PlatformHigh(x, -Math.Abs(y))) return dir;
            return (y < 0 ? 5 : 7) + (x * face < 0 ? 1 : 0);
        }

        public static int DirOf(double x, double y, int face) => CombatKit.DuelDir(x, y, face);

        static Kombatant NewFighter(string id, int slot) => new Kombatant
        {
            id = id, slot = slot, x = slot == 0 ? -StartX : StartX, face = slot == 0 ? 1 : -1, ground = true, hp = Hp, hurtAt = -1e9
        };

        static void StartAct(Kombatant me, string act, double now) { EndAct(me); me.act = act; me.actAt = now; }
        static void EndAct(Kombatant me) { me.act = ""; me.boost = false; me.hitIds.Clear(); me.landed = 0; me.blocked = 0; me.fired = false; }

        /// <summary>Starts a special, boosted when pressed with the block and the meter pays for it.</summary>
        void StartSpecial(Kombatant me, string act, bool boost, double now)
        {
            StartAct(me, act, now);
            if (!boost || me.meter < BoostCost) return;
            me.boost = true; me.meter -= BoostCost;
            Emit("boost", "", me.id);
        }

        public static bool Invulnerable(Kombatant me, double now)
        {
            if (now < me.invUntil || me.stun == "down" || me.stun == "ko" || me.stun == "fatal") return true;
            var inv = DefOf(me)?.inv;
            return inv != null && CombatKit.InWindow(now - me.actAt, inv[0], inv[1]);
        }
        public static bool Ducking(Kombatant me) => me.ground && (me.crouch || (DefOf(me)?.low ?? false));
        static double HurtHeight(Kombatant me) => Ducking(me) ? Crouch : Height;
        static bool Touches(Kombatant o, double cx, double cy, double r) => Touches(o.x, o.y, HurtHeight(o), cx, cy, r);
        static bool Touches(double x, double y, double height, double cx, double cy, double r)
        {
            double nx = Math.Max(x - HalfW, Math.Min(cx, x + HalfW)), ny = Math.Max(y, Math.Min(cy, y + height));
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
                me.gassed = 0; me.dazedUntil = 0; me.gasSafeUntil = 0; me.noBreak = false;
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
                        foreach (int i in order) if (players[i].faction == "") players[i].faction = FreeFactions[(int)Math.Floor(Random() * FreeFactions.Length)];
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
                    if (since >= Finisher().ms) { SetPhase("end", now); Emit("win", "", winner); }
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
            // Throw escape: in a grip the throw button frees both, wherever it waits in the queue.
            int escape = me.stun == "held" ? me.queue.FindIndex(q => q.k == "th") : -1;
            if (escape >= 0) { me.queue.RemoveAt(escape); EscapeThrow(opp, me, now); }
            while (me.queue.Count > 0)
            {
                var q = me.queue[0]; int dir = DirOf(q.x, q.y, me.face);
                // Breaker: block tap while taking a combo, paid with half the meter.
                if (q.k == "bl")
                {
                    me.queue.RemoveAt(0);
                    if ((me.stun == "hit" || me.stun == "air") && !me.noBreak && me.meter >= BreakerCost && phase == "fight") Breaker(me, opp, now);
                    continue;
                }
                var def = DefOf(me); double t = now - me.actAt; bool open = def != null && def.cancel >= 0 && t >= def.cancel;
                // A dash that has to wait never holds up a later press.
                if (q.k == "dash" && me.queue.Count > 1 && (me.stun != "" || !me.ground || (me.act != "" && !open))) { me.queue.RemoveAt(0); continue; }
                if (me.stun != "" || !Fighting) return;
                // Strings: the next button inside the chain window continues the move (also on whiff or block).
                string next = def == null ? null : q.k == "a" ? def.nextA : q.k == "b" ? def.nextB : null;
                if (q.k == "attack" && def != null)
                    next = def.nextA != null && def.nextB != null && AttackDirection(q.x, q.y, me.face) == 1
                        ? def.nextB : def.nextA ?? def.nextB;
                if (next != null && t >= def.nextFrom)
                {
                    me.queue.RemoveAt(0); StartAct(me, next, now); continue;
                }
                // Specials and the super cancel a normal that connected.
                bool cancel = (q.k == "sp" || q.k == "sp2" || q.k == "su") && def != null && !def.special && !def.air && !IsThrow(me.act) && me.landed + me.blocked > 0;
                if (me.act != "" && !cancel && !open) return;
                me.queue.RemoveAt(0);
                if (me.act != "") EndAct(me);
                StartPress(me, opp, q, dir, now);
            }
        }

        /// <summary>A neutral opener of the attack button whose direction came a moment after the tap becomes that direction's move, from the same start (lateAim).</summary>
        void ApplyLateAim(Kombatant me, double x, double y, double now)
        {
            if (me.stun != "" || now - me.actAt > LateAim || me.hitIds.Count > 0) return;
            bool ground = me.ground && me.act == SlotAct(me, "S1"), air = !me.ground && me.act == SlotAct(me, "JS");
            int d = ground || air ? AttackDirection(x, y, me.face) : 0;
            if (d == 0) return;
            string slot = (ground ? AttackSlots : AirSlots)[d], act = SlotAct(me, slot);
            if (act == me.act) return;
            me.act = act;
            if (ground) me.crouch = slot == "DS" || slot == "DT";
        }

        void StartPress(Kombatant me, Kombatant opp, KombatQueued q, int dir, double now)
        {
            if (q.k == "jump")
            {
                if (me.ground && !me.guard) Jump(me, q.x);
                return;
            }
            if (q.k == "dash")
            {
                // Not during the finisher: there a doubled direction belongs to the fatality.
                if (!me.ground || phase != "fight" || Math.Abs(q.x) <= .3) return;
                me.crouch = false; me.guard = false;
                StartAct(me, SlotAct(me, Sign(q.x) == me.face ? "Dash" : "Evade"), now);
                return;
            }
            if (phase == "finish" && winner == me.id && phaseAt >= 0 && (q.k == "attack" || q.k == "sp2")
                && TryFatality(me, opp, q.k == "attack" ? "a" : "b", now)) return;
            if (q.k == "attack")
            {
                if (!me.ground && me.airUsed) return;
                string slot = (me.ground ? AttackSlots : AirSlots)[AttackDirection(q.x, q.y, me.face)];
                if (!me.ground) me.airUsed = true;
                me.crouch = slot == "DS" || slot == "DT";
                StartAct(me, SlotAct(me, slot), now);
                return;
            }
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
            if (!me.ground)
            {
                // Spezial in the air: one air action per jump, like a jump attack.
                if ((q.k == "sp" || q.k == "sp2") && !me.airUsed) { me.airUsed = true; StartSpecial(me, SlotAct(me, dir == 3 ? "AirDown" : "Air"), q.boost, now); }
                return;
            }
            me.crouch = false;
            if (q.k == "th") { StartAct(me, SlotAct(me, "Throw"), now); return; }
            if (q.k == "su")
            {
                if (!SuperReady(me)) return;
                me.meter = 0;
                StartAct(me, SlotAct(me, "Super"), now);
                Emit("super", "", me.id);
                return;
            }
            // Spezial: the direction picks one of five; a projectile only while none of one's own flies.
            string special = dir == 1 ? "Fwd" : dir == 2 ? "Back" : dir == 3 ? "Down" : dir == 4 ? "Up" : "Shot";
            string act = SlotAct(me, special);
            if (MoveOf(act)?.shotKind != null && shots.Any(shot => shot.owner == me.id)) return;
            StartSpecial(me, act, q.boost, now);
        }

        bool TryFatality(Kombatant me, Kombatant opp, string button, double now)
        {
            double dist = Math.Abs(opp.x - me.x);
            var recent = me.hist.Where(h => now - h.at <= HistoryMs).Select(h => h.d).ToList();
            var def = Fatalities[me.Faction].FirstOrDefault(f => button == f.button && dist >= f.min && dist <= f.max
                && recent.Count >= f.seq.Length && recent.Skip(recent.Count - f.seq.Length).SequenceEqual(f.seq));
            if (def == null) return false;
            me.fatality = true; me.queue = new List<KombatQueued>(); me.vx = 0; StartAct(me, "fatality", now);
            opp.stun = "fatal"; opp.vx = 0;
            finisher = "fatality"; fatality = def.id;
            SetPhase("fatality", now);
            Emit("fatality", "", me.id, opp.id);
            return true;
        }

        static void Jump(Kombatant me, double x)
        {
            me.ground = false; me.vy = JumpVy; me.airUsed = false; me.crouch = false; me.guard = false;
            me.vx = Math.Abs(x) > .3 ? Sign(x) * JumpVx : 0;
        }

        void Breaker(Kombatant me, Kombatant opp, double now)
        {
            me.meter -= BreakerCost; me.stun = ""; me.combo = 0; me.vx = 0; StartAct(me, "breaker", now);
            int away = Sign(opp.x - me.x);
            // The attacker is knocked back and loses the rest of the string.
            EndAct(opp); opp.queue = new List<KombatQueued>();
            opp.vx = away * 9; opp.stun = "hit"; opp.stunUntil = now + 450;
            Emit("breaker", "", Impact(me, me, "breaker", "break", me.x, me.y + 1), me.id);
        }

        /// <summary>One sub-step of movement for a fighter during a fight phase.</summary>
        void MoveFighter(int index, Kombatant me, Kombatant opp, double now, double h)
        {
            var input = gone[index] ? default : inputs[index];
            bool controlled = phase == "fight" || (phase == "finish" && winner == me.id && phaseAt >= 0);
            if (input.ha) me.blockAt = now;
            // Stuns run out.
            if ((me.stun == "hit" || me.stun == "block") && now >= me.stunUntil) me.stun = "";
            if (me.stun == "down" && now >= me.stunUntil) { me.stun = ""; StartAct(me, "getup", now); }
            if (me.stun == "" && me.act == "") { me.combo = 0; me.noBreak = false; }
            // A grip stops the thrower's move clock until the throw lands or is escaped.
            if (opp.stun == "held" && IsThrow(me.act) && me.fired) me.actAt += h * 1000;
            // Moves end (jump attacks on landing).
            var def = DefOf(me);
            if (def != null && now - me.actAt >= def.ms && !(def.air && !me.ground))
            {
                bool up = me.act == "getup";
                EndAct(me);
                // Giftwolke: up again, but dazed.
                if (up && me.gassed > 0) { me.stun = "hit"; me.stunUntil = me.dazedUntil = now + me.gassed; me.gasSafeUntil = now + GasSafe; me.gassed = 0; Emit("dazed", "", me.id); }
            }
            else if (def != null && def.cancel >= 0 && now - me.actAt >= def.cancel && controlled && input.ha) EndAct(me);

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

            if (controlled) { HandleQueue(me, opp, now); if (input.hb) ApplyLateAim(me, input.x, input.y, now); }
            else me.queue = new List<KombatQueued>();
            ActEffects(me, opp, now);

            // Horizontal motion.
            double t = now - me.actAt; var d = DefOf(me);
            if (me.ground)
            {
                if (Free(me) && controlled && !me.guard && !me.crouch && input.y >= -.55 && Math.Abs(input.x) > .3)
                {
                    bool forward = Sign(input.x) == me.face;
                    me.vx = Sign(input.x) * (forward ? Walk(me.Faction) : Back(me.Faction));
                }
                else if (d?.step != null && CombatKit.InWindow(t, d.step[0], d.step[1])) me.vx = me.face * d.step[2];
                else me.vx = Approach(me.vx, 0, Friction * h);
                if (Free(me) && controlled && !me.guard && !input.hb && input.y < -.55) Jump(me, input.x);
            }
            // A dash stops at the opponent instead of pushing them along.
            if (IsDash(me.act) && me.ground && opp.y < Height * .75 && (opp.x - me.x) * me.face > 0 && Math.Abs(opp.x - me.x) <= HalfW * 2 + .05) me.vx = 0;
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
            var def = DefOf(me);
            if ((def != null && def.air) || IsRiser(me.act)) StartAct(me, "land", now);
        }

        /// <summary>Projectiles and the teleport at their moment in the move (throws: ResolveThrows).</summary>
        void ActEffects(Kombatant me, Kombatant opp, double now)
        {
            double t = now - me.actAt; var def = DefOf(me);
            if (def == null || me.fired) return;
            if (def.shotKind != null && t >= def.shotAt)
            {
                me.fired = true;
                var shot = ShotOf(def.shotKind, me.boost);
                double lo = ArenaX0 + .3, hi = ArenaX1 - .3, ahead = me.x + me.face * (shot.spawn > 0 ? shot.spawn : .7);
                double x = shot.target ? opp.x : shot.speed != 0 ? ahead : Math.Max(lo, Math.Min(hi, ahead));
                shots.Add(new KombatShot { id = nextId++, kind = def.shotKind, owner = me.id, x = x, y = shot.y, vx = me.face * shot.speed, born = now, boost = me.boost });
                Emit("shot", "", me.id);
            }
            else if (def.dive != null)
            {
                me.fired = true;
                me.vx = me.face * def.dive[0]; me.vy = def.dive[1];
            }
            else if (def.slam != null)
            {
                me.fired = true;
                // Down in front of the opponent, not past them.
                double time = def.slam[1] / 1000, dx = opp.x - me.x;
                if (Math.Abs(dx) > .05) me.face = Sign(dx);
                me.vx = me.face * Math.Min(def.slam[0], Math.Max(0, Math.Abs(dx) - .8) / time);
                me.vy = Gravity * time / 2 - me.y / time; me.ground = false;
            }
            else if (def.port >= 0 && t >= def.port)
            {
                me.fired = true;
                // Appear above the opponent, a little on one's own side, and drop.
                int side = Sign(opp.x - me.x); double lo = ArenaX0 + HalfW, hi = ArenaX1 - HalfW;
                me.x = Math.Max(lo, Math.Min(hi, opp.x - side * .35)); me.y = Math.Max(me.y, 2.6); me.vy = -1; me.vx = 0; me.ground = false;
                me.face = Sign(opp.x - me.x);
                Emit("teleport", "", me.id);
            }
            else if (IsWarp(me.act) && t >= WarpAt)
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

        /// <summary>Says once per fight that <see cref="ComebackGain"/> counts from here.</summary>
        void Comeback(Kombatant me)
        {
            if (me.comeback || me.hp <= 0 || me.hp >= ComebackHp) return;
            me.comeback = true;
            Emit("comeback", "Comeback", me.id);
        }

        /// <summary>The dodged blow is past.</summary>
        void Dodge(Kombatant me, double now)
        {
            if (me.dodgeAt < 0 || now < me.dodgeAt) return;
            me.dodgeAt = -1;
            Charge(me, GainDodge);
            Emit("dodge", "Ausgewichen", me.id);
        }

        /// <summary>Fills the meter for a good action of one's own, faster in the comeback.</summary>
        static void Charge(Kombatant me, double amount) => me.meter = Math.Min(MeterMax, me.meter + amount * (me.hp < ComebackHp ? ComebackGain : 1));

        /// <summary>Out of the way by one's own doing: in the air, ducked, or in the untouchable part of an evade step or teleport nobody paid for.</summary>
        static bool Evading(Kombatant me, double now) => me.stun == "" && !me.boost && !IsSuper(me.act)
            && (!me.ground || Ducking(me) || ((IsEvade(me.act) || IsWarp(me.act)) && Invulnerable(me, now)));

        /// <summary>A blow that would have touched the fighter standing there is on its way past; it counts as dodged at <paramref name="until"/>.</summary>
        static void Evade(Kombatant me, double cx, double cy, double r, double now, double until)
        {
            if (me.dodgeAt >= 0 || now - me.dodgedAt < DodgeEvery || !Evading(me, now)) return;
            if (!Touches(me.x, 0, Height, cx, cy, r)) return;
            me.dodgedAt = now; me.dodgeAt = until;
        }

        void Damage(Kombatant by, Kombatant o, double amount, double now, string act = null, bool paid = false)
        {
            act ??= by.act;
            double dealt = Math.Min(o.hp, amount);
            o.hp = Math.Max(0, o.hp - amount); o.hurtAt = now;
            by.dealt += dealt;
            // What the meter paid for does not refill it: the super (act: the move that hit) and boosted specials (paid).
            if (!IsSuper(act) && !paid) Charge(by, amount * GainDamage);
        }

        /// <summary>Combo scaling: full damage for two hits, then −10 % per hit down to half.</summary>
        static double ScaleOf(int combo) => combo < 2 ? 1 : Math.Max(.5, 1 - (combo - 1) * .1);

        /// <summary>A hit box or projectile touching the opponent in this sub-step, with the attacker's move at that moment; without an attacker two projectiles cancelled.</summary>
        sealed class Contact { public Kombatant by, o; public KombatHit h; public int dirX; public bool projectile, boost; public string act = "", name, shot; public double x, y; public KombatImpact impact; }

        /// <summary>Contacts of the current sub-step in canonical order: attackers by id, then projectiles by id.</summary>
        readonly List<Contact> contacts = new List<Contact>();

        /// <summary>
        /// Throws whose moment came, judged together against the state before any of them (resolveThrows in
        /// the rules: a mutual throw trades, a throw beats a strike of the same sub-step).
        /// </summary>
        void ResolveThrows(double now)
        {
            // Grips whose time ran out.
            foreach (int i in order)
            {
                var held = players[i];
                if (!gone[i] && held.stun == "held" && now >= held.stunUntil) LandThrow(OpponentOf(held.id), held, now);
            }
            List<(Kombatant me, Kombatant opp)> grabs = null;
            foreach (int i in order)
            {
                var me = players[i];
                if (gone[i] || me.stun == "ko" || me.stun == "fatal" || !IsThrow(me.act) || me.fired || now - me.actAt < ThrowAt) continue;
                me.fired = true;
                var opp = OpponentOf(me.id);
                bool reach = Math.Abs(opp.x - me.x) <= ThrowRange && opp.ground && Math.Abs(opp.y - me.y) < .3;
                if (reach && !Invulnerable(opp, now) && (opp.stun == "" || opp.stun == "block")) (grabs ??= new List<(Kombatant, Kombatant)>()).Add((me, opp));
            }
            if (grabs == null) return;
            foreach (var (me, opp) in grabs)
            {
                bool mutual = grabs.Any(other => other.me == opp);
                if (mutual && string.CompareOrdinal(me.id, opp.id) > 0) continue;
                if (mutual || (IsThrow(opp.act) && !opp.fired) || opp.queue.Any(q => q.k == "th")) EscapeThrow(me, opp, now, mutual);
                else Grip(me, opp, now);
            }
        }

        /// <summary>The grip: the grabbed fighter is held, nothing else touches either of them until the throw lands or is escaped.</summary>
        void Grip(Kombatant me, Kombatant opp, double now)
        {
            EndAct(opp); opp.queue = new List<KombatQueued>(); opp.guard = false; opp.crouch = false; opp.vx = 0; me.vx = 0; opp.dodgeAt = -1;
            opp.stun = "held"; opp.stunUntil = now + GrabMs;
            me.invUntil = opp.invUntil = now + GrabMs;
            Emit("grab", "", opp.id, me.id);
        }

        /// <summary>
        /// The first blow of an ulti landed (seize in the rules): the opponent is caught until the last one. Nothing touches
        /// either of them meanwhile, no press frees the caught fighter, and the round clock stands still.
        /// </summary>
        void Seize(Contact c, double now)
        {
            var by = c.by; var o = c.o; string act = by.Faction == "garde" ? "gUlti" : by.Faction == "schatten" ? "sUlti" : "fUlti";
            var blows = Moves[act].hits; int side = c.dirX; double scale = ScaleOf(o.combo), lo = ArenaX0 + HalfW, hi = ArenaX1 - HalfW;
            EndAct(o); o.queue = new List<KombatQueued>(); o.gassed = 0; o.dazedUntil = 0;
            Damage(by, o, Math.Min(Math.Max(1, Round(c.h.dmg * scale)), Math.Max(0, o.hp - 1)), now, c.act);
            StartAct(by, act, now); by.force = scale; by.queue = new List<KombatQueued>(); by.face = side; o.face = -side;
            // At a wall the attacker makes room.
            o.x = Math.Max(lo, Math.Min(hi, by.x + side * UltiGap)); by.x = o.x - side * UltiGap;
            foreach (var f in new[] { by, o }) { f.y = 0; f.vx = 0; f.vy = 0; f.ground = true; f.crouch = false; f.guard = false; }
            o.stun = "ulti"; o.stunUntil = now + blows[blows.Length - 1].from; o.invUntil = o.stunUntil; o.noBreak = true; o.juggle = 0; o.combo++;
            shots = new List<KombatShot>();
            Emit("bighit", "", c.impact, o.id);
            Emit("ulti", "", by.id, o.id);
        }

        /// <summary>The blows of a running ulti (resolveUlti in the rules). Before the last one the caught fighter keeps one point of energy.</summary>
        void ResolveUlti(double now)
        {
            bool struck = false;
            foreach (int n in order)
            {
                var me = players[n]; var o = OpponentOf(me.id);
                if (!IsUlti(me.act) || o == null || o.stun != "ulti") continue;
                var blows = DefOf(me).hits;
                for (int i = 0; i < blows.Length; i++)
                {
                    var h = blows[i]; bool last = i == blows.Length - 1; string key = o.id + ":" + i;
                    if (now - me.actAt < h.from || me.hitIds.Contains(key)) continue;
                    me.hitIds.Add(key); me.landed++; struck = true;
                    double dmg = Math.Max(1, Round(h.dmg * me.force)); var mark = Impact(me, o, me.act, last ? "heavy" : "medium", o.x, o.y + 1.2);
                    Damage(me, o, last ? dmg : Math.Min(dmg, Math.Max(0, o.hp - 1)), now);
                    o.combo++;
                    if (last) { o.stun = "air"; o.ground = false; o.y = .05; o.vx = me.face * h.launch[0]; o.vy = h.launch[1]; o.juggle = 3; o.invUntil = now; }
                    Emit(last ? "bighit" : "hit", "", mark, o.id);
                }
            }
            if (struck) CheckKo(now);
        }

        void LandThrow(Kombatant me, Kombatant opp, double now)
        {
            string act = me.act;
            opp.stun = "";
            if (!Fighting || !IsThrow(act)) return;
            int face = me.face; bool over = act == "gThrow"; var hit = Impact(me, opp, act, "heavy", me.x, me.y + 1.15);
            if (over) opp.x = Math.Max(ArenaX0 + HalfW, Math.Min(ArenaX1 - HalfW, me.x - face * 1.1));
            Damage(me, opp, act == "sThrow" ? 11 : 12, now, act);
            opp.combo++;
            opp.ground = false; opp.y = .05; opp.vy = over ? 7 : 6; opp.vx = (over ? -face : face) * (over ? 3 : 5); opp.stun = "air"; opp.juggle = 3;
            Emit("throw", "", hit, opp.id);
            CheckKo(now);
        }

        /// <summary>An escaped throw: both let go and slide apart; <paramref name="me"/> threw, <paramref name="opp"/> was grabbed.</summary>
        void EscapeThrow(Kombatant me, Kombatant opp, double now, bool mutual = false)
        {
            var hit = Impact(me, opp, me.act, "break", me.x, me.y + 1.15); int face = me.face;
            foreach (var f in new[] { me, opp })
            {
                EndAct(f); f.queue = new List<KombatQueued>(); f.guard = false; f.crouch = false;
                f.stun = "block"; f.stunUntil = now + EscapeMs; f.invUntil = now;
            }
            me.vx = -face * 6; opp.vx = face * 6;
            if (!mutual) Charge(opp, GainDodge);
            Emit("escape", "Wurf gelöst", hit, opp.id, me.id);
        }

        /// <summary>The Goldschild catches hits now; boosted sooner and longer.</summary>
        public static bool Shielded(Kombatant o, double now) => o.act == "gSchild"
            && CombatKit.InWindow(now - o.actAt, o.boost ? BoostParryFrom : ParryFrom, o.boost ? BoostParryTo : ParryTo);

        /// <summary>Collects the active hit boxes touching the opponent; each box hits once per move, link hits only after a landed one.</summary>
        void CollectMelee(Kombatant a, Kombatant b, double now)
        {
            foreach (var me in new[] { a, b })
            {
                var o = me == a ? b : a; var def = DefOf(me); double t = now - me.actAt;
                if (def?.hits == null || def.ulti || me.stun != "" || (phase == "finish" && o.stun != "dizzy")) continue;
                if (o.stun == "ko" || o.stun == "fatal") continue;
                bool safe = Invulnerable(o, now);
                for (int i = 0; i < def.hits.Length; i++)
                {
                    var box = def.hits[i]; string key = o.id + ":" + i;
                    if (!CombatKit.InWindow(t, box.from, box.to) || me.hitIds.Contains(key)) continue;
                    if (box.link && me.landed == 0) continue;
                    double cx = me.x + me.face * box.x, cy = me.y + box.y;
                    if (safe || !Touches(o, cx, cy, box.r)) { Evade(o, cx, cy, box.r, now, me.actAt + box.to); continue; }
                    me.hitIds.Add(key);
                    contacts.Add(new Contact { by = me, o = o, h = box, dirX = me.face, boost = me.boost, act = me.act, name = def.name, x = cx, y = cy });
                }
            }
        }

        /// <summary>Moves projectiles: two meeting cancel each other, a strong one clears an ordinary one; a hit joins the sub-step's contacts.</summary>
        void MoveShots(double now, double h)
        {
            var list = shots; var removed = new HashSet<KombatShot>();
            foreach (var shot in list) shot.x += shot.vx * h;
            foreach (var shot in list)
            {
                if (removed.Contains(shot)) continue;
                var def = ShotOf(shot.kind, shot.boost);
                if (shot.x < ArenaX0 - .5 || shot.x > ArenaX1 + .5 || (def.life > 0 && now - shot.born >= def.life)) { removed.Add(shot); continue; }
                if (def.arm > 0 && now - shot.born < def.arm) continue;
                var clash = def.target ? null : list.Find(o => o != shot && !removed.Contains(o) && o.owner != shot.owner && !Shots[o.kind].target && Math.Abs(o.x - shot.x) < ShotOf(o.kind, o.boost).r + def.r);
                if (clash != null)
                {
                    bool other = ShotOf(clash.kind, clash.boost).strong, wins = def.strong && !other;
                    if (!wins) removed.Add(shot);
                    if (!other || def.strong) removed.Add(clash);
                    contacts.Add(new Contact());
                    if (!wins) continue;
                }
                var owner = ById(shot.owner); var o = OpponentOf(shot.owner);
                if (o == null || owner == null || !Fighting || o.stun == "ko" || o.stun == "fatal" || (phase == "finish" && o.stun != "dizzy")) continue;
                if (Invulnerable(o, now) || !Touches(o, shot.x, shot.y, def.r)) Evade(o, shot.x, shot.y, def.r, now, now + DodgeShot);
                else
                {
                    removed.Add(shot);
                    // A standing shot pushes away from where it stands.
                    int dirX = shot.vx > 0 ? 1 : shot.vx < 0 ? -1 : o.x >= shot.x ? 1 : -1;
                    contacts.Add(new Contact { by = owner, o = o, h = def.hit, dirX = dirX, projectile = true, boost = shot.boost, act = owner.act, shot = shot.kind, x = shot.x, y = shot.y });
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
                // Touched after all: nothing was dodged.
                o.dodgeAt = -1;
                if (Shielded(o, now)) outcome[i] = "parry";
                else if (o.stun == "dizzy") outcome[i] = "finish";
                else
                {
                    bool stands = !Ducking(o);
                    outcome[i] = o.guard && o.ground && (h.level == "high" || h.level == "mid" || (h.level == "low" && !stands) || (h.level == "over" && stands)) ? "block" : "hit";
                }
                var cls = outcome[i] == "parry" ? "parry" : outcome[i] == "block" ? "block"
                    : outcome[i] == "finish" || h.launch != null || h.dmg >= 10 ? "heavy" : h.dmg <= 5 ? "light" : "medium";
                c.impact = Impact(c.by, o, c.shot ?? c.act, cls, c.x, c.y);
            }
            // The first blow of an ulti takes the opponent out of everything else. Two at once only trade.
            int caught = -1, many = 0;
            for (int i = 0; i < n; i++) if (list[i].o != null && list[i].h.seize && outcome[i] == "hit") { caught = i; many++; }
            if (many == 1) { Seize(list[caught], now); return; }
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
                    bool boost = o.boost;
                    StartAct(o, "gKonter", now);
                    o.boost = boost;
                    if (!boost) Charge(o, GainParry);
                    Emit("parry", "", c.impact, o.id);
                    if (!c.projectile)
                    {
                        EndAct(by); by.queue = new List<KombatQueued>();
                        Damage(o, by, boost ? BoostCounterDmg : CounterDmg, now, "gKonter", boost); by.combo = 1;
                        by.ground = false; by.y = Math.Max(by.y, .05); by.vy = 9; by.vx = -dirX * 4; by.stun = "air"; by.juggle = 2;
                        Emit("hit", "", Impact(o, by, "gKonter", "heavy", o.x, o.y + 1.25), by.id);
                    }
                    continue;
                }
                if (outcome[i] == "finish")
                {
                    // Dizzy loser: any hit finishes the fight.
                    o.stun = "air"; o.ground = false; o.y = .05; o.vy = 7; o.vx = dirX * 5; o.hurtAt = now; o.hp = 0;
                    finisher = "hit";
                    SetPhase("end", now);
                    Emit("finished", "", c.impact, by.id, o.id);
                    if (c.name != null && o.combo >= 3) Emit("combo", c.name, by.id);
                    return;
                }
                if (outcome[i] == "block")
                {
                    o.stun = "block"; o.stunUntil = now + h.block; o.vx = dirX * h.push * .7;
                    if (h.chip > 0) { double chip = Math.Max(1, Round(h.dmg * h.chip)); o.hp = Math.Max(1, o.hp - chip); o.hurtAt = now; }
                    Charge(o, GainBlock);
                    Emit("block", "", c.impact, o.id);
                    // A blocked first blow is the end of the ulti: the attacker bounces off and stands open.
                    if (h.seize && by.stun == "")
                    {
                        EndAct(by); by.queue = new List<KombatQueued>();
                        by.stun = "hit"; by.stunUntil = now + UltiRecoil; by.noBreak = true; by.vx = -dirX * 6;
                        Emit("ultistop", "Ulti geblockt", by.id, o.id);
                    }
                    continue;
                }
                double dmg = Math.Max(1, Round(h.dmg * ScaleOf(o.combo)));
                EndAct(o); o.queue = new List<KombatQueued>(); o.guard = false; o.dazedUntil = 0;
                // Only a fighter on the ground breathes the cloud in, and not again right after the last time.
                bool gas = h.daze > 0, dazes = gas && o.ground && o.stun != "air" && now >= o.gasSafeUntil;
                o.gassed = dazes ? h.daze : 0;
                Damage(by, o, dmg, now, c.act, c.boost);
                o.combo++;
                if (IsSuper(c.act) && !c.projectile) o.noBreak = true;
                if ((h.launch != null && (!gas || dazes)) || !o.ground || o.stun == "air")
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
                // Schattenkette: the hit pulls the target in front of the thrower.
                double pull = c.shot != null ? ShotOf(c.shot, c.boost).pull : -1;
                if (pull >= 0 && o.stun == "hit") o.x = Math.Max(ArenaX0 + HalfW, Math.Min(ArenaX1 - HalfW, by.x + dirX * pull));
                Emit(dmg >= 10 ? "bighit" : "hit", "", c.impact, o.id);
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
                // The round clock stands still while an ulti runs.
                if (phase == "fight" && players.Any(p => p.stun == "ulti")) roundStart += h * 1000;
                PhaseTick(now);
                var ids = order.Where(i => !gone[i]).Select(i => players[i]).ToList();
                if (ids.Count < 2 || phase == "select" || phase == "vs" || phase == "intro") continue;
                if (phase == "fatality") continue;
                ResolveThrows(now);
                ResolveUlti(now);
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
                if (phase == "fight") foreach (var me in ids) { Dodge(me, now); Comeback(me); }
                else foreach (var me in ids) me.dodgeAt = -1;
            }
        }

        /// <summary>A tap: "a" (Schlag), "b" (Tritt) or a command (GK_CMD), with the stick at that moment.</summary>
        public void Press(int index, string kind, int value = 0)
        {
            var me = players[index];
            if (gone[index] || done) return;
            string picked = kind != "n" ? null : value == CmdGarde ? "garde" : value == CmdSchatten ? "schatten" : value == CmdFlammen ? "flammen" : null;
            if (picked != null)
            {
                if (phase == "select" && me.faction == "" && FreeFactions.Contains(picked)) { me.faction = picked; Emit("pick", "", me.id); }
                return;
            }
            string k = kind == "a" ? (inputs[index].hb ? "attack" : "a") : kind == "b" ? "b"
                : value == CmdJump ? "jump" : value == CmdDash ? "dash" : value == CmdSpecialV2 ? "sp2"
                : value == CmdSpecial ? "sp" : value == CmdSuper ? "su" : value == CmdThrow ? "th" : value == CmdBlock ? "bl" : null;
            if (k == null || !Fighting || me.queue.Count >= CombatKit.PressMax) return;
            bool boost = k == "sp2" && (inputs[index].ha || time - me.blockAt <= BoostGrace);
            me.queue.Add(new KombatQueued { k = k, x = inputs[index].x, y = inputs[index].y, at = time, boost = boost });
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
            inputs[index] = new KombatInput { x = intent.x / n, y = intent.y / n, ha = intent.ha, hb = intent.hb };
            if (intent.pressA) Press(index, "a");
            if (intent.pressB) Press(index, "b");
            if (intent.command != 0) Press(index, "n", intent.command);
        }

        /// <summary>A bot string: opener with direction, then the buttons (BotStrings in KombatData.g.cs).</summary>
        struct BotString { public string open; public int dir; public string[] rest; }

        /// <summary>Port of botIntent (the room's bots see a public view with seed 0, so the faction pick uses ":0").</summary>
        public KombatIntent Bot(int index)
        {
            var intent = ChooseMove(index);
            var me = players[index];
            if (phase == "finish" && intent.pressB) return new KombatIntent { command = CmdSpecialV2 };
            // Two of five specials boosted while the meter pays for them.
            if (intent.command == CmdSpecial)
            {
                intent.command = CmdSpecialV2; intent.hb = true;
                intent.ha = me.meter >= BoostCost && Hash(me.id + ":boost:" + (long)Math.Floor(time / 300)) % 5 < 2;
                return intent;
            }
            if (intent.command == CmdSuper && intent.y != 0) { intent.hb = true; return intent; }
            if (intent.pressA || intent.pressB)
            {
                var def = MoveOf(me.act);
                var attack = new KombatIntent { pressA = true, hb = true };
                if (def != null && (def.nextA != null || def.nextB != null))
                    attack.x = def.nextA != null && def.nextB != null && intent.pressB ? me.face : 0;
                else if (intent.y == 1) attack.y = intent.pressB ? 1 : -1;
                else if (intent.pressB)
                {
                    attack.x = intent.x != 0 ? intent.x : me.face;
                    attack.y = intent.x != 0 ? -1 : 1;
                }
                else attack.x = intent.x;
                return attack;
            }
            if (intent.y == -1) return new KombatIntent { command = CmdJump, x = intent.x };
            return intent;
        }

        KombatIntent ChooseMove(int index)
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
                uint mood = Hash(id + ":" + Js(phaseAt)); var fats = Fatalities[me.Faction]; var fat = fats[mood % (uint)fats.Length]; bool wants = mood % 3 != 0; double since = time - phaseAt;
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
            // Throw escape after a human-like reaction, in about two of five grips.
            if (me.stun == "held") return time - (me.stunUntil - GrabMs) >= 150 && roll < .3 ? new KombatIntent { command = CmdThrow } : default;
            if (me.stun == "air" || me.stun == "down") return default;
            var oppDef = MoveOf(opp.act); double oppT = time - opp.actAt;
            // Defence: block a coming attack (crouching against lows), sometimes too late.
            bool swing = oppDef?.hits != null && oppDef.hits.Any(box => oppT < box.to && box.from - oppT < 260);
            bool threat = swing
                || shots.Any(shot => shot.owner == opp.id && Math.Abs(shot.x - me.x) < 4 && Sign(me.x - shot.x) == Sign(shot.vx));
            if (threat && dx < 3.2 + (shots.Count > 0 ? 2 : 0) && roll < .62)
            {
                // The next blow decides: the Sichelmond comes high first, then low.
                bool low = oppDef?.hits?.FirstOrDefault(box => oppT < box.to)?.level == "low";
                return new KombatIntent { ha = true, y = low ? 1 : 0 };
            }
            // Now and then an evade step instead of the block.
            if (swing && Free(me) && me.ground && dx < 2.2 && roll < .7) return new KombatIntent { command = CmdDash, x = -fwd };
            // Anti-air: uppercut against a jump-in.
            if (!opp.ground && opp.stun == "" && dx < 2.2 && opp.vy < 2 && roll < .55) return new KombatIntent { y = 1, pressA = true };
            if (me.act != "")
            {
                // Continue the chosen string inside the chain window.
                var def = MoveOf(me.act); var plan = BotStrings[me.Faction][salt % 3];
                // Out of a dash straight into a throw or the opener.
                if (IsDash(me.act) && time - me.actAt >= def.cancel && dx < 1.35 && roll < .8) return opp.guard ? new KombatIntent { command = CmdThrow } : new KombatIntent { pressA = true };
                if (def != null && (def.nextA != null || def.nextB != null) && time - me.actAt >= def.nextFrom)
                {
                    string next = plan.rest.FirstOrDefault(k => (k == "a" ? def.nextA : def.nextB) != null);
                    if (next != null && roll < .9) return next == "a" ? new KombatIntent { pressA = true } : new KombatIntent { pressB = true };
                }
                // Cancel a landed normal into a special now and then.
                if (def != null && !def.special && me.landed > 0 && roll > .82 && def.nextA == null && def.nextB == null) return roll > .91 ? new KombatIntent { command = CmdSpecial, x = fwd } : new KombatIntent { command = CmdSpecial };
                return default;
            }
            if (me.stun != "") return default;
            // Presses on the bot's own beat (every 150 ms), walking in between.
            bool beat = ((long)Math.Floor(time / 50) + Hash(id)) % 3 == 0, shooting = shots.Any(shot => shot.owner == id);
            // Jump-in: an air special when above or close to the opponent, now and then the slam.
            if (!me.ground && !me.airUsed && dx < 2.4 && roll > .55) return new KombatIntent { command = CmdSpecial, y = roll > .78 ? 1 : 0 };
            if (SuperReady(me) && dx < 2.2 && beat) return new KombatIntent { command = CmdSuper };
            if (dx > 4.2)
            {
                if (beat && roll < .18 && !shooting) return new KombatIntent { command = CmdSpecial };
                if (beat && roll < .25 && !shooting) return new KombatIntent { command = CmdSpecial, x = fwd };
                // The teleports close the distance.
                if (me.Faction != "garde" && beat && roll > .93) return new KombatIntent { command = CmdSpecial, y = 1 };
                if (beat && me.ground && roll > .78) return new KombatIntent { command = CmdDash, x = fwd };
                return new KombatIntent { x = fwd };
            }
            if (dx > 1.5)
            {
                if (beat && roll < .1) return new KombatIntent { command = CmdSpecial, x = -fwd };
                if (beat && roll < .15 && !shooting) return new KombatIntent { command = CmdSpecial, y = -1 };
                // The Glutsprung also surprises from the middle distance.
                if (me.Faction == "flammen" && beat && roll > .95) return new KombatIntent { command = CmdSpecial, y = 1 };
                if (beat && roll > .92) return new KombatIntent { x = fwd, y = -1 };
                if (beat && me.ground && dx > 2.3 && roll > .8) return new KombatIntent { command = CmdDash, x = fwd };
                return new KombatIntent { x = fwd };
            }
            if (!beat) return roll < .2 ? new KombatIntent { x = -fwd * .6 } : default;
            if (opp.guard && roll < .35) return new KombatIntent { command = CmdThrow };
            // Now and then a throw at close range, also against a fighter who does not guard.
            if (dx < ThrowRange - .1 && roll > .9) return new KombatIntent { command = CmdThrow };
            if (roll < .14) return new KombatIntent { y = 1, pressB = true };
            if (roll < .22) return new KombatIntent { y = 1, pressA = true };
            var open = BotStrings[me.Faction][salt % 3];
            int x0 = open.dir == 1 ? fwd : open.dir == 2 ? -fwd : 0;
            return open.open == "a" ? new KombatIntent { x = x0, pressA = true } : new KombatIntent { x = x0, pressB = true };
        }
    }
}
