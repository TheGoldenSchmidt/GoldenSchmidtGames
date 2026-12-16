using System;
using System.Collections.Generic;
using System.Linq;

namespace GSG.Fight
{
    /// <summary>Held input of one fighter: stick (x right, y down as on every device) and the special button.</summary>
    public struct FightInput { public double x, y; public bool hb; }

    /// <summary>A bot's wish for the next step (port of BotIntent).</summary>
    public struct FightIntent { public double x, y; public bool hb, pressA, pressB; public int command; }

    public sealed class FightEvent { public int seq; public double at; public string kind, text; public string[] ids; }

    public sealed class HitBox
    {
        public double from, to, x, y, r, dmg, @base, grow, angle; public bool radial;
        public HitBox(double from, double to, double x, double y, double r, double dmg, double @base, double grow, double angle, bool radial = false)
        { this.from = from; this.to = to; this.x = x; this.y = y; this.r = r; this.dmg = dmg; this.@base = @base; this.grow = grow; this.angle = angle; this.radial = radial; }
    }

    public sealed class MoveDef
    {
        public double ms; public HitBox[] hits; public bool air, charged; public string chain; public double chainFrom;
        public double[] step, inv;
    }

    public sealed class Queued { public string k; public double x, y, at; }

    public sealed class Brawler
    {
        public string id; public int slot;
        public double x, y, vx, vy; public int face;
        public double dmg; public int lives, kos, falls, dealt;
        /// <summary>-1 in the air, 0 on the main stage, 1–3 on a thin platform.</summary>
        public int ground;
        public int airJumps; public bool upUsed, sideUsed, airDodged, helpless;
        public string act = ""; public double actAt, power;
        public double hitUntil; public bool tumble; public double invUntil, dodgeAt, dropUntil, downAt;
        public int ledge; public double ledgeAt, ledgeBlock; public bool ledgeInv;
        public double shield;
        public string weapon = ""; public int ammo, mags;
        public string lastHitBy = ""; public double lastHitAt;
        public double respawnAt, outAt;
        public List<string> hitIds = new(); public List<Queued> queue = new();
        public bool fired;
        public bool Alive => outAt < 0 && respawnAt < 0;
    }

    public sealed class FightItem { public int id; public string kind; public double x, y, vy; public bool ground; public double until; public int ammo, mags; }
    public sealed class FightShot { public int id; public string kind, item, owner; public double x, y, vx, vy, born, landed; public int ammo, mags; }

    /// <summary>
    /// Super Schulterkampf rules: a line-by-line port of shared/matches/schulterkampf.ts (and the
    /// framework parts it uses: 50 ms steps, seeded random, events, bots). Doubles as in JavaScript,
    /// so the Unity test area, the editor checks and the prediction of the own fighter move like the
    /// room. scripts/unity-fight-sim-test compares it with the TypeScript rules.
    /// </summary>
    public sealed class FightSim
    {
        public const int StepMs = 50, Substeps = 5;
        public const double StageX0 = -7.5, StageX1 = 7.5, StageTop = 0, StageBottom = -3;
        public static readonly (double x0, double x1, double y)[] Platforms = { (-6.2, -2.6, 2.9), (2.6, 6.2, 2.9), (-1.9, 1.9, 5.6) };
        public const double BlastX = 17, BlastBottom = -10, BlastTop = 15;
        public const double HalfW = .35, Height = 1.7;
        const double Run = 7, GroundAccel = 70, Friction = 40, Air = 6, AirAccel = 30, AirDrag = 4;
        const double Gravity = 32, Fall = 14, FastFall = 21, Jump = 12.5, AirJump = 11.5;
        const double TumbleGravity = 18, TumbleDrag = 1.25, TumbleFall = 24, TumbleKb = 9;
        const double HitstunBase = 180, HitstunPerKb = 28;
        const double DodgeGap = 900, RollSpeed = 9, AirDodgeSpeed = 8;
        public const double ShieldMax = 100;
        const double ShieldRegen = 12, ShieldCost = 5;
        public const double LedgeMax = 2800;
        const double LedgeInv = 600, LedgeBlock = 450;
        public const double RespawnMs = 1800, RespawnInv = 2000, SpawnY = 8.5;
        const double KoCredit = 6000;
        public const double ChargeMax = 800;
        const double ItemFirst = 5000, ItemGapMin = 8000, ItemGapMax = 12000, ItemLife = 20000, PickRange = 1.3, ItemGravity = 22;
        const int ItemMax = 2;
        public const double Heal = 30;
        const double Buffer = 200, EndDelay = 1500;
        const double Deg = Math.PI / 180;

        public static readonly string[] ItemKinds = { "sword", "blaster", "wand", "bomb", "potion" };
        public static readonly Dictionary<string, string> ItemNames = new()
        { ["sword"] = "Schwert", ["blaster"] = "Blaster", ["wand"] = "Zauberstab", ["bomb"] = "Wurfbombe", ["potion"] = "Kräutertrank" };
        static readonly Dictionary<string, (int ammo, int mags)> ItemAmmo = new()
        { ["sword"] = (0, 0), ["blaster"] = (6, 2), ["wand"] = (4, 0), ["bomb"] = (1, 0), ["potion"] = (1, 0) };
        static readonly Dictionary<string, int> ItemWeight = new() { ["sword"] = 3, ["blaster"] = 3, ["wand"] = 2, ["bomb"] = 3, ["potion"] = 1 };

        static MoveDef M(double ms, params HitBox[] hits) => new MoveDef { ms = ms, hits = hits.Length > 0 ? hits : null };
        static HitBox H(double from, double to, double x, double y, double r, double dmg, double b, double grow, double angle, bool radial = false) => new HitBox(from, to, x, y, r, dmg, b, grow, angle, radial);

