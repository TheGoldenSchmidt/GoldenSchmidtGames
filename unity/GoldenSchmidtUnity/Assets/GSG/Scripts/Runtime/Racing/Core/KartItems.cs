using System;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>Items and luck of the kart race.</summary>
    public sealed partial class KartSim
    {
        /// <summary>
        /// Chance of each item by place (first … last): in front luck gives protection and traps, at the back
        /// speed and mischief. Order: Bellows, TripleBellows, Nugget, TripleNugget, Tracker, Oil, Anvil, Armor, Shrink, Dice.
        /// </summary>
        static readonly int[][] Chances =
        {
            new[] { 8, 0, 26, 4, 0, 42, 0, 0, 0, 20 },
            new[] { 18, 3, 24, 8, 14, 18, 2, 0, 0, 13 },
            new[] { 20, 9, 14, 11, 19, 9, 4, 2, 0, 12 },
            new[] { 18, 16, 8, 11, 18, 4, 7, 6, 2, 10 },
            new[] { 10, 24, 3, 9, 12, 0, 9, 14, 8, 11 },
            new[] { 4, 28, 0, 6, 7, 0, 9, 21, 14, 11 },
        };

        public static int Uses(KartItem item) => item is KartItem.TripleBellows or KartItem.TripleNugget ? 3 : 1;

        /// <summary>One draw for the statistics in the test.</summary>
        public KartItem PickFor(Kart k) => Pick(k);

        KartItem Pick(Kart k)
        {
            int count = karts.Length, row = count < 2 ? 0 : (int)MathF.Round((k.place - 1) * (Chances.Length - 1f) / (count - 1));
            int total = 0;
            foreach (int c in Chances[row]) total += c;
            int roll = random.Range(0, total);
            for (int i = 0; i < Chances[row].Length; i++) if ((roll -= Chances[row][i]) < 0) return (KartItem)(i + 1);
            return KartItem.Bellows;
        }

        void Draw(Kart k)
        {
            if (k.item != KartItem.None || k.roulette > 0f) return;
            k.roulette = 1.4f;
            k.coming = Pick(k);
        }

        void Roulette(Kart k)
        {
            if (k.roulette <= 0f || (k.roulette -= Dt) > 0f) return;
            k.roulette = 0f; k.item = k.coming; k.itemLeft = Uses(k.item);
            Tell(KartEvent.ItemReady, k, (int)k.item);
        }

        void Use(Kart k, bool back)
        {
            if (k.item == KartItem.None || k.respawn > 0f || k.spin > 0f || k.dice > 0f) return;
            var item = k.item;
            if (--k.itemLeft <= 0) k.item = KartItem.None;
            Tell(KartEvent.Use, k, (int)item);
            switch (item)
            {
                case KartItem.Bellows:
                case KartItem.TripleBellows: Boost(k, 1.15f, Kart.BoostSpeed + 1f); Tell(KartEvent.Boost, k); break;
                case KartItem.Nugget:
                case KartItem.TripleNugget: Throw(k, back, 0f); break;
                case KartItem.Tracker: Throw(k, back, 0f, KartItem.Tracker); break;
                case KartItem.Oil: Drop(k, back ? 11f : -2.6f); break;
                case KartItem.Anvil:
                    var first = Leader();
                    if (first == k) foreach (var o in karts) if (o.place == 2) first = o;
                    Fire(new Shot { id = ++ids, kind = KartItem.Anvil, owner = k.index, target = first.index, life = 2.2f, s = first.body.s, lat = first.body.lat, height = 22f });
                    break;
                case KartItem.Armor: k.armor = 6f; break;
                case KartItem.Shrink:
                    Shrink(k); Send(Shrinking, k);
                    break;
                case KartItem.Dice: k.dice = 0.9f; k.pips = random.Range(1, 7); break;
            }
        }

        void Shrink(Kart by)
        {
            foreach (var o in karts) if (o != by && Mine(o) && !Shielded(o) && !o.finished) { o.shrink = 3.5f + 2.5f * (karts.Length - o.place) / karts.Length; Cancel(o); LoseCoins(o, 1); Tell(KartEvent.Shrunk, o, 0, by.index); }
        }

        /// <summary>Glückswürfel: one bad face, five good ones.</summary>
        void Luck(Kart k)
        {
            Tell(KartEvent.Dice, k, k.pips);
            if (k.respawn > 0f) return;
            switch (k.pips)
            {
                case 1: Spin(k, 1.0f, k.index); break;
                case 2:
                    if (Online) { int luck = random.Range(0, 100000), first = ids + 1; ids += 9; Rain(k, k.body.s, first, luck); Send(Shower, k, 0, -1, k.body.s, first, luck); break; }
                    for (int i = 0; i < 9; i++) rain.Add(new Shot { id = ++ids, s = track.Wrap(k.body.s + 14f + i * 4f), lat = random.Range(-4.5f, 4.5f), life = 9f, height = 9f + i });
                    break;
                case 3: Boost(k, 2.4f, Kart.BoostSpeed + 2f); Tell(KartEvent.Boost, k); break;
                case 4: k.item = KartItem.TripleNugget; k.itemLeft = 3; break;
                case 5: Swap(k); break;
                default: k.armor = 5f; for (int i = 0; i < 5; i++) if (k.coins < MaxCoins) k.coins++; break;
            }
        }

        /// <summary>Changes places with the kart directly ahead (the leader gains a turbo instead).</summary>
        void Swap(Kart k)
        {
            Kart other = null;
            foreach (var o in karts) if (o.place == k.place - 1 && !o.finished && o.respawn <= 0f && !Vanished(o)) other = o;
            if (other == null || k.respawn > 0f || k.cannon > 0f || other.cannon > 0f || !k.body.grounded || !other.body.grounded || k.next != other.next || k.lap != other.lap)
            {
                Boost(k, 1.6f, Kart.BoostSpeed); Tell(KartEvent.Boost, k);
                return;
            }
            float s = k.body.s, lat = k.body.lat, v = Math.Max(k.speed, 15f), v2 = Math.Max(other.speed, 15f), way = k.way;
            Cancel(k); Cancel(other);
            k.Place(track, other.body.s, other.body.lat); k.body.vel = k.fwd * v2; k.way = other.way;
            if (Mine(other)) { other.Place(track, s, lat); other.body.vel = other.fwd * v; other.way = way; } else Send(Swapped, k, 0, other.index, s, lat, v, way);
            k.safe = other.safe = 1f;
            Tell(KartEvent.Swap, k, 0, other.index);
        }

        void Throw(Kart k, bool back, float side, KartItem kind = KartItem.Nugget)
        {
            float along = Vector3.Dot(k.fwd, k.body.spot.fwd), across = Vector3.Dot(k.fwd, k.body.spot.right);
            float v = Math.Max(k.speed, 0f) + 19f;
            var shot = new Shot
            {
                id = ++ids, kind = kind, owner = k.index, life = kind == KartItem.Tracker ? 9f : 6f,
                s = track.Wrap(k.body.s + (back ? -2.6f : 2.6f)), lat = k.body.lat + side,
                dir = back ? -26f : along * v, slide = back ? 0f : across * v, height = 0.6f
            };
            if (kind == KartItem.Tracker && !back)
                foreach (var o in karts) if (o.place == k.place - 1) shot.target = o.index;
            Fire(shot);
        }

        void Drop(Kart k, float ahead) => Fire(new Shot { id = ++ids, kind = KartItem.Oil, owner = k.index, s = track.Wrap(k.body.s + ahead), lat = k.body.lat, life = 45f });

        public static bool Shielded(Kart k) => k.armor > 0f || k.cannon > 0f || k.safe > 0f || k.respawn > 0f || k.squash > 0f;

        /// <summary>Hit: the kart spins out and drops coins. A short grace time follows, so nobody is juggled.</summary>
        void Spin(Kart k, float time, int by)
        {
            if (Shielded(k) || k.spin > 0f || k.finished) { if (k.armor > 0f) Tell(KartEvent.Block, k, 0, by); return; }
            k.spin = k.SpinTime = time; k.safe = time + 1.4f;
            k.boost = 0f; Cancel(k); LoseCoins(k, 3);
            Tell(KartEvent.Spin, k, 0, by);
        }

        void Flatten(Kart k)
        {
            if (Shielded(k) || k.finished) return;
            k.squash = 1.6f; k.safe = 3f; k.boost = 0f; Cancel(k); LoseCoins(k, 3);
            k.body.vel *= 0.35f;
            Tell(KartEvent.Squash, k);
        }

        void Shots()
        {
            for (int i = rain.Count - 1; i >= 0; i--)
            {
                var c = rain[i];
                c.height = Math.Max(0f, c.height - 14f * Dt); c.life -= Dt;
                foreach (var k in karts)
                {
                    if (c.gone || c.height > 1.5f || !Mine(k) || k.respawn > 0f || MathF.Abs(track.Ahead(k.body.s, c.s)) > 1.4f || MathF.Abs(k.body.lat - c.lat) > 1.5f) continue;
                    c.gone = true; Take(c, k); Coin(k, -1);
                }
                if (c.gone || c.life <= 0f) rain.RemoveAt(i);
            }
            for (int i = shots.Count - 1; i >= 0; i--)
            {
                var a = shots[i];
                a.life -= Dt;
                if (a.kind == KartItem.Anvil) FallAnvil(a);
                else Roll(a);
                if (a.life <= 0f) a.gone = true;
                if (a.gone) shots.RemoveAt(i);
            }
        }

        void FallAnvil(Shot a)
        {
            var k = karts[a.target];
            // Hovers over the leader, then drops at the kart's last speed: a turbo or the brake at that moment escapes.
            if (a.life > 0.55f) { a.s = k.body.s; a.lat = k.body.lat; a.dir = Math.Max(0f, k.speed); a.height = 7f + 15f * Math.Clamp((a.life - 1.4f) / 0.8f, 0f, 1f); a.pos = track.Point(a.s, a.lat, a.height); return; }
            a.s = track.Wrap(a.s + a.dir * Dt);
            a.height = 7f * Math.Clamp(a.life / 0.55f, 0f, 1f);
            a.pos = track.Point(a.s, a.lat, a.height);
            if (a.life > 0f) return;
            a.gone = true;
            foreach (var o in karts) if (o.index != a.owner && Mine(o) && MathF.Abs(track.Ahead(o.body.s, a.s)) < 3.2f && MathF.Abs(o.body.lat - a.lat) < 3f) Flatten(o);
            Tell(KartEvent.Hit, k, (int)KartItem.Anvil, a.owner);
        }

        void Roll(Shot a)
        {
            if (a.kind != KartItem.Oil)
            {
                ref readonly var o = ref track.samples[track.Index(a.s)];
                if (a.kind == KartItem.Tracker && a.target >= 0)
                {
                    var t = karts[a.target];
                    float d = track.Ahead(a.s, t.body.s);
                    a.dir = 41f;
                    float line = d < 30f && d > 0f ? t.body.lat : Math.Clamp(track.CurveAhead(a.s, 5f, 25f) * 120f, -0.6f, 0.6f) * o.half;
                    a.lat += Math.Clamp(line - a.lat, -11f * Dt, 11f * Dt);
                }
                a.s = track.Wrap(a.s + a.dir * Dt);
                a.lat += a.slide * Dt;
                float right = o.half + o.shoulderR - 0.5f, left = -o.half - o.shoulderL + 0.5f;
                if (a.lat > right) { if (o.wallR) { a.lat = right; a.slide = -MathF.Abs(a.slide) * 0.9f; } else a.gone = true; }
                if (a.lat < left) { if (o.wallL) { a.lat = left; a.slide = MathF.Abs(a.slide) * 0.9f; } else a.gone = true; }
                // Shots skip across gaps; everything else would only punish throwing at the ramp.
                a.pos = track.Point(a.s, a.lat, 0.55f);
            }
            else a.pos = track.Point(a.s, a.lat, 0.04f);
            foreach (var k in karts)
            {
                if (!Mine(k) || k.respawn > 0f || k.cannon > 0f || k.body.height > 1.6f || (k.index == a.owner && (a.kind == KartItem.Tracker || (a.kind == KartItem.Nugget && a.life > 5.6f) || (a.kind == KartItem.Oil && a.life > 43.8f)))) continue;
                if (MathF.Abs(track.Ahead(k.body.s, a.s)) > 1.25f || MathF.Abs(k.body.lat - a.lat) > (a.kind == KartItem.Oil ? 1.5f : 1.25f)) continue;
                a.gone = true; Take(a, k);
                Tell(KartEvent.Hit, k, (int)a.kind, a.owner);
                Spin(k, a.kind == KartItem.Oil ? 0.95f : 1.15f, a.owner);
                return;
            }
            // A nugget clears an oil puddle, two nuggets break each other.
            if (a.kind == KartItem.Oil) return;
            foreach (var o in shots)
                if (o != a && !o.gone && o.kind != KartItem.Anvil && MathF.Abs(track.Ahead(o.s, a.s)) < 1f && MathF.Abs(o.lat - a.lat) < 1.1f && o.owner != a.owner) { o.gone = a.gone = true; o.life = 0f; }
        }
    }
}
