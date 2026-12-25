using System;
using System.Collections.Generic;

namespace GSG.Kombat
{
    /// <summary>
    /// How the ultis are staged: which clip both fighters show at a moment, where they are and how near the camera comes.
    /// Pure data and functions of the time since the first blow landed (ms), the same as the web view's kombatUlti.ts; the
    /// blows fall on the beats of the rules (gUlti, sUlti, fUlti). KombatGame.Ulti*.cs adds anvil, blades and claws.
    /// </summary>
    public sealed class KombatUlti
    {
        public enum Way { Smooth, In, Out, Flat }
        /// <summary>A clip from here to the next cut, between two phases; `loop`: length of one round of it instead.</summary>
        public readonly struct Cut
        {
            public readonly double from, loop, blend; public readonly string clip; public readonly float a, b; public readonly Way way;
            public Cut(double from, string clip, float a, float b, Way way = Way.Flat, double loop = 0, double blend = 60) { this.from = from; this.clip = clip; this.a = a; this.b = b; this.way = way; this.loop = loop; this.blend = blend; }
        }
        /// <summary>Value at a moment; the way there is smooth unless told otherwise.</summary>
        public readonly struct Key { public readonly double at, value; public readonly Way way; public Key(double at, double value, Way way = Way.Smooth) { this.at = at; this.value = value; this.way = way; } }
        /// <summary>What one of the two does: clips, forward from the attacker's place and up (m), and when it is out of sight.</summary>
        public sealed class Role { public Cut[] cuts; public Key[] z, y; public double goneFrom = -1, goneTo = -1; }

        public string act, faction, name;
        public Role by, on;
        public Key[] zoom;
        /// <summary>The last blow, from which the opponent flies by the rules; the moment the effects have died down.</summary>
        public double last, length;

        const float Flinch = .14f;
        const Way In = Way.In, Out = Way.Out, Flat = Way.Flat;
        static Cut C(double from, string clip, float a, float b, Way way = Flat, double loop = 0, double blend = 60) => new(from, clip, a, b, way, loop, blend);
        static Key K(double at, double value, Way way = Way.Smooth) => new(at, value, way);