        /// <summary>Frame data in ms (see MOVES in the TypeScript rules).</summary>
        public static readonly Dictionary<string, MoveDef> Moves = BuildMoves();
        static Dictionary<string, MoveDef> BuildMoves()
        {
            var m = new Dictionary<string, MoveDef>
            {
                ["jab1"] = M(300, H(100, 175, .7, 1.2, .45, 3, 2.5, .02, 30)),
                ["jab2"] = M(300, H(100, 175, .7, 1.2, .45, 3, 3, .03, 35)),
                ["jab3"] = M(450, H(125, 225, .8, 1.2, .55, 6, 5.5, .09, 40)),
                ["side"] = M(450, H(150, 250, .9, 1.1, .55, 8, 5, .12, 38)),
                ["up"] = M(450, H(125, 250, .3, 1.9, .65, 7, 6.5, .13, 88)),
                ["down"] = M(550, H(180, 300, .85, .35, .55, 7, 5, .08, 75)),
                ["air"] = M(400, H(100, 250, .7, 1, .6, 7, 4.5, .1, 42)),
                ["airUp"] = M(400, H(100, 250, .2, 2, .65, 7, 5, .1, 85)),
                ["airDown"] = M(500, H(150, 300, .2, -.05, .6, 9, 4, .09, -75)),
                ["landLag"] = M(120),
                ["getup"] = M(500),
                ["charge"] = M(ChargeMax + 1000),
                ["rempler"] = M(550, H(50, 300, .55, 1.2, .65, 9, 7, .13, 35)),
                ["rakete"] = M(600, H(50, 350, .2, 1.8, .7, 8, 6, .11, 82)),
                ["stampfer"] = M(1500, H(100, 1500, 0, .2, .7, 10, 5, .1, -80)),
                ["stampfLand"] = M(350, H(0, 100, 0, .4, 2, 6, 6, .1, 70, true)),
                ["roll"] = M(400),
                ["airDodge"] = M(350),
                ["kickHigh"] = M(580, H(230, 340, 0.95, 1.58, 0.5, 9, 6, 0.12, 54)),
                ["superPunch"] = M(620, H(270, 370, 1, 1.22, 0.6, 11, 7, 0.13, 32)),
                ["sunPulse"] = M(840, H(420, 550, 1.5, 1.1, 1, 13, 7.5, 0.14, 40)),
                ["sunQuake"] = M(1280, H(650, 800, 0, 0.4, 2.7, 16, 8, 0.16, 68, true)),
                ["blockLow"] = M(450),
                ["parry"] = M(520),
                ["block"] = M(450),
                ["broken"] = M(1400),
                ["climb"] = M(400),
                ["pickup"] = M(200),
                ["throw"] = M(350),
                ["sword1"] = M(400, H(125, 225, 1, 1.2, .8, 6, 4, .06, 35)),
                ["sword2"] = M(400, H(125, 225, 1, 1.2, .8, 7, 4.5, .07, 38)),
                ["sword3"] = M(650, H(200, 350, 1.1, 1.2, .9, 10, 7, .14, 40)),
                ["swordUp"] = M(500, H(125, 300, .4, 2.1, .9, 9, 7, .14, 85)),
                ["swordDash"] = M(600, H(50, 300, .9, .7, .8, 9, 6, .11, 30)),
                ["swordAir"] = M(450, H(100, 275, .9, 1, .85, 8, 5, .1, 40)),
                ["swordAirDown"] = M(500, H(150, 300, .3, -.1, .75, 10, 4.5, .1, -70)),
                ["shoot"] = M(250),
                ["reload"] = M(1200),
                ["spell"] = M(450),
                ["drink"] = M(1000)
            };
            m["jab1"].chain = "jab2"; m["jab1"].chainFrom = 125;
            m["jab2"].chain = "jab3"; m["jab2"].chainFrom = 125;
            m["sword1"].chain = "sword2"; m["sword1"].chainFrom = 150;
            m["sword2"].chain = "sword3"; m["sword2"].chainFrom = 150;
            m["side"].step = new double[] { 0, 200, 3 };
            m["down"].step = new double[] { 60, 190, 2 };
            m["swordDash"].step = new double[] { 0, 300, 10 };
            foreach (var air in new[] { "air", "airUp", "airDown", "swordAir", "swordAirDown" }) m[air].air = true;
            foreach (var charged in new[] { "rempler", "rakete", "stampfer", "stampfLand" }) m[charged].charged = true;
            m["getup"].inv = new double[] { 0, 500 };
            m["roll"].inv = new double[] { 50, 300 };
            m["airDodge"].inv = new double[] { 0, 300 };
            m["climb"].inv = new double[] { 0, 400 };
            return m;
        }

        public sealed class ShotDef { public double speed, life, r, gravity, at, radius, fuse; public HitBox hit; }
        public static readonly Dictionary<string, ShotDef> Shots = new()
        {
            ["bullet"] = new ShotDef { speed = 26, life = 550, r = .2, gravity = 0, at = 75, hit = H(0, 0, 0, 0, 0, 4, 3, .04, 20) },
            ["fireball"] = new ShotDef { speed = 11, life = 1200, r = .45, gravity = 0, at = 200, hit = H(0, 0, 0, 0, 0, 9, 6, .1, 40) },
            ["bomb"] = new ShotDef { speed = 13, life = 2500, r = .3, gravity = 22, at = 150, hit = H(0, 0, 0, 0, 0, 13, 8, .15, 55), radius = 2.3, fuse = 1000 },
            ["thrown"] = new ShotDef { speed = 16, life = 3000, r = .35, gravity = 22, at = 150, hit = H(0, 0, 0, 0, 0, 6, 5, .08, 45) }
        };

        static readonly double[] StartX = { -4.6, 4.6, -1.6, 1.6, -6.4, 6.4 };
        static readonly double[] RespawnX = { -1.2, 1.2, -.4, .4, -.8, .8 };

        // ---- state ---------------------------------------------------------------------------

        public readonly List<Brawler> players = new();
        public readonly bool[] gone;
        public readonly FightInput[] inputs;
        /// <summary>Player indices by id (ordinal, as JavaScript compares strings): the canonical processing order.</summary>
        readonly int[] order;
        public List<FightItem> items = new();
        public List<FightShot> shots = new();
        public int nextId = 1, lives;
        public double nextItem = ItemFirst, endAt = -1, time;
        public string winner;
        public bool decided, done;
        public readonly double seconds;
        public readonly List<FightEvent> events = new();
        int eventSeq;
        uint rng;

        public FightSim(IList<string> ids, int lives, double minutes, uint seed)
        {
            this.lives = lives;
            seconds = minutes * 60 + 2;
            rng = seed ^ 0x9e3779b9u;
            gone = new bool[ids.Count];
            inputs = new FightInput[ids.Count];
            for (int i = 0; i < ids.Count; i++) players.Add(NewBrawler(ids[i], i, StartX[i % StartX.Length], lives));
            order = Enumerable.Range(0, players.Count).OrderBy(i => players[i].id, StringComparer.Ordinal).ToArray();
        }

        static Brawler NewBrawler(string id, int slot, double x, int lives) => new Brawler
        {
            id = id, slot = slot, x = x, y = StageTop, face = x > 0 ? -1 : 1, lives = lives, ground = 0, airJumps = 1,
            dodgeAt = -1e9, ledgeInv = true, shield = ShieldMax, lastHitAt = -1e9, respawnAt = -1, outAt = -1
        };

        public Brawler ById(string id) => players.Find(p => p.id == id);

        double Random() { rng = unchecked(rng * 1664525u + 1013904223u); return rng / 4294967296.0; }

        void Emit(string kind, string text, params string[] ids)
        {
            events.Add(new FightEvent { seq = ++eventSeq, at = time, kind = kind, text = text, ids = ids });
            if (events.Count > 64) events.RemoveAt(0);
        }

        public static uint Hash(string text)
        {
            uint h = 2166136261;
            foreach (char c in text) h = unchecked((h ^ c) * 16777619u);
            return h;
        }

