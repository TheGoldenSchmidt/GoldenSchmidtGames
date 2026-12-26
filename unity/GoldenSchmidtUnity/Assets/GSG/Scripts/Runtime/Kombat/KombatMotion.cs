using System;
using System.Collections.Generic;

namespace GSG.Kombat
{
    /// <summary>One interval of an attack, including the individual blows of both super moves.</summary>
    public sealed class KombatMotion
    {
        // A clip per contact. The simulation owns both the active windows and the recovery.
        internal static readonly Dictionary<string, string[]> Strikes = new()
        {
            ["gS1"] = new[] { "punch" }, ["gS2"] = new[] { "cross" }, ["gK3"] = new[] { "kickFront" },
            ["gT1"] = new[] { "kickFront" }, ["gT2"] = new[] { "kickHigh" }, ["gS3"] = new[] { "uppercut" },
            ["gFS"] = new[] { "hammerFist" }, ["gFS2"] = new[] { "cross" }, ["gFT"] = new[] { "kickFront" }, ["gBS"] = new[] { "hook" },
            ["gBT"] = new[] { "roundhouseKick" }, ["gDS"] = new[] { "uppercut" }, ["gDT"] = new[] { "sweep" },
            ["gJS"] = new[] { "airPunch" }, ["gJT"] = new[] { "jumpKick" }, ["gSturz"] = new[] { "goldCrown" }, ["gDive"] = new[] { "goldDive" },
            ["gSuper"] = new[] { "cross" }, ["gUlti"] = new[] { "uppercut", "hammerFist", "hammerFist", "meteorHammer" }, ["gMeteor"] = new[] { "meteorHammer" },
            ["sS1"] = new[] { "punch" }, ["sS2"] = new[] { "cross" }, ["sS3"] = new[] { "bodyCheck" },
            ["sK2"] = new[] { "kickFront" }, ["sS4"] = new[] { "punch" }, ["sK5"] = new[] { "roundhouseKick" },
            ["sT1"] = new[] { "kickFront" }, ["sFS"] = new[] { "cross" }, ["sFT"] = new[] { "kickHigh" },
            ["sBS"] = new[] { "hook" }, ["sBT"] = new[] { "kickFront" }, ["sBT2"] = new[] { "roundhouseKick" },
            ["sDS"] = new[] { "uppercut" }, ["sDT"] = new[] { "kickLow" },
            ["sJS"] = new[] { "airPunch" }, ["sJT"] = new[] { "jumpKick" }, ["sSchritt"] = new[] { "shadowStep" },
            ["sRutsch"] = new[] { "shadowSlide" }, ["sSuper"] = new[] { "cross" }, ["sUlti"] = new[] { "cross", "hook", "kickHigh", "airPunch", "roundhouseKick", "sunPulse", "hammerFist" }, ["sPort"] = new[] { "portKick" }, ["sMond"] = new[] { "shadowMoon" },
            ["fS1"] = new[] { "punch" }, ["fS2"] = new[] { "cross" }, ["fS3"] = new[] { "uppercut" },
            ["fK2"] = new[] { "kickFront" }, ["fH3"] = new[] { "hook" }, ["fR4"] = new[] { "roundhouseKick" },
            ["fT1"] = new[] { "kickFront" }, ["fFS"] = new[] { "shoulder" }, ["fFS2"] = new[] { "hammerFist" }, ["fFT"] = new[] { "kickHigh" },
            ["fBS"] = new[] { "hook" }, ["fBT"] = new[] { "roundhouseKick" }, ["fDS"] = new[] { "uppercut" }, ["fDT"] = new[] { "sweep" },
            ["fJS"] = new[] { "airPunch" }, ["fJT"] = new[] { "jumpKick" }, ["fPuls"] = new[] { "sunPulse" }, ["fSprung"] = new[] { "cross" },
            ["fHaken"] = new[] { "uppercut" }, ["fDive"] = new[] { "goldDive" },
            ["fSuper"] = new[] { "cross" }, ["fUlti"] = new[] { "sunPulse", "cross", "hammerFist", "uppercut" }, ["fMeteor"] = new[] { "meteorHammer" }
        };