        public static readonly IReadOnlyDictionary<string, KombatUlti> All = new Dictionary<string, KombatUlti>
        {
            // The uppercut throws the opponent onto the anvil that breaks out of the ground, two blows of the sun hammer, then the leap.
            ["gUlti"] = new KombatUlti
            {
                act = "gUlti", faction = "garde", name = "Amboss der Sonne", last = 3200, length = 4700,
                by = new Role
                {
                    cuts = new[] { C(0, "cross", .29f, .29f), C(130, "uppercut", .03f, .35f, In, 0, 90), C(400, "uppercut", .35f, .66f), C(840, "hammerFist", 0f, .3f, Out, 0, 180), C(1340, "hammerFist", .3f, .47f, In), C(1500, "hammerFist", .47f, .5f), C(1610, "hammerFist", .5f, .28f),
                        C(1900, "hammerFist", .28f, .47f, In), C(2060, "hammerFist", .47f, .52f), C(2200, "meteorHammer", 0f, .15f, Flat, 0, 160), C(2520, "meteorHammer", .15f, .52f), C(3200, "meteorHammer", .52f, .56f), C(3380, "meteorHammer", .56f, 1f) },
                    z = new[] { K(130, 0), K(400, .12), K(840, 0), K(1340, .1), K(2200, .1), K(2520, -.3), K(3200, .22, Flat), K(3420, .22), K(3880, 0) }, y = new[] { K(2520, 0), K(2880, 1.15, Out), K(3200, 0, In) }
                },
                on = new Role
                {
                    cuts = new[] { C(0, "hit", Flinch, Flinch), C(130, "hit", Flinch, .3f), C(400, "airHit", 0f, .6f, Flat, 0, 50), C(740, "knockdown", .34f, .48f, Flat, 0, 120), C(860, "knockdown", .48f, .62f), C(1500, "knockdown", .46f, .62f, Out, 0, 30), C(2060, "knockdown", .46f, .62f, Out, 0, 30) },
                    z = new[] { K(0, KombatSim.UltiGap) }, y = new[] { K(400, 0), K(620, 1.1, Out), K(860, .6, In) }
                },
                zoom = new[] { K(0, 1), K(240, 1.3), K(2200, 1.36), K(2850, 1.12), K(3200, 1.2, In), K(3560, 1.2), K(3900, 1) }
            },
            // The attacker melts into the night, five shadows cut through the opponent, blades lift them, the sickle falls from the moon.
            ["sUlti"] = new KombatUlti
            {
                act = "sUlti", faction = "schatten", name = "Nacht der tausend Klingen", last = 3040, length = 4500,
                by = new Role
                {
                    cuts = new[] { C(0, "cross", .29f, .29f), C(120, "crouch", 0f, 1f, Flat, 0, 120), C(2440, "hammerFist", .1f, .3f, Flat, 0, 0), C(2860, "hammerFist", .3f, .47f, In), C(3040, "hammerFist", .47f, .52f), C(3260, "hammerFist", .52f, 1f) },
                    z = new[] { K(120, 0), K(330, -.15), K(2440, -.15), K(3040, .12, Flat), K(3260, .12), K(3680, 0) }, y = new[] { K(335, 0), K(340, 2.7), K(2440, 2.7), K(2640, 2.5, Out), K(3040, 0, In) }, goneFrom = 330, goneTo = 2480
                },
                on = new Role
                {
                    cuts = new[] { C(0, "hit", Flinch, Flinch), C(130, "dizzy", .1f, .45f, Flat, 0, 160), C(610, "hitLight", .02f, .35f, Flat, 0, 25), C(850, "hit", .03f, .2f, Flat, 0, 25), C(1050, "hitLight", .02f, .3f, Flat, 0, 25), C(1210, "hit", .03f, .16f, Flat, 0, 25), C(1350, "hit", .06f, .34f, Flat, 0, 25),
                        C(1620, "dizzy", .15f, .4f, Flat, 0, 200), C(2050, "airHit", 0f, .4f, Out, 0, 50) },
                    z = new[] { K(0, KombatSim.UltiGap) }, y = new[] { K(2045, 0), K(2170, .6, Out), K(3040, .55) }
                },
                zoom = new[] { K(0, 1), K(300, 1.28), K(1360, 1.42), K(2050, 1.42), K(2240, 1.12, Out), K(2860, 1.1), K(3040, 1.24, In), K(3400, 1.2), K(3700, 1) }
            },
            // Two claws of lava clap together on the opponent, squeeze, slam them down and drag them under; the ground spits them out.
            ["fUlti"] = new KombatUlti
            {
                act = "fUlti", faction = "flammen", name = "Umarmung der Hölle", last = 3320, length = 4900,
                by = new Role
                {
                    cuts = new[] { C(0, "cross", .29f, .29f), C(130, "fightIdle", 0f, 1f, Flat, 1000, 160), C(1620, "hammerFist", 0f, .3f, Flat, 0, 140), C(1980, "hammerFist", .3f, .47f, In), C(2120, "hammerFist", .47f, .53f), C(2640, "uppercut", 0f, .2f, Flat, 0, 200), C(3180, "uppercut", .2f, .35f, In), C(3320, "uppercut", .35f, .42f), C(3560, "uppercut", .42f, 1f) },
                    z = new[] { K(130, 0), K(470, -.55), K(3480, -.55), K(3980, 0) }, y = new[] { K(0, 0) }
                },
                on = new Role
                {
                    cuts = new[] { C(0, "hit", Flinch, Flinch), C(130, "dizzy", .1f, .7f, Flat, 0, 160), C(1030, "hit", .04f, .2f, Flat, 0, 30), C(1470, "hit", .04f, .22f, Flat, 0, 30), C(2110, "airHit", 0f, .3f, Out, 0, 40), C(2420, "dizzy", 0f, 1f, Flat, 700, 160) },
                    z = new[] { K(0, KombatSim.UltiGap) }, y = new[] { K(1600, 0), K(1950, .85), K(2120, 0, In), K(2240, -.55, Out), K(3180, -.95), K(3320, -.4, In) }
                },
                zoom = new[] { K(0, 1), K(300, 1.24), K(1480, 1.36), K(1950, 1.12), K(2120, 1.3, In), K(3180, 1.36), K(3320, 1.14, In), K(3700, 1.05), K(4000, 1) }
            }
        };

        static double Shape(double u, Way way) => way switch { Way.In => u * u, Way.Out => 1 - (1 - u) * (1 - u), Way.Flat => u, _ => u * u * (3 - 2 * u) };
        public static double At(Key[] keys, double t)
        {
            if (t <= keys[0].at) return keys[0].value;
            for (int i = 1; i < keys.Length; i++)
                if (t < keys[i].at) return keys[i - 1].value + (keys[i].value - keys[i - 1].value) * Shape((t - keys[i - 1].at) / (keys[i].at - keys[i - 1].at), keys[i].way);
            return keys[keys.Length - 1].value;
        }

        /// <summary>What one of the two shows `t` ms after the first blow: clip, phase, its cut and the time (ms) the change to it takes.</summary>
        public (string clip, float phase, int cut, double blend, bool hidden) Pose(bool attacker, double t)
        {
            var role = attacker ? by : on; var cuts = role.cuts; int i = 0;
            while (i + 1 < cuts.Length && t >= cuts[i + 1].from) i++;
            var c = cuts[i]; double to = i + 1 < cuts.Length ? cuts[i + 1].from : KombatSim.Moves[act].ms;
            double u = c.loop > 0 ? ((t - c.from) % c.loop + c.loop) % c.loop / c.loop : Shape(Math.Min(1, Math.Max(0, (t - c.from) / Math.Max(1, to - c.from))), c.way);
            return (c.clip, (float)(c.a + (c.b - c.a) * u), i, c.blend, role.goneFrom >= 0 && t >= role.goneFrom && t < role.goneTo);
        }
        /// <summary>Where one of the two is, from the attacker's place: forward and up (m).</summary>
        public (double z, double y) Place(bool attacker, double t) { var role = attacker ? by : on; return (At(role.z, t), At(role.y, t)); }
    }
}