        static double SurfaceY(int ground) => ground == 0 ? StageTop : Platforms[ground - 1].y;
        static bool OnSurface(int ground, double x) => ground == 0 ? x >= StageX0 - .1 && x <= StageX1 + .1 : x >= Platforms[ground - 1].x0 - .05 && x <= Platforms[ground - 1].x1 + .05;
        static int Sign(double v) => v < 0 ? -1 : 1;
        static double Hypot(double x, double y) => Math.Sqrt(x * x + y * y);
        /// <summary>JavaScript's Math.round (halves up).</summary>
        static double Round(double v) => Math.Floor(v + .5);

        /// <summary>Stick direction: 0 neutral, 1 side, 2 up, 3 down (stick y points down as on the devices).</summary>
        public static int StickDir(double x, double y)
        {
            double up = -y;
            if (Math.Abs(x) < .35 && Math.Abs(up) < .35) return 0;
            if (up > .5 && up >= Math.Abs(x)) return 2;
            if (-up > .5 && -up >= Math.Abs(x)) return 3;
            return 1;
        }

        static void StartAct(Brawler me, string act, double now) { me.act = act; me.actAt = now; me.hitIds.Clear(); me.fired = false; }
        static void EndAct(Brawler me) { me.act = ""; me.power = 0; me.hitIds.Clear(); me.fired = false; }

        static void Land(Brawler me, int ground, double now)
        {
            me.ground = ground; me.y = SurfaceY(ground); me.vy = 0;
            me.airJumps = 1; me.upUsed = false; me.sideUsed = false; me.airDodged = false; me.helpless = false; me.ledgeInv = true;
            if (me.tumble && now < me.hitUntil) { me.tumble = false; me.hitUntil = now; StartAct(me, "getup", now); return; }
            me.tumble = false;
            if (me.act == "stampfer") { double power = me.power; StartAct(me, "stampfLand", now); me.power = power; }
            else if (me.act != "" && Moves[me.act].air) StartAct(me, "landLag", now);
            else if (me.act == "rakete" || me.act == "airDodge") StartAct(me, "landLag", now);
        }

        public static bool Invulnerable(Brawler me, double now)
        {
            if (now < me.invUntil) return true;
            var inv = me.act != "" ? Moves[me.act].inv : null;
            return inv != null && now - me.actAt >= inv[0] && now - me.actAt < inv[1];
        }

        static string AttackFor(Brawler me, int dir)
        {
            bool air = me.ground < 0;
            switch (me.weapon)
            {
                case "sword":
                    if (dir == 2) return "swordUp";
                    if (air) return dir == 3 ? "swordAirDown" : "swordAir";
                    return dir == 3 ? "swordDash" : "sword1";
                case "blaster": return me.ammo > 0 ? "shoot" : "reload";
                case "wand": return "spell";
                case "bomb": return "throw";
                case "potion": return "drink";
            }
            if (air) return dir == 2 ? "airUp" : dir == 3 ? "airDown" : "air";
            return dir == 2 ? "up" : dir == 3 ? "down" : dir == 1 ? "side" : "jab1";
        }

        void HandleQueue(Brawler me, double now)
        {
            me.queue.RemoveAll(q => now - q.at > Buffer);
            while (me.queue.Count > 0)
            {
                var q = me.queue[0];
                int dir = StickDir(q.x, q.y);
                if (me.ledge != 0)
                {
                    if (me.act != "") return;
                    me.queue.RemoveAt(0);
                    if (q.k == "j") { LeaveLedge(me, now, LedgeBlock); me.vy = Jump; me.airJumps = 1; }
                    else if (q.k != "b") StartAct(me, "climb", now);
                    continue;
                }
                if (now < me.hitUntil || me.helpless) return;
                if (q.k == "a" && me.act != "" && Moves[me.act].chain != null && now - me.actAt >= Moves[me.act].chainFrom)
                {
                    if (dir == 0 || (dir == 1 && me.weapon == "sword")) { me.queue.RemoveAt(0); StartAct(me, Moves[me.act].chain, now); continue; }
                }
                if (q.k == "j" && IsGuard(me.act)) EndAct(me);
                if (me.act != "") return;
                me.queue.RemoveAt(0);
                if (q.k == "j")
                {
                    if (me.ground >= 0) { me.ground = -1; me.vy = Jump; }
                    else if (me.airJumps > 0) { me.airJumps--; me.vy = AirJump; me.vx = Math.Abs(q.x) > .2 ? q.x * Air : me.vx * .5; Emit("airjump", "", me.id); }
                }
                else if (q.k == "a")
                {
                    bool highKick = me.weapon == "" && me.ground >= 0 && q.y < -.5 && Math.Abs(q.x) > .5;
                    if (dir == 1 || highKick) me.face = Sign(q.x);
                    var act = highKick ? "kickHigh" : AttackFor(me, dir);
                    if (act == "reload" && me.mags <= 0) { me.weapon = ""; me.ammo = 0; Emit("empty", "Blaster leer", me.id); continue; }
                    StartAct(me, act, now);
                }
                else if (q.k == "b") StartAct(me, "charge", now);
                else if (q.k == "d")
                {
                    if (now - me.dodgeAt < DodgeGap) continue;
                    if (me.ground >= 0)
                    {
                        if (dir == 1) { me.face = Sign(q.x); me.dodgeAt = now; StartAct(me, "roll", now); }
                        else if (dir == 2) { me.dodgeAt = now; StartAct(me, "parry", now); }
                        else if (me.shield > 0) StartAct(me, dir == 3 ? "blockLow" : "block", now);
                    }
                    else if (!me.airDodged)
                    {
                        me.airDodged = true; me.dodgeAt = now; StartAct(me, "airDodge", now);
                        double n = Hypot(q.x, q.y);
                        me.vx = n > .3 ? q.x / n * AirDodgeSpeed : 0; me.vy = n > .3 ? -q.y / n * AirDodgeSpeed : 0;
                    }
                }
                else if (q.k == "t")
                {
                    if (me.weapon != "") { if (dir == 1) me.face = Sign(q.x); StartAct(me, "throw", now); }
                    else
                    {
                        var item = NearestItem(me);
                        if (item != null) { PickUp(me, item); StartAct(me, "pickup", now); }
                    }
                }
            }
        }

        public FightItem NearestItem(Brawler me)
        {
            FightItem best = null; double d = PickRange;
            foreach (var item in items)
            {
                double dd = Hypot(item.x - me.x, item.y - (me.y + .4));
                if (dd <= d) { d = dd; best = item; }
            }
            return best;
        }

        void PickUp(Brawler me, FightItem item)
        {
            items.RemoveAll(i => i.id == item.id);
            me.weapon = item.kind; me.ammo = item.ammo; me.mags = item.mags;
            Emit("pickup", ItemNames[item.kind] + " aufgenommen", me.id);
        }

