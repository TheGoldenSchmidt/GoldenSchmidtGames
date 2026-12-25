using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// „Eine Strecke muss immer spielbar sein“: the rules every track has to pass, hand-made or generated. A
    /// track is never judged by its plan, but by drivers who really drive it.
    /// </summary>
    public static class TrackCheck
    {
        /// <summary>
        /// What „kurz“, „mittel“ and „lang“ mean: seconds of the test driver on GoldenSchmidts Tricky Tracks, seconds of the
        /// fastest bot over all laps in GoldenSchmidts Kart Adventure. Slower drivers need up to a third more.
        /// </summary>
        public static readonly (float from, float to)[] TrickyTime = { (15f, 28.5f), (28.5f, 45f), (45f, 85f) }, KartTime = { (50f, 95f), (95f, 138f), (138f, 215f) };

        /// <summary>Why the shape is no track, or null.</summary>
        public static string Shape(RaceTrack t)
        {
            if (t.Count < 200) return "zu kurz";
            var hit = t.Collisions();
            if (hit.Count > 0) return $"Überschneidung bei {hit[0].a:0}/{hit[0].b:0}";
            for (int i = 0; i < t.Count; i++)
            {
                ref readonly var o = ref t.samples[i];
                if (float.IsNaN(o.pos.X + o.pos.Y + o.pos.Z + o.fwd.X + o.up.X)) return "ungültige Zahl";
                // Nobody turns inside the road's own width.
                if (o.ground != Ground.None && MathF.Abs(o.curve) * (o.half + 0.5f) > 1f) return $"zu eng bei {i * t.ds:0}";
            }
            float before = t.start;
            foreach (float c in t.checkpoints)
            {
                if (t.At(c).ground == Ground.None || (!t.closed && c < before + 20f)) return $"Kontrollpunkt bei {c:0}";
                before = c;
            }
            foreach (var x in t.stretches)
            {
                if (x.part != Part.EngineOff) continue;
                // Without the engine the road has to run downhill all the way.
                for (float s = x.s + 2f; s < x.End - 2f; s += 3f) if (t.At(s).fwd.Y > -0.015f) return $"Motor aus ohne Gefälle bei {s:0}";
            }
            return null;
        }

        /// <summary>
        /// GoldenSchmidts Tricky Tracks: the driver gets round without a fall, fast and with great care, and from every
        /// checkpoint the next one can be reached from the rolling start. <paramref name="pace"/> is his lap.
        /// <paramref name="slack"/> widens the limits of the length: another processor rounds a little differently.
        /// </summary>
        public static string Tricky(RaceTrack t, out TrickyRun pace, float slack = 0f)
        {
            var (shortest, longest) = TrickyTime[(int)t.size]; shortest *= 1f - slack; longest *= 1f + slack;
            pace = null;
            string wrong = Shape(t);
            if (wrong != null) return wrong;
            pace = TrickyDriver.Lap(t, 1f, longest + 5f);
            if (!pace.finished || pace.falls > 0) return $"Testfahrer {(pace.finished ? "stürzt" : "kommt nicht an")} ({pace.car.body.s:0} m)";
            if (pace.result < shortest || pace.result > longest) return $"Fahrzeit {pace.result:0.0} s passt nicht zu {t.size}";
            var careful = TrickyDriver.Lap(t, 0.5f, longest * 1.6f);
            if (!careful.finished || careful.falls > 0) return $"vorsichtiger Fahrer stürzt ({careful.car.body.s:0} m)";
            for (int gate = 0; gate < t.checkpoints.Count; gate++)
                if (!FromGate(t, gate, 0.8f)) return $"ab Kontrollpunkt {gate + 1} nicht zu schaffen";
            return null;
        }

        /// <summary>From a checkpoint to the next one after a fall, without another fall.</summary>
        public static bool FromGate(RaceTrack t, int gate, float nerve)
        {
            var run = new TrickyRun(t) { next = gate + 1 };
            run.Respawn();
            var driver = new TrickyDriver { nerve = nerve };
            for (int i = 0; i < 4500 && run.falls == 0; i++)
            {
                run.Step(driver.Drive(run));
                if (run.finished || run.next > gate + 1) return true;
            }
            return false;
        }

        /// <summary>
        /// GoldenSchmidts Kart Adventure: a full field finishes one lap in good time, nobody keeps falling, and even a kart
        /// whose player never steers gets round, because barriers, rescue, cannon and glider carry it on.
        /// </summary>
        public static string Kart(RaceTrack t, float shortest = 22f, float longest = 72f, float slack = 0f)
        {
            string wrong = Shape(t);
            if (wrong != null) return wrong;
            if (t.checkpoints.Count < 3 || t.items.Count < 1) return "Kontrollpunkte oder Goldwürfel fehlen";
            var sim = new KartSim(t, 6, 0, 7, 1) { running = true };
            var none = Array.Empty<RaceInput>();
            while (sim.finishers < 6 && sim.Clock < longest * 1.5f) sim.Step(none);
            if (sim.finishers < 6)
            {
                string where = "";
                foreach (var k in sim.karts) if (!k.finished) where += $" {k.body.s:0} m";
                return $"nur {sim.finishers} Bots im Ziel, es hängen{where}";
            }
            float best = float.MaxValue; var falls = new int[6];
            foreach (var k in sim.karts) best = Math.Min(best, k.time);
            foreach (var n in sim.news) if (n.kind == KartEvent.Fall && ++falls[n.kart] > 3) return "ein Bot fällt immer wieder";
            if (best < shortest || best > longest) return $"Rundenzeit {best:0.0} s";
            var (from, to) = KartTime[(int)t.size]; from *= 1f - slack; to *= 1f + slack;
            if (best * t.laps < from || best * t.laps > to) return $"Fahrzeit {best * t.laps:0.0} s passt nicht zu {t.size}";
            float lazy = Lazy(t);
            return lazy > longest * 5f ? "ohne Lenken kein Durchkommen" : null;
        }

        /// <summary>Seconds a kart needs for one lap if its player only holds the gas.</summary>
        public static float Lazy(RaceTrack t, float limit = 320f)
        {
            var sim = new KartSim(t, 1, 1, 5, 1) { running = true }; var gas = new[] { new RaceInput { gas = true } };
            while (!sim.karts[0].finished && sim.Clock < limit) sim.Step(gas);
            return sim.karts[0].finished ? sim.Clock : 9999f;
        }
    }
}