        /// <summary>The feet of the Meteorhammer leave the ground at this time of its clip (ms).</summary>
        public const float Leaps = 233;

        // Projectile specials with a casting clip on every skeleton; those of the Flammenteufel are in Own, without it they throw (k_throw).
        static readonly Dictionary<string, string> Casts = new()
        {
            ["gTaler"] = "goldCoin", ["sKlinge"] = "shadowBlade", ["gBann"] = "goldBind", ["gStatue"] = "goldStatue", ["sKette"] = "chainHook", ["sFontaene"] = "shadowGeyser"
        };

        /// <summary>
        /// Clips only the figures of the Flammenteufel bring along (own fight file): state, where in the clip the blow, the
        /// throw or the leap falls, when in the move, and when the clip is over (ms; 0: with the move), its last pose holds. Without the clip the shared one of <see cref="Bind"/> plays.
        /// </summary>
        public static readonly IReadOnlyDictionary<string, (string state, float peak, double at, double over)> Own = new Dictionary<string, (string, float, double, double)>
        {
            ["fSprung"] = ("k_fireLeap", .52f, 430, 0), ["fBall"] = ("k_fireBall", .389f, 240, 0), ["fGift"] = ("k_gasThrow", .581f, 420, 0),
            // Up and down in real time, as long as the fighter is in the air.
            ["fHaken"] = ("k_fireHook", .25f, 667 * .25, 667), ["fDive"] = ("k_fireStar", 1f / 3, 400 / 3d, 400)
        };
        public static float OwnPhase((string state, float peak, double at, double over) own, double t, double ms) => t < own.at ? CombatClip.Between(0f, own.peak, t / own.at) : CombatClip.Between(own.peak, 1f, (t - own.at) / ((own.over > 0 ? own.over : ms) - own.at));

        public string State;
        string hitSuffix;

        // A later blow of a super can still connect after an intermediate miss.
        public bool Connected(List<string> ids)
        {
            if (hitSuffix == null) return false;
            foreach (var id in ids)
                if (id.EndsWith(hitSuffix, StringComparison.Ordinal)) return true;
            return false;
        }

        public double Start, Contact, End, AirAt = double.PositiveInfinity;
        /// <summary>The clip is over at this time (ms), its last pose holds until the move ends.</summary>
        public double Played = double.PositiveInfinity;
        public float First, Entry, Peak, Last;