        static void LeaveLedge(Brawler me, double now, double block) { me.ledge = 0; me.ledgeBlock = now + block; me.ground = -1; }

        static void ReleaseCharge(Brawler me, double x, double y, double now)
        {
            int dir = StickDir(x, y);
            double power = Math.Min(1, (now - me.actAt) / ChargeMax);
            if (dir == 1) me.face = Sign(x);
            if (dir == 0 && me.ground >= 0 && me.weapon == "") StartAct(me, power >= 1 ? "sunQuake" : power >= .5 ? "sunPulse" : "superPunch", now);
            else if (dir == 2 && !me.upUsed) { me.upUsed = true; StartAct(me, "rakete", now); me.ground = -1; }
            else if (dir == 3)
            {
                if (me.ground >= 0) { me.ground = -1; me.vy = 7; }
                StartAct(me, "stampfer", now);
            }
            else if (dir != 2 && (me.ground >= 0 || !me.sideUsed)) { if (me.ground < 0) me.sideUsed = true; StartAct(me, "rempler", now); }
            else { EndAct(me); return; }
            me.power = power;
        }

        static double Approach(double v, double target, double delta) => v < target ? Math.Min(target, v + delta) : Math.Max(target, v - delta);

        /// <summary>One sub-step of movement, moves and collisions for a fighter in play.</summary>
        void MoveFighter(int index, Brawler me, double now, double h)
        {
            var input = inputs[index];
            double sx = Math.Abs(input.x) > .2 ? input.x : 0;
            bool down = input.y > .65, upStick = -input.y > .5;
            if (me.act != "")
            {
                double at = now - me.actAt;
                if (me.act == "charge") { if (!input.hb || at >= ChargeMax) ReleaseCharge(me, input.x, input.y, now); }
                else if (me.act == "climb" && at >= Moves["climb"].ms)
                {
                    int side = me.ledge; me.ledge = 0; me.x = side < 0 ? StageX0 + .6 : StageX1 - .6; me.y = StageTop; me.ground = 0; me.vx = 0; me.vy = 0; EndAct(me);
                }
                else if (me.act != "stampfer" && at >= Moves[me.act].ms) EndAct(me);
            }
            if (!IsGuard(me.act) && me.shield < ShieldMax) me.shield = Math.Min(ShieldMax, me.shield + ShieldRegen * h);
            HandleQueue(me, now);
            if (me.act == "shoot" || me.act == "spell" || me.act == "throw" || me.act == "drink" || me.act == "reload") ActionEffect(me, input.x, input.y, now);

            if (me.ledge != 0)
            {
                me.vx = 0; me.vy = 0;
                if (me.act == "climb") return;
                bool towards = input.x * -me.ledge > .5;
                if (towards || upStick) StartAct(me, "climb", now);
                else if (down || input.x * me.ledge > .5 || now - me.ledgeAt > LedgeMax) LeaveLedge(me, now, LedgeBlock);
                return;
            }

            bool stunned = now < me.hitUntil;
            string act = me.act;
            double t = now - me.actAt;
            var def = act != "" ? Moves[act] : null;
            if (me.ground < 0) me.downAt = 0;
            if (me.ground >= 0)
            {
                if (!stunned && act == "" && sx != 0) me.face = Sign(sx);
                double target = !stunned && act == "" ? sx * Run : 0;
                if (def?.step != null && t >= def.step[0] && t < def.step[1]) me.vx = me.face * def.step[2];
                else if (act == "rempler" && t < 300) me.vx = me.face * (13 + 6 * me.power);
                else if (act == "roll" && t < 300) me.vx = me.face * RollSpeed;
                else
                {
                    double vsign = me.vx != 0 ? Math.Sign(me.vx) : Math.Sign(target);
                    me.vx = Approach(me.vx, target, (target != 0 && Math.Sign(target) == vsign ? GroundAccel : Friction) * h);
                }
                me.downAt = me.ground > 0 && down && !stunned && act == "" ? (me.downAt > 0 ? me.downAt : now) : 0;
                if (me.downAt > 0 && now - me.downAt >= 180) { me.ground = -1; me.dropUntil = now + 250; me.y -= .05; }
            }
            else if (stunned) me.vx *= Math.Exp(-TumbleDrag * h);
            else if (act == "rempler" && t < 300) { me.vx = me.face * (13 + 6 * me.power); me.vy = 0; }
            else if (act == "airDodge") { me.vx *= Math.Exp(-3 * h); me.vy *= Math.Exp(-3 * h); }
            else
            {
                if (act == "" && !me.helpless && sx != 0) me.face = Sign(sx);
                double control = act != "" ? .5 : 1;
                if (sx != 0) me.vx = Approach(me.vx, sx * Air, AirAccel * control * h);
                else me.vx = Approach(me.vx, 0, AirDrag * h);
            }

            if (me.ground < 0)
            {
                if (act == "rakete" && t < 350) { me.vy = 15 + 3 * me.power; me.vx = Approach(me.vx, sx * 4, 20 * h); }
                else if (act == "stampfer" && t >= 100) me.vy = -24;
                else if (act == "rempler" && t < 300) me.vy = 0;
                else if (act == "airDodge" && t < 300) { }
                else if (stunned) me.vy = Math.Max(-TumbleFall, me.vy - TumbleGravity * h);
                else
                {
                    double maxFall = act == "charge" ? 6 : down && me.vy < 2 && act == "" ? FastFall : Fall;
                    me.vy -= Gravity * h;
                    if (down && me.vy < 2 && act == "") me.vy = -FastFall;
                    me.vy = Math.Max(-maxFall, me.vy);
                }
                if (act == "rakete" && t >= Moves["rakete"].ms - 10) me.helpless = true;
            }

            double px = me.x, py = me.y;
            me.x += me.vx * h; me.y += me.vy * h;
            if (me.ground >= 0)
            {
                if (OnSurface(me.ground, me.x)) me.y = SurfaceY(me.ground);
                else { me.ground = -1; if (me.act == "roll" || me.act == "down" || me.act == "swordDash") EndAct(me); }
            }
            CollideStage(me, px, py, now);
            if (me.ground < 0)
            {
                for (int i = 0; i < Platforms.Length; i++)
                {
                    var pl = Platforms[i];
                    if (me.vy <= 0 && py >= pl.y - 1e-6 && me.y < pl.y && me.x >= pl.x0 && me.x <= pl.x1 && now >= me.dropUntil && !(down && !me.tumble && now >= me.hitUntil && me.act == "")) { Land(me, i + 1, now); break; }
                }
            }
            GrabLedge(me, now);
        }

