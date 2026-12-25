using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// The kart race on several phones. Every phone computes its own kart, one of them also the bots; karts of
    /// other phones follow their reports (<see cref="RaceGuest"/>). Whoever drives a kart decides what hits it, so
    /// nobody is thrown off the road by something that was not on the own screen. Items, boxes and coins travel as
    /// events, one row of <see cref="EventFields"/> numbers each: kind, kart, value, other kart, four numbers.
    /// </summary>
    public sealed partial class KartSim
    {
        /// <summary><see cref="Kart.controller"/> of a kart that another phone drives.</summary>
        public const int Away = -2;
        public const int EventFields = 8;
        const int Fired = 100, Taken = 101, Shrinking = 102, Swapped = 103, Shower = 104;
        const int Down = 1, Left = 2, Right = 4, Level = 8, Turbo = 32, Strong = 64, Armored = 128, Small = 256, Flat = 512, Sails = 1024, Barrel = 2048, Lifted = 4096, Done = 8192;

        public bool Online { get; private set; }
        /// <summary>Seat in the room of each kart here (the own kart is always number 0 here).</summary>
        int[] seat = Array.Empty<int>();
        int people;
        /// <summary>What the other phones have to know since the last report.</summary>
        public readonly List<float> wire = new();
        readonly List<float> none = new();

        static bool Mine(Kart k) => k.controller != Away;
        int Here(int inRoom) => Array.IndexOf(seat, inRoom);

        /// <summary>Joins the room: <paramref name="seats"/>[i] is the room's seat of kart i, the first <paramref name="players"/> seats are people.</summary>
        public void Join(int[] seats, int players)
        {
            Online = true; seat = seats; people = players; ids = seats[0] * 100000;
            for (int i = 0; i < karts.Length; i++)
            {
                // The grid is the same on every phone: bots in front, people behind them.
                var k = karts[i]; int slot = seats[i] < players ? karts.Length - players + seats[i] : seats[i] - players;
                k.controller = i == 0 ? 0 : Away;
                k.Place(track, track.start - 7f - slot * 4.2f, slot % 2 == 0 ? -2.6f : 2.6f);
                k.way = -7f - slot * 4.2f; k.place = slot + 1;
                k.guest = new RaceGuest();
                var b = bots[i]; b.skill = 0.35f + 0.6f * seats[i] / Math.Max(1, karts.Length - 1);
            }
        }

        /// <summary>This phone drives the bots from now on, or no longer.</summary>
        public void Lead(bool on)
        {
            for (int i = 0; i < karts.Length; i++)
            {
                var k = karts[i];
                if (seat[i] < people || Mine(k) == on) continue;
                k.controller = on ? -1 : Away; k.guest.known = false; k.guest.age = 0f;
                if (on) { k.shrink = k.armor = 0f; k.cannon = 0f; k.respawn = 0f; k.gliding = false; if (!k.body.grounded || k.body.spot.ground == Ground.None) Return(k, k.way); }
            }
        }

        /// <summary>Back on the road after a reload, at the way of the last report.</summary>
        public void Return(Kart k, float way)
        {
            if (way <= 0f) return;
            float s = Solid(track.Wrap(track.start + way), out float moved);
            k.Place(track, s, 0f); k.way = way + moved; Gates(k); k.safe = 2f;
        }

        /// <summary>This phone hung for a moment: the race went on without it.</summary>
        public void Skip(int missed) { steps += missed; foreach (var k in karts) if (k.guest != null) k.guest.age += missed * Dt; }

        /// <summary>Somebody whose time is already known.</summary>
        public void Arrived(Kart k, float time) { if (k.finished) return; k.finished = true; k.time = time; finishers++; }

        void Gates(Kart k)
        {
            k.lap = Math.Clamp((int)MathF.Floor(k.way / track.Length), 0, laps); float inLap = k.way - k.lap * track.Length; k.next = 0;
            foreach (float c in track.checkpoints) { float gate = c - track.start; if (gate < 0f) gate += track.Length; if (inLap >= gate) k.next++; }
        }

        // ---- what this phone tells ---------------------------------------------------------------

        /// <summary>Reports of all karts this phone drives.</summary>
        public void Report(List<float> rows)
        {
            for (int i = 0; i < karts.Length; i++)
            {
                var k = karts[i];
                if (!Mine(k)) continue;
                int state = (k.body.grounded ? Down : 0) | (k.drift < 0 ? Left : k.drift > 0 ? Right : 0) | k.level * Level | (k.boost > 0f ? Turbo : 0) | (k.boostSpeed > 34f ? Strong : 0)
                    | (k.armor > 0f ? Armored : 0) | (k.shrink > 0f ? Small : 0) | (k.squash > 0f ? Flat : 0) | (k.gliding ? Sails : 0) | (k.cannon > 0f ? Barrel : 0) | (k.respawn > 0f ? Lifted : 0) | (k.finished ? Done : 0);
                RaceGuest.Write(rows, seat[i], k.body.pos + k.up * k.hop, k.body.vel, k.fwd, k.up, k.way, state, k.steer, k.lean, k.respawn > 0f ? k.respawn : k.coins);
            }
        }

        void Send(int kind, Kart k, int value = 0, int other = -1, float a = 0f, float b = 0f, float c = 0f, float d = 0f)
        {
            if (!Online) return;
            foreach (float v in new[] { kind, seat[k.index], value, other < 0 ? -1 : seat[other], a, b, c, d }) wire.Add(v);
        }

        /// <summary>News that change something for the others or that they should see and hear.</summary>
        void Forward(KartEvent kind, Kart k, int value, int other)
        {
            if (!Online || !Mine(k)) return;
            if (kind is KartEvent.Box or KartEvent.Coin or KartEvent.Use or KartEvent.Spin or KartEvent.Squash or KartEvent.Trick or KartEvent.Bounce or KartEvent.DriftBoost or KartEvent.Block or KartEvent.CannonOut or KartEvent.Finish or KartEvent.Shrunk)
                Send((int)kind, k, value, other, kind == KartEvent.Spin ? k.spin : kind == KartEvent.Finish ? k.time : 0f);
        }

        /// <summary>A new shot, trap or anvil; the others get the same one.</summary>
        void Fire(Shot s)
        {
            shots.Add(s);
            if (Online) Send(Fired, karts[s.owner], (int)s.kind * 8 + (s.life > 40f ? 1 : 0), s.target, s.id, s.s, s.lat, s.kind == KartItem.Oil || s.kind == KartItem.Anvil ? 0f : MathF.Round(s.dir * 10f) * 1000f + Math.Clamp(MathF.Round(s.slide * 10f), -499f, 499f));
        }

        void Take(Shot s, Kart by) => Send(Taken, by, 0, -1, s.id);

        /// <summary>Coins fall from the sky in front of a kart; the same ones on every phone.</summary>
        void Rain(Kart k, float s, int first, int luck)
        {
            var r = new RaceRandom((uint)luck + 9u); r.Next(); r.Next();
            for (int i = 0; i < 9; i++) rain.Add(new Shot { id = first + i, s = track.Wrap(s + 14f + i * 4f), lat = r.Range(-4.5f, 4.5f), life = 9f, height = 9f + i });
        }

        // ---- what the others tell ----------------------------------------------------------------

        /// <summary>Reports and events of another phone. <paramref name="late"/>: seconds since they were written.</summary>
        public void Hear(IReadOnlyList<float> rows, IReadOnlyList<float> events, float late)
        {
            for (int at = 0; rows != null && at + RaceGuest.Fields <= rows.Count; at += RaceGuest.Fields)
            {
                int i = Here((int)rows[at]);
                if (i < 0 || Mine(karts[i])) continue;
                var k = karts[i]; bool first = !k.guest.known;
                k.guest.Take(rows, at, late);
                if (first) { k.body.pos = k.guest.pos; k.fwd = k.guest.fwd; k.up = k.guest.up; }
                float s = track.Wrap(track.start + k.guest.way);
                if (first || MathF.Abs(track.Ahead(k.body.s, s)) > 15f) k.body.s = s;
            }
            for (int at = 0; events != null && at + EventFields <= events.Count; at += EventFields)
            {
                int i = Here((int)events[at + 1]), other = (int)events[at + 3] < 0 ? -1 : Here((int)events[at + 3]);
                if (i < 0 || Mine(karts[i])) continue;
                Heard((int)events[at], karts[i], (int)events[at + 2], other, events[at + 4], events[at + 5], events[at + 6], events[at + 7], Math.Clamp(late, 0f, 0.5f));
            }
        }

        void Heard(int kind, Kart k, int value, int other, float a, float b, float c, float d, float late)
        {
            switch (kind)
            {
                case Fired:
                    var item = (KartItem)(value / 8); float dir = MathF.Round(d / 1000f) , slide = (d - dir * 1000f) / 10f; dir /= 10f;
                    if (item is not (KartItem.Nugget or KartItem.Tracker or KartItem.Oil or KartItem.Anvil) || (item == KartItem.Anvil && other < 0) || shots.Count > 60) return;
                    shots.Add(new Shot { kind = item, id = (int)a, owner = k.index, target = other, s = track.Wrap(b + dir * late), lat = c + slide * late, dir = dir, slide = slide, height = item == KartItem.Anvil ? 22f : 0.6f,
                        life = item switch { KartItem.Oil => 45f, KartItem.Anvil => 2.2f, KartItem.Tracker => 9f, _ => 6f } });
                    return;
                case Taken:
                    foreach (var s in shots) if (s.id == (int)a) { s.gone = true; s.life = 0f; }
                    rain.RemoveAll(s => s.id == (int)a);
                    return;
                case Shrinking: Shrink(k); return;
                case Swapped: if (other >= 0 && Mine(karts[other])) Moved(karts[other], a, b, c, d, k); return;
                case Shower: Rain(k, a, (int)b, (int)c); return;
            }
            var news = (KartEvent)kind;
            switch (news)
            {
                case KartEvent.Box: int row = value / 16, box = value % 16; if (value >= 0 && row < boxes.Length && box < boxes[row].Length) boxes[row][box] = 4f; break;
                case KartEvent.Coin: if (value >= 0 && value < coins.Length) coins[value] = 12f; break;
                case KartEvent.Spin: k.spin = k.SpinTime = Math.Clamp(a, 0.1f, 2f); break;
                case KartEvent.Finish: if (!k.finished) { k.finished = true; k.time = a; finishers++; } break;
                case KartEvent.Use or KartEvent.Squash or KartEvent.Trick or KartEvent.Bounce or KartEvent.DriftBoost or KartEvent.Block or KartEvent.CannonOut or KartEvent.Shrunk: break;
                default: return;
            }
            this.news.Add(new KartNews { kind = news, kart = k.index, value = value, other = other });
        }

        /// <summary>One step of a kart that another phone drives.</summary>
        void Follow(Kart k)
        {
            var g = k.guest; var b = k.body;
            k.spin = Math.Max(0f, k.spin - Dt); k.hop = 0f;
            if (!g.known) { g.age += Dt; return; }
            var at = b.pos; g.Step(Dt, ref at, ref k.fwd, ref k.up); b.pos = at; b.vel = g.vel;
            bool Is(int flag) => (g.state & flag) != 0;
            k.respawn = Is(Lifted) ? Math.Max(0.01f, g.extra - g.age) : 0f;
            if (!Is(Lifted)) k.coins = (int)g.extra;
            b.spot = track.Locate(b.pos, ref b.s); b.lat = b.spot.lat; b.height = b.spot.height; b.grounded = Is(Down);
            k.speed = Vector3.Dot(b.vel, k.fwd); k.steer = g.steer; k.lean = g.lean;
            k.drift = Is(Left) ? -1 : Is(Right) ? 1 : 0; k.level = (g.state / Level) & 3;
            if (k.Drifting) k.swing = k.drift; k.sway = Damp(k.sway, k.Drifting ? 1f : 0f, Dt / 0.28f);
            k.boost = Is(Turbo) ? 0.2f : 0f; k.boostSpeed = Is(Turbo) ? Is(Strong) ? Kart.BoostSpeed : Kart.BoostSpeed - 3f : 0f;
            k.armor = Is(Armored) ? 1f : 0f; k.shrink = Is(Small) ? 1f : 0f; k.squash = Is(Flat) ? 0.3f : 0f;
            k.gliding = Is(Sails); k.cannon = Is(Barrel) ? CannonWait + 0.1f : 0f;
            if (!k.finished) k.way = g.Way;
            Gates(k);
        }

        /// <summary>Hidden and untouchable: no report for a while.</summary>
        public bool Vanished(Kart k) => Online && !Mine(k) && k.guest.Away;

        /// <summary>The other phone changed places with this kart (Glückswürfel).</summary>
        void Moved(Kart k, float s, float lat, float v, float way, Kart by)
        {
            if (k.finished || k.respawn > 0f || k.cannon > 0f) return;
            Cancel(k); k.Place(track, track.Wrap(s), lat); k.body.vel = k.fwd * Math.Clamp(v, 0f, 40f); k.way = way; Gates(k); k.safe = 1f;
            news.Add(new KartNews { kind = KartEvent.Swap, kart = by.index, other = k.index });
        }

        /// <summary>Places online: the times decide in the finish, the way before it.</summary>
        void OnlinePlaces()
        {
            foreach (var k in karts)
            {
                int place = 1;
                foreach (var o in karts)
                    if (o != k && (o.finished && (!k.finished || o.time < k.time || (o.time == k.time && seat[o.index] < seat[k.index])) || !o.finished && !k.finished && (o.way > k.way || (o.way == k.way && seat[o.index] < seat[k.index])))) place++;
                k.place = place;
            }
        }
    }
}