        public static Dictionary<string, KombatMotion[]> Bind(IReadOnlyDictionary<string, CombatClip> clips)
        {
            var result = new Dictionary<string, KombatMotion[]>();
            foreach (var (act, move) in KombatSim.Moves)
            {
                if (act == "fatality") continue; // Driven by the faction finisher.
                var hits = move.hits;
                if (move.slam != null)
                {
                    // One movement for all its blows: it starts in the air (the Meteorhammer where its feet leave the ground) and strikes with the landing.
                    var id = Strikes[act][0]; var fall = clips[id]; float off = id == "meteorHammer" ? Leaps / fall.ms : 0f;
                    result[act] = new[] { new KombatMotion { State = fall.State, End = move.ms, Contact = move.slam[1], First = off, Entry = off, Peak = fall.peak, Last = 1, hitSuffix = ":0" } };
                    continue;
                }
                var seq = result[act] = new KombatMotion[hits?.Length ?? 1];
                for (int i = 0; i < seq.Length; i++)
                {
                    // The shared stand-in of the leap through the flames has no teleport of its own: the blow starts where the fighter appears.
                    double start = i > 0 ? (hits[i - 1].to + hits[i].from) / 2 : act == "fSprung" ? 280 : 0;
                    double end = i + 1 < seq.Length ? (hits[i].to + hits[i + 1].from) / 2 : move.ms;
                    var m = seq[i] = new KombatMotion { Start = start, End = end, Last = 1 };
                    if (hits != null)
                    {
                        m.hitSuffix = ":" + i;
                        var hit = hits[i];
                        m.Contact = (hit.from + hit.to) / 2;
                        if (move.nextFrom > 0) m.Contact = Math.Min(move.nextFrom, m.Contact);
                        var clip = clips[Strikes[act][i]];
                        m.State = clip.State; m.Entry = clip.linkIn; m.Peak = clip.peak;
                        if (i + 1 < seq.Length) m.Last = clip.linkOut;
                        // The stand-in of the Flammenhaken: up to the high point of the uppercut, then the flight
                        // loop when the hit window closes, before the feet settle.
                        if (act == "fHaken") { m.Peak = 8f / 20; m.Last = 10f / 20; m.AirAt = hit.to; }
                        // They hit until they land or slide out: the clip runs in real time, its last pose holds.
                        // The clip of the Schattensprung includes the vanishing.
                        if (act is "gDive" or "sPort" or "fDive" or "gSturz" or "sRutsch") { m.Entry = 0; m.Contact = clip.peak * clip.ms; m.Played = clip.ms; }
                        if (m.Contact < hit.from || m.Contact >= hit.to || m.Contact <= start || m.Contact >= end)
                            throw new InvalidOperationException("Ungültiges Kontaktfenster: " + act);
                    }
                    else if (KombatSim.IsThrow(act))
                    {
                        // The Garde throws over the shoulder, the Schattenklan pushes away; the grab lands at the throw moment.
                        var clip = clips[act == "gThrow" ? "throwOver" : "throwPush"];
                        m.State = clip.State; m.Peak = clip.peak; m.Contact = KombatSim.ThrowAt;
                    }
                    else if (KombatSim.IsStep(act))
                    {
                        // Push-off, slide and guard again over the whole step.
                        var clip = clips[act.EndsWith("Dash") ? "dashStep" : "backStep"];
                        m.State = clip.State; m.Contact = -1;
                    }
                    else if (move.shotKind != null && Casts.TryGetValue(act, out var cast))
                    {
                        var clip = clips[cast];
                        m.State = clip.State; m.Peak = clip.peak; m.Contact = move.shotAt;
                    }
                    else if (move.shotKind != null)
                    {
                        m.State = "k_throw"; m.First = m.Entry = 4f / 40; m.Peak = 11f / 40; m.Last = 30f / 40;
                        m.Contact = move.shotAt;
                    }
                    else
                    {
                        var id = act switch
                        {
                            "land" => "land", "getup" => "getUp", "breaker" => "sunPulse",
                            "gSchild" => "goldShield", "gKonter" => "goldCounter",
                            _ => throw new InvalidOperationException("Fehlender Zug: " + act)
                        };
                        var clip = clips[id];
                        m.State = clip.State; m.Peak = clip.peak;
                        m.Contact = act == "gSchild" ? KombatSim.ParryFrom : act == "gKonter" || act == "breaker" ? 0 : -1;
                        if (act == "land") { m.First = clip.linkIn; m.Last = clip.linkOut; }
                    }
                }
            }
            return result;
        }

        public static bool Follows(string previous, double age, string act)
        {
            var move = KombatSim.MoveOf(previous);
            return move != null && age >= move.nextFrom && age < move.ms && (act == move.nextA || act == move.nextB);
        }

        public double BlendAt(double t) => Contact < 0 ? 45 : Math.Clamp((Contact - t) * .6, 0, 50);

        public float Phase(double t, bool linked, bool landed)
        {
            float first = linked ? Entry : First;
            if (Contact < 0) return CombatClip.Between(first, Last, (t - Start) / (End - Start));
            if (t < Contact) return landed ? Peak : CombatClip.Between(first, Peak, (t - Start) / (Contact - Start));
            return CombatClip.Between(Peak, Last, (t - Contact) / (Math.Min(Played, Math.Min(AirAt, End)) - Contact));
        }
    }
}