        static void CollideStage(Brawler me, double px, double py, double now)
        {
            const double w = HalfW;
            if (me.ground >= 0) return;
            if (me.vy <= 0 && py >= StageTop - 1e-6 && me.y < StageTop && me.x >= StageX0 - .1 && me.x <= StageX1 + .1) { Land(me, 0, now); return; }
            bool inside = me.x > StageX0 - w && me.x < StageX1 + w && me.y < StageTop && me.y + Height > StageBottom;
            if (!inside) return;
            if (py + Height <= StageBottom + 1e-6) { me.y = StageBottom - Height; me.vy = Math.Min(0, me.vy); return; }
            if (px <= StageX0 - w + 1e-6 || me.x < (StageX0 + StageX1) / 2) { me.x = StageX0 - w; if (me.vx > 0) me.vx = now < me.hitUntil ? -me.vx * .3 : 0; }
            else { me.x = StageX1 + w; if (me.vx < 0) me.vx = now < me.hitUntil ? -me.vx * .3 : 0; }
        }

        void GrabLedge(Brawler me, double now)
        {
            if (me.ground >= 0 || me.ledge != 0 || now < me.hitUntil || now < me.ledgeBlock || me.vy > 1) return;
            if (me.act != "" && me.act != "rakete" && me.act != "airDodge" && !Moves[me.act].air) return;
            double hands = me.y + Height;
            if (hands < StageTop - .3 || hands > StageTop + .9) return;
            foreach (int side in new[] { -1, 1 })
            {
                double edge = side < 0 ? StageX0 : StageX1, @out = (me.x - edge) * side;
                if (@out < -.15 || @out > 1.1) continue;
                if (players.Any(o => o.id != me.id && o.ledge == side)) continue;
                EndAct(me);
                me.ledge = side; me.ledgeAt = now; me.x = edge + side * (HalfW + .05); me.y = StageTop - 1.6; me.vx = 0; me.vy = 0;
                me.face = side < 0 ? 1 : -1;
                me.airJumps = 1; me.upUsed = false; me.sideUsed = false; me.airDodged = false; me.helpless = false;
                if (me.ledgeInv) { me.invUntil = Math.Max(me.invUntil, now + LedgeInv); me.ledgeInv = false; }
                Emit("ledge", "", me.id);
                return;
            }
        }

        void ActionEffect(Brawler me, double x, double y, double now)
        {
            double t = now - me.actAt;
            if (me.fired) return;
            if (me.act == "reload" && t >= Moves["reload"].ms - 10) { me.fired = true; me.mags--; me.ammo = ItemAmmo["blaster"].ammo; Emit("reload", "Nachgeladen", me.id); return; }
            if (me.act == "drink" && t >= 800)
            {
                me.fired = true; me.dmg = Math.Max(0, me.dmg - Heal); me.weapon = ""; me.ammo = 0;
                Emit("heal", $"Geheilt: −{Heal} %", me.id); return;
            }
            string kind = me.act == "shoot" ? "bullet" : me.act == "spell" ? "fireball" : me.act == "throw" ? (me.weapon == "bomb" ? "bomb" : "thrown") : null;
            if (kind == null || t < Shots[kind].at) return;
            me.fired = true;
            var def = Shots[kind];
            int dir = StickDir(x, y);
            double vx = me.face * def.speed, vy = 0;
            if (kind == "bullet") { double a = (dir == 2 ? 25 : dir == 3 ? -25 : 0) * Deg; vx = me.face * def.speed * Math.Cos(a); vy = def.speed * Math.Sin(a); }
            else if (kind == "bomb" || kind == "thrown") { vx = me.face * def.speed * (dir == 2 ? .55 : 1); vy = dir == 2 ? 14 : dir == 3 ? -4 : 4; }
            shots.Add(new FightShot { id = nextId++, kind = kind, item = kind == "thrown" ? me.weapon : "", owner = me.id, x = me.x + me.face * .5, y = me.y + 1.2, vx = vx, vy = vy, born = now, landed = -1, ammo = me.ammo, mags = me.mags });
            if (kind == "bullet") me.ammo--;
            else if (kind == "fireball") { me.ammo--; if (me.ammo <= 0) { me.weapon = ""; Emit("empty", "Zauberstab leer", me.id); } }
            else { me.weapon = ""; me.ammo = 0; me.mags = 0; }
            Emit(kind == "bullet" ? "shot" : kind == "fireball" ? "spell" : "throw", "", me.id);
        }

        static bool Touches(Brawler o, double cx, double cy, double r)
        {
            double nx = Math.Max(o.x - HalfW, Math.Min(cx, o.x + HalfW)), ny = Math.Max(o.y, Math.Min(cy, o.y + Height));
            return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) <= r * r;
        }

        public static bool IsGuard(string act) => act == "block" || act == "blockLow";
        static bool LowAttack(string act) => act is "down" or "stampfLand" or "sunQuake";
        static bool HighAttack(string act) => act is "up" or "kickHigh" or "air" or "airUp" or "airDown" or "rakete";

        /// <summary>A hit circle, projectile or blast touching a fighter in this sub-step (<c>by</c> is credited); without a target it ends a blast.</summary>
        sealed class Contact { public Brawler o, by; public HitBox hit; public int dirX; public double scale; public string attack = ""; }

        /// <summary>Contacts of the current sub-step in canonical order: attackers by id, then projectiles by id.</summary>
        readonly List<Contact> contacts = new();

        List<Brawler> InPlay() => order.Where(i => !gone[i] && players[i].Alive).Select(i => players[i]).ToList();

        /// <summary>Collects the hits of active moves; each move hits a fighter once (<c>hitIds</c>).</summary>
        void CollectMelee(List<Brawler> list, double now)
        {
            foreach (var me in list)
            {
                if (me.act == "" || now < me.hitUntil) continue;
                var def = Moves[me.act];
                double t = now - me.actAt;
                if (def.hits == null) continue;
                double scale = def.charged ? 1 + .45 * me.power : 1;
                foreach (var box in def.hits)
                {
                    if (t < box.from || t >= box.to) continue;
                    double cx = me.x + me.face * box.x, cy = me.y + box.y;
                    foreach (var o in list)
                    {
                        if (o == me || me.hitIds.Contains(o.id) || Invulnerable(o, now) || !Touches(o, cx, cy, box.r * (box.radial && def.charged ? 1 + .25 * me.power : 1))) continue;
                        me.hitIds.Add(o.id);
                        contacts.Add(new Contact { o = o, by = me, hit = box, dirX = box.radial ? Sign(o.x - me.x) : me.face, scale = scale, attack = me.act });
                    }
                }
            }
        }

        /// <summary>
        /// Applies the contacts of a sub-step together, each judged against the state before any of them, so
        /// mirrored hits trade (resolveContacts in the rules: summed damage, strongest hit sets knockback, hit
        /// stun and credit, a landed hit outweighs blocks, a hit attacker loses its own move effects).
        /// </summary>
        void ResolveContacts(double now)
        {
            var list = contacts; int n = list.Count;
            if (n == 0) return;
            var outcome = new string[n];
            var total = new Dictionary<Brawler, double>();
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null) { outcome[i] = ""; continue; }
                outcome[i] = c.o.act == "parry" && now - c.o.actAt < 160 ? "parry"
                    : (c.o.act == "block" && !LowAttack(c.attack)) || (c.o.act == "blockLow" && !HighAttack(c.attack)) ? "block" : "land";
                if (outcome[i] == "land") total[c.o] = (total.TryGetValue(c.o, out double sum) ? sum : 0) + Round(c.hit.dmg * c.scale);
            }
            var kb = new double[n];
            var best = new Dictionary<Brawler, int>(); var credit = new Dictionary<Brawler, int>(); var guard = new Dictionary<Brawler, int>();
            var struck = new List<Brawler>();
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null) continue;
                if (outcome[i] == "block" && (!guard.TryGetValue(c.o, out int g) || c.hit.dmg * c.scale > list[g].hit.dmg * list[g].scale)) guard[c.o] = i;
                if (outcome[i] != "land") continue;
                kb[i] = (c.hit.@base + c.hit.grow * Math.Min(999, c.o.dmg + total[c.o])) * (c.scale > 1 ? 1 + (c.scale - 1) * .6 : 1);
                if (!best.TryGetValue(c.o, out int b)) { best[c.o] = i; struck.Add(c.o); }
                else if (kb[i] > kb[b]) best[c.o] = i;
                if (c.by != null && (!credit.TryGetValue(c.o, out int cr) || kb[i] > kb[cr])) credit[c.o] = i;
            }
            // The attackers first: a shoulder charge stops on the fighters it meets, a stomp bounces off.
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null || outcome[i] != "land" || c.by == null) continue;
                if (c.attack == "rempler") c.by.vx *= .3;
                if (c.attack == "stampfer") { c.by.vy = 6; EndAct(c.by); }
            }
            // Events in contact order; blocks and parries.
            var broke = new HashSet<Brawler>();
            for (int i = 0; i < n; i++)
            {
                var c = list[i];
                if (c.o == null) { Emit("boom", ""); continue; }
                var o = c.o;
                if (outcome[i] == "parry") { Emit("block", "", o.id); continue; }
                if (outcome[i] == "block")
                {
                    o.shield -= c.hit.dmg * c.scale * ShieldCost;
                    if (!best.ContainsKey(o) && guard[o] == i) o.vx = c.dirX * 3;
                    if (o.shield > 0) { Emit("block", "", o.id); continue; }
                    o.shield = 0;
                    if (!broke.Add(o)) continue;
                    if (!best.ContainsKey(o)) StartAct(o, "broken", now);
                    Emit("break", "Schild gebrochen!", o.id);
                    continue;
                }
                if (c.by != null) c.by.dealt += (int)Round(c.hit.dmg * c.scale);
                Emit(kb[i] >= 15 ? "bighit" : "hit", "", o.id);
            }
            foreach (var o in struck)
            {
                int i = best[o]; var c = list[i]; double k = kb[i];
                double angle = c.hit.angle;
                if (angle < 0 && o.ground >= 0) angle = 70;
                o.dmg = Math.Min(999, o.dmg + total[o]);
                o.vx = Math.Cos(angle * Deg) * k * c.dirX; o.vy = Math.Sin(angle * Deg) * k;
                if (o.ground >= 0 && o.vy > 0) o.ground = -1;
                if (o.ledge != 0) { o.ledge = 0; o.ground = -1; o.ledgeBlock = now + 300; }
                o.hitUntil = now + HitstunBase + k * HitstunPerKb;
                o.tumble = k >= TumbleKb;
                EndAct(o); o.helpless = false; o.upUsed = false; o.sideUsed = false; o.queue.Clear();
                if (credit.TryGetValue(o, out int cr)) { o.lastHitBy = list[cr].by.id; o.lastHitAt = now; }
            }
        }

        /// <summary>Moves projectiles; their contacts join the sub-step's list (a thrown item drops where it hits).</summary>
        void MoveShots(List<Brawler> list, double now, double h)
        {
            var keep = new List<FightShot>();
            foreach (var shot in shots)
            {
                var def = Shots[shot.kind];
                double py = shot.y;
                if (shot.landed < 0) { shot.vy -= def.gravity * h; shot.x += shot.vx * h; shot.y += shot.vy * h; }
                bool isGone = now - shot.born > def.life || Math.Abs(shot.x) > BlastX || shot.y < BlastBottom;
                double? surface = LandingSurface(shot.x, py, shot.y);
                bool inStage = shot.x > StageX0 && shot.x < StageX1 && shot.y < StageTop && shot.y > StageBottom;
                if (shot.landed < 0 && (surface != null || inStage))
                {
                    if (shot.kind == "bomb") { shot.landed = now; shot.vx = 0; shot.vy = 0; if (surface != null) shot.y = surface.Value; }
                    else if (shot.kind == "thrown") { DropItem(shot, shot.x, now); isGone = true; }
                    else if (inStage) isGone = true;
                }
                if (shot.kind == "bomb" && shot.landed >= 0 && now - shot.landed >= Shots["bomb"].fuse) { Explode(shot, list, now); isGone = true; }
                if (!isGone)
                {
                    foreach (var o in list)
                    {
                        if ((o.id == shot.owner && now - shot.born < 400) || Invulnerable(o, now) || !Touches(o, shot.x, shot.y, def.r)) continue;
                        if (shot.kind == "bomb") { Explode(shot, list, now); isGone = true; break; }
                        double dir = shot.vx != 0 ? shot.vx : o.x - shot.x;
                        contacts.Add(new Contact { o = o, by = ById(shot.owner), hit = def.hit, dirX = Sign(dir), scale = 1 });
                        if (shot.kind == "thrown") DropItem(shot, shot.x, now);
                        isGone = true; break;
                    }
                }
                if (isGone && shot.kind == "bomb" && shot.landed < 0 && now - shot.born > def.life) Explode(shot, list, now);
                if (!isGone) keep.Add(shot);
            }
            shots = keep;
        }

        void Explode(FightShot shot, List<Brawler> list, double now)
        {
            var owner = ById(shot.owner);
            foreach (var o in list)
            {
                if (Invulnerable(o, now) || !Touches(o, shot.x, shot.y, Shots["bomb"].radius)) continue;
                double d = o.x - shot.x;
                contacts.Add(new Contact { o = o, by = o.id == shot.owner ? null : owner, hit = Shots["bomb"].hit, dirX = Sign(d != 0 ? d : 1), scale = 1 });
            }
            contacts.Add(new Contact());
        }

        static double? LandingSurface(double x, double py, double y)
        {
            if (py >= StageTop && y < StageTop && x >= StageX0 && x <= StageX1) return StageTop;
            foreach (var pl in Platforms) if (py >= pl.y && y < pl.y && x >= pl.x0 && x <= pl.x1) return pl.y;
            return null;
        }

        void DropItem(FightShot shot, double x, double now)
        {
            if (string.IsNullOrEmpty(shot.item)) return;
            items.Add(new FightItem { id = nextId++, kind = shot.item, x = Math.Max(StageX0 - 2, Math.Min(StageX1 + 2, x)), y = shot.y, vy = 0, ground = false, until = now + ItemLife, ammo = shot.ammo, mags = shot.mags });
        }

        void MoveItems(double now, double h)
        {
            foreach (var item in items)
            {
                if (item.ground) continue;
                double py = item.y;
                item.vy = Math.Max(-16, item.vy - ItemGravity * h); item.y += item.vy * h;
                var surface = LandingSurface(item.x, py, item.y);
                if (surface != null) { item.y = surface.Value; item.vy = 0; item.ground = true; }
            }
            items.RemoveAll(item => !(now < item.until && item.y > BlastBottom));
        }

        void SpawnItem(double now)
        {
            nextItem = now + ItemGapMin + Math.Floor(Random() * (ItemGapMax - ItemGapMin));
            if (items.Count >= ItemMax) return;
            int total = ItemKinds.Sum(k => ItemWeight[k]);
            double roll = Random() * total;
            string kind = "sword";
            foreach (var k in ItemKinds) { roll -= ItemWeight[k]; if (roll < 0) { kind = k; break; } }
            var surfaces = new List<(double x0, double x1)> { (StageX0 + 1, StageX1 - 1) };
            foreach (var pl in Platforms) surfaces.Add((pl.x0 + .4, pl.x1 - .4));
            var surface = surfaces[(int)Math.Floor(Random() * surfaces.Count)];
            double x = surface.x0 + Random() * (surface.x1 - surface.x0);
            var (ammo, mags) = ItemAmmo[kind];
            items.Add(new FightItem { id = nextId++, kind = kind, x = Round(x * 100) / 100, y = 11, vy = 0, ground = false, until = now + ItemLife, ammo = ammo, mags = mags });
            Emit("spawn", "");
        }

        void CheckBlast(Brawler me, double now)
        {
            if (me.y > BlastTop && now >= me.hitUntil) { me.y = BlastTop; me.vy = Math.Min(0, me.vy); }
            if (Math.Abs(me.x) <= BlastX && me.y >= BlastBottom && me.y <= BlastTop) return;
            me.lives--; me.falls++;
            var by = now - me.lastHitAt <= KoCredit ? ById(me.lastHitBy) : null;
            if (by != null && by != me) by.kos++;
            me.weapon = ""; me.ammo = 0; me.mags = 0; me.ledge = 0; me.queue.Clear(); EndAct(me); me.vx = 0; me.vy = 0;
            if (me.lives <= 0) { me.outAt = now; Emit("lost", "Ausgeschieden!", me.id); }
            else { me.respawnAt = now + RespawnMs; Emit("out", "K.o.!", me.id); }
        }

        static void Respawn(Brawler me, double now)
        {
            me.respawnAt = -1; me.x = RespawnX[me.slot % RespawnX.Length]; me.y = SpawnY; me.vx = 0; me.vy = 0; me.dmg = 0; me.ground = -1;
            me.invUntil = now + RespawnInv; me.hitUntil = 0; me.tumble = false; me.airJumps = 1; me.upUsed = false; me.sideUsed = false;
            me.airDodged = false; me.helpless = false; me.shield = ShieldMax; me.lastHitBy = ""; me.lastHitAt = -1e9; me.ledgeInv = true;
        }

        static void Separate(List<Brawler> list, double h)
        {
            for (int i = 0; i < list.Count; i++)
                for (int j = i + 1; j < list.Count; j++)
                {
                    var a = list[i]; var b = list[j];
                    if (Math.Abs(a.y - b.y) > 1 || Math.Abs(a.x - b.x) >= HalfW * 1.6) continue;
                    double push = (a.x <= b.x ? -1 : 1) * 2.5 * h;
                    a.x += push; b.x -= push;
                }
        }

        /// <summary>One 50 ms step (advanceMatch: the time moves first, then the rules run).</summary>
        public void Advance()
        {
            if (done) return;
            time += StepMs;
            Step(StepMs / 1000.0);
            if (!done && time >= seconds * 1000) { decided = true; done = true; }
        }

        void Step(double dt)
        {
            double h = dt / Substeps;
            for (int k = 0; k < Substeps; k++)
            {
                double now = time - dt * 1000 + (k + 1) * h * 1000;
                if (endAt >= 0) continue;
                foreach (int i in order)
                {
                    var me = players[i];
                    if (gone[i] || me.outAt >= 0) continue;
                    if (me.respawnAt >= 0) { if (now >= me.respawnAt) Respawn(me, now); else continue; }
                    MoveFighter(i, me, now, h);
                    CheckBlast(me, now);
                }
                var inPlay = InPlay();
                Separate(inPlay.Where(me => me.ground >= 0).ToList(), h);
                // Hits of this sub-step: first all contacts, then all at once.
                contacts.Clear();
                CollectMelee(inPlay, now);
                MoveShots(inPlay, now, h);
                ResolveContacts(now);
                MoveItems(now, h);
                if (now >= nextItem) SpawnItem(now);
            }
            var standing = players.Where((p, i) => !gone[i] && p.outAt < 0).ToList();
            if (endAt < 0 && standing.Count <= 1)
            {
                endAt = time; winner = standing.Count > 0 ? standing[0].id : null; decided = true;
                if (winner != null) Emit("win", "Spiel!", winner);
            }
            if (endAt >= 0 && time - endAt >= EndDelay) done = true;
        }

        /// <summary>A tap: "a", "b" or a command (1 jump, 2 dodge/block, 3 pick up/throw), with the stick at that moment.</summary>
        public void Press(int index, string kind, int value = 0)
        {
            var me = players[index];
            if (gone[index] || me.outAt >= 0 || endAt >= 0) return;
            string k = kind == "a" ? "a" : kind == "b" ? "b" : value == 1 ? "j" : value == 2 ? "d" : value == 3 ? "t" : null;
            if (k == null || me.queue.Count >= 3) return;
            me.queue.Add(new Queued { k = k, x = inputs[index].x, y = inputs[index].y, at = time });
        }

        /// <summary>Giving up or leaving: out of the match at once.</summary>
        public void Remove(int index)
        {
            gone[index] = true;
            var me = players[index];
            if (me.outAt < 0) { me.outAt = time; me.lives = 0; me.respawnAt = -1; me.ledge = 0; }
        }

        /// <summary>Order best first (keys as in the rules' standings): still in, later out, lives, less damage, K.o.s.</summary>
        public List<Brawler> Standings() => players
            .OrderByDescending(p => p.outAt >= 0 ? 0 : 1).ThenByDescending(p => p.outAt >= 0 ? p.outAt : 0)
            .ThenByDescending(p => p.lives).ThenByDescending(p => -Round(p.dmg)).ThenByDescending(p => p.kos).ToList();

        public static bool SamePlace(Brawler a, Brawler b) =>
            (a.outAt >= 0) == (b.outAt >= 0) && (a.outAt >= 0 ? a.outAt : 0) == (b.outAt >= 0 ? b.outAt : 0) && a.lives == b.lives && Round(a.dmg) == Round(b.dmg) && a.kos == b.kos;

        // ---- bots ----------------------------------------------------------------------------

        /// <summary>Applies a bot's intent like botMatchInput/setMatchControl: held input first, then its taps.</summary>
        public void ApplyBot(int index, FightIntent intent)
        {
            double n = Math.Max(1, Hypot(intent.x, intent.y));
            inputs[index] = new FightInput { x = intent.x / n, y = intent.y / n, hb = intent.hb };
            if (intent.pressA) Press(index, "a");
            if (intent.pressB) Press(index, "b");
            if (intent.command != 0) Press(index, "n", intent.command);
        }

        public FightIntent Bot(int index)
        {
            var me = players[index];
            string id = me.id;
            if (gone[index] || !me.Alive || endAt >= 0) return default;
            uint salt = Hash(id + ":" + (long)Math.Floor(time / 350));
            double roll = salt % 1000 / 1000.0;
            int Toward(double x) => x > me.x ? 1 : -1;
            if (me.ledge != 0) return time - me.ledgeAt > 250 + salt % 400 ? new FightIntent { x = -me.ledge, command = roll < .3 ? 1 : 0 } : default;
            if (me.act == "charge")
            {
                var target = players.Where(o => o.id != id && o.Alive).OrderBy(a => Math.Abs(a.x - me.x)).FirstOrDefault();
                bool off = me.x < StageX0 || me.x > StageX1;
                bool hold = !off && time - me.actAt < 150 + salt % 500;
                return off ? new FightIntent { x = Toward(0) * .3, y = -1 } : new FightIntent { x = target != null ? Toward(target.x) : me.face, hb = hold };
            }
            bool offstage = me.x < StageX0 - .2 || me.x > StageX1 + .2;
            if (offstage || (me.ground < 0 && me.y < StageTop - .5))
            {
                int x = Toward(0);
                if (me.helpless || me.act != "" || time < me.hitUntil) return new FightIntent { x = x };
                if (me.vy < 0 && me.airJumps > 0 && me.y < StageTop + 1.5) return new FightIntent { x = x, command = 1 };
                if (me.vy < 0 && !me.upUsed && me.y < StageTop - .4) return new FightIntent { x = x * .4, y = -1, pressB = true };
                if (me.vy < 0 && !me.sideUsed && me.y > StageTop - 1.5 && Math.Abs(me.x) - StageX1 > 2.5) return new FightIntent { x = x, pressB = true };
                return new FightIntent { x = x };
            }
            if (me.act != "" || time < me.hitUntil) return default;
            var intent = BotOnStage(me, roll);
            bool beat = ((long)Math.Floor(time / 50) + Hash(id)) % 4 == 0;
            return beat || intent.hb ? intent : new FightIntent { x = intent.x, y = intent.y };
        }

        FightIntent BotOnStage(Brawler me, double roll)
        {
            string id = me.id;
            int Toward(double x) => x > me.x ? 1 : -1;
            var others = players.Where(o => o.id != id && o.Alive && o.x > StageX0 - 1 && o.x < StageX1 + 1).ToList();
            if (me.weapon == "")
            {
                var item = items.Where(i => i.ground && Math.Abs(i.y - me.y) < 1.5).OrderBy(a => Math.Abs(a.x - me.x)).FirstOrDefault();
                if (item != null && Math.Abs(item.x - me.x) < 6)
                {
                    if (Hypot(item.x - me.x, item.y - me.y - .4) < PickRange * .9) return new FightIntent { command = 3 };
                    return new FightIntent { x = Toward(item.x) };
                }
            }
            if (me.weapon == "potion" && me.dmg > 40) return new FightIntent { pressA = true };
            var target = others.OrderBy(a => Hypot(a.x - me.x, a.y - me.y)).FirstOrDefault();
            if (target == null) return new FightIntent { x = Math.Abs(me.x) > 3 ? Toward(0) : 0 };
            double dx = target.x - me.x, dy = target.y - me.y, adx = Math.Abs(dx);
            bool facing = Sign(dx) == me.face;
            bool nearEdge = me.x < StageX0 + 1 || me.x > StageX1 - 1;
            if ((me.weapon == "blaster" || me.weapon == "wand") && Math.Abs(dy) < 1 && adx < (me.weapon == "blaster" ? 11 : 8))
            {
                if (!facing) return new FightIntent { x = Sign(dx) * .5 };
                return roll < .45 ? new FightIntent { pressA = true } : default;
            }
            if (me.weapon == "bomb" && adx < 8 && adx > 2.5 && Math.Abs(dy) < 2) return facing ? new FightIntent { command = 3, x = Sign(dx) } : new FightIntent { x = Sign(dx) * .5 };
            if (adx < 1.2 && dy > 1 && dy < 3) return roll < .5 ? new FightIntent { pressA = true, y = -1 } : default;
            if (dy > 2 && adx < 3 && me.ground >= 0) return new FightIntent { x = Sign(dx), command = 1 };
            if (dy < -1.5 && me.ground > 0 && adx < 3) return new FightIntent { y = 1 };
            if (adx < 1.4 && Math.Abs(dy) < 1.2)
            {
                if (target.act != "" && target.act != "charge" && roll > .8 && me.ground >= 0) return new FightIntent { command = 2, y = LowAttack(target.act) ? 1 : 0 };
                if (facing && me.weapon == "" && me.ground >= 0)
                {
                    if (roll < .08) return new FightIntent { pressA = true, y = 1 };
                    if (roll < .14) return new FightIntent { pressA = true, x = Sign(dx) * .7, y = -.7 };
                    if (roll < .19) return new FightIntent { pressB = true };
                }
                if (target.dmg > 80 && roll < .25 && me.ground >= 0) return new FightIntent { x = Sign(dx), pressB = true, hb = true };
                if (roll < .55) return new FightIntent { x = facing ? 0 : Sign(dx), pressA = true };
                if (roll < .7) return new FightIntent { x = Sign(dx), pressA = true };
                return default;
            }
            if (adx < 4 && Math.Abs(dy) < 1 && roll < .08 && me.ground >= 0) return new FightIntent { x = Sign(dx), pressB = true };
            if (nearEdge && (target.x - me.x) * Sign(me.x) > 0) return new FightIntent { x = -Sign(me.x) };
            return new FightIntent { x = Sign(dx) * (adx > 2 ? 1 : .6), command = dy > 1.5 && me.ground >= 0 && roll < .3 ? 1 : 0 };
        }
    }
}
