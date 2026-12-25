using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    public enum KartItem : byte { None, Bellows, TripleBellows, Nugget, TripleNugget, Tracker, Oil, Anvil, Armor, Shrink, Dice }

    public enum KartEvent : byte
    {
        Hop, DriftStart, DriftLevel, DriftBoost, Boost, Pad, Coin, CoinsLost, Box, ItemReady, Use, Hit, Spin, Squash, Block, Bump, Wall,
        Land, Trick, Fall, Respawn, Lap, Finish, Shrunk, Dice, Swap, StartBoost, StartStall, Slipstream, GoldRush,
        LuckField, Bounce, CannonIn, CannonOut, Glide, GlideEnd, MagnetHit, BarrelHit
    }

    /// <summary>What happened, to whom, with one number (drift level, item, dice pips, lap …).</summary>
    public struct KartNews { public KartEvent kind; public int kart, value, other; }

    /// <summary>
    /// One kart. Opposite of the GoldenSchmidts Tricky Tracks car: light, upright and direct. The hop sets the drift direction,
    /// the drift holds a line by itself and the longer it lasts the stronger the turbo; speed is hardly lost.
    /// </summary>
    public sealed class Kart
    {
        public const float TopSpeed = 25f, BoostSpeed = 35f, SlowSpeed = 12.5f, Pull = 15f, BoostPull = 42f, Brakes = 26f;
        public static readonly float[] DriftLevels = { 0.5f, 1.5f, 2.8f };
        public static readonly float[] DriftBoosts = { 0.55f, 1.0f, 1.6f };

        public int index, controller;
        public readonly RaceBody body = new() { gravity = 30f, stick = 24f, radius = 0.85f, bounce = 0.35f };
        public Vector3 fwd = Vector3.UnitZ, up = Vector3.UnitY;
        public float steer, speed, lean;
        /// <summary>Drift: direction (0 = none), charge in seconds and reached level 0…3.</summary>
        public int drift, level;
        public float charge;
        /// <summary>How far the kart has swung into the drift (0 … 1) and to which side: the line opens and closes softly, never at once.</summary>
        public float sway; public int swing;
        public float hop, hopSpeed;
        public float boost, boostSpeed, spin, squash, armor, shrink, safe, stream, trick, ghost;
        public bool tricked;
        public int coins;
        public KartItem item; public int itemLeft; public float roulette;
        public KartItem coming;
        /// <summary>The luck die is still rolling (seconds) and what it will show.</summary>
        public float dice; public int pips;
        public int lap, next, place;
        /// <summary>Way driven in metres since the start line; decides the place.</summary>
        public float way;
        public bool finished; public float time;
        public float respawn, stuck;
        /// <summary>Seconds in the cannon barrel or in flight out of it (0 = not), its stretch, and hanging on the glider.</summary>
        public float cannon, flown; public Stretch shot; public bool gliding;
        public float luckWait, slide;
        public Vector3 push;
        public bool held, hopHeld;
        /// <summary>Online: the reports of the phone that drives this kart.</summary>
        public RaceGuest guest;

        public bool Drifting => drift != 0;
        public bool Out => spin > 0f || squash > 0f || respawn > 0f;
        public float Size => shrink > 0f ? 0.55f : 1f;
        public float SpinTime = 1.1f;

        public void Place(RaceTrack track, float s, float lat)
        {
            body.Place(track, s, lat, 0f);
            fwd = body.spot.fwd; up = body.spot.up;
            speed = steer = lean = hop = hopSpeed = charge = cannon = slide = sway = 0f; drift = level = swing = 0; gliding = false;
        }
    }

    /// <summary>A gold nugget or tracker hammer on the road, or an oil puddle; moves in track coordinates.</summary>
    public sealed class Shot
    {
        public KartItem kind;
        public int id, owner, target = -1;
        public float s, lat, dir, slide, life, height;
        public Vector3 pos;
        public bool gone;
    }

    /// <summary>
    /// The whole kart race: movement, drift turbo, items, luck and chaos for all karts. Deterministic from its
    /// seed; players and bots go through the same <see cref="Step"/>. Bots are in KartBots.cs, items in KartItems.cs.
    /// </summary>
    public sealed partial class KartSim
    {
        public const float Dt = 0.01f;
        public const int MaxCoins = 10;
        public readonly RaceTrack track;
        public readonly Kart[] karts;
        public readonly List<KartNews> news = new();
        public readonly List<Shot> shots = new();
        /// <summary>Seconds until each item box / coin is back (0 = there).</summary>
        public readonly float[][] boxes; public readonly float[] coins;
        public readonly RaceRandom random;
        public readonly int laps;
        public int steps, humans, finishers;
        public bool running, rush;
        /// <summary>Luck coins rained onto the road (Glückswürfel).</summary>
        public readonly List<Shot> rain = new();
        int ids;

        public float Clock => steps * Dt;

        public KartSim(RaceTrack track, int count, int humans, uint seed, int laps = 0)
        {
            this.track = track; this.humans = humans; this.laps = laps > 0 ? laps : track.laps;
            random = new RaceRandom(seed * 2654435761u + 77u);
            karts = new Kart[count]; bots = new Bot[count];
            boxes = new float[track.items.Count][];
            for (int i = 0; i < boxes.Length; i++) boxes[i] = new float[track.items[i].lats.Length];
            coins = new float[track.coins.Count];
            for (int i = 0; i < count; i++)
            {
                // Players start at the back: the field in front is part of the fun.
                int slot = i < humans ? count - humans + i : i - humans;
                karts[i] = new Kart { index = i, controller = i < humans ? i : -1 };
                karts[i].Place(track, track.start - 7f - slot * 4.2f, slot % 2 == 0 ? -2.6f : 2.6f);
                karts[i].way = -7f - slot * 4.2f;
                karts[i].place = slot + 1;
                bots[i] = new Bot { skill = 0.35f + 0.6f * i / Math.Max(1, count - 1), line = random.Range(-1f, 1f), mood = random.Range(0f, 10f) };
            }
        }

        void Tell(KartEvent kind, Kart k, int value = 0, int other = -1) { news.Add(new KartNews { kind = kind, kart = k.index, value = value, other = other }); Forward(kind, k, value, other); }

        /// <summary>Reward for pressing the gas (or drift on the phone) at the right moment of the countdown; early means a stall.</summary>
        public void Launch(int kart, float before)
        {
            var k = karts[kart];
            if (before >= 0f && before < 0.45f) { Boost(k, 1.1f, Kart.BoostSpeed); Tell(KartEvent.StartBoost, k); }
            else if (before > 1.35f) { k.spin = 0.7f; k.SpinTime = 0.7f; Tell(KartEvent.StartStall, k); }
        }

        public void Boost(Kart k, float time, float speed)
        {
            if (time > k.boost) k.boost = time;
            k.boostSpeed = Math.Max(k.boost > 0f ? k.boostSpeed : 0f, speed);
        }

        /// <summary>Advances everything by <see cref="Dt"/>; <paramref name="inputs"/> holds the players' wishes, bots decide themselves.</summary>
        public void Step(RaceInput[] inputs)
        {
            if (!running) return;
            steps++;
            if (!rush && Leader().lap >= laps - 1 && Leader().way > (laps - 1) * track.Length) { rush = true; Tell(KartEvent.GoldRush, Leader()); }
            foreach (var row in boxes) for (int i = 0; i < row.Length; i++) if (row[i] > 0f) row[i] = Math.Max(0f, row[i] - Dt * (rush ? 2.5f : 1f));
            for (int i = 0; i < coins.Length; i++) if (coins[i] > 0f) coins[i] = Math.Max(0f, coins[i] - Dt * (rush ? 2f : 1f));
            foreach (var k in karts)
            {
                if (k.controller == Away) { Follow(k); continue; }
                bool bot = k.controller < 0 || k.finished;
                Move(k, bot ? Think(k) : inputs[k.controller]);
            }
            Contacts();
            Shots();
            Places();
        }

        public Kart Leader() { var best = karts[0]; foreach (var k in karts) if (k.place < best.place) best = k; return best; }

        static float Damp(float from, float to, float rate) => MathF.Abs(to - from) <= rate ? to : from + MathF.Sign(to - from) * rate;

        void Move(Kart k, RaceInput input)
        {
            var b = k.body;
            k.squash = Math.Max(0f, k.squash - Dt); k.armor = Math.Max(0f, k.armor - Dt); k.safe = Math.Max(0f, k.safe - Dt);
            if (k.shrink > 0f && (k.shrink -= Dt) <= 0f) k.shrink = 0f;
            Roulette(k);
            if (k.dice > 0f && (k.dice -= Dt) <= 0f) { k.dice = 0f; Luck(k); }
            k.luckWait = Math.Max(0f, k.luckWait - Dt);
            if (k.respawn > 0f) { Rescue(k); return; }
            if (k.cannon > 0f) { Shoot(k, input); return; }
            if (k.spin > 0f) { k.spin = Math.Max(0f, k.spin - Dt); input = new RaceInput(); }
            if (k.squash > 0f) input.item = input.drift = false;

            float want = Math.Clamp(input.steer, -1f, 1f);
            k.steer = Damp(k.steer, want, (k.Drifting ? 5f : MathF.Abs(want) < MathF.Abs(k.steer) || want * k.steer < 0f ? 12f : 8f) * Dt);
            if (input.item && !k.held) Use(k, input.back);
            k.held = input.item;

            bool wasDown = b.grounded, slow = b.grounded && !b.spot.onRoad;
            float top = Top(k, slow);
            if (b.grounded) Roll(k, input, top, slow);
            else if ((b.spot.effect & Effect.Glider) != 0 && track.Find(Part.Glider, b.s, out var sail)) Glide(k, input, sail);
            else Fly(k, input);
            if (b.grounded && k.gliding) { k.gliding = false; Tell(KartEvent.GlideEnd, k); }
            if (b.grounded && (b.spot.effect & Effect.Cannon) != 0 && track.Find(Part.Cannon, b.s, out var barrel) && track.Ahead(barrel.s, b.s) < 5f) { Load(k, barrel); return; }

            // The hop is only shown; contact with the road stays, so the drift direction is caught reliably.
            if (k.hop > 0f || k.hopSpeed > 0f)
            {
                k.hopSpeed -= 30f * Dt; k.hop += k.hopSpeed * Dt;
                if (k.hop <= 0f) { k.hop = 0f; k.hopSpeed = 0f; Landed(k, input); }
            }

            b.vel += k.push; k.push = Vector3.Zero;
            if (b.grounded)
                foreach (var belt in track.belts)
                {
                    float d = track.Ahead(belt.s, b.s);
                    if (d >= 0f && d <= belt.length && MathF.Abs(b.lat - belt.lat) <= belt.half) b.pos += b.spot.fwd * (belt.push * Dt);
                }
            float from = b.s;
            b.Step(track, Dt);
            if (b.landed > 3f)
            {
                Tell(KartEvent.Land, k, (int)b.landed);
                if (k.tricked) { Boost(k, 0.9f, Kart.BoostSpeed); Tell(KartEvent.Boost, k, 1); }
            }
            if (b.grounded) k.tricked = false;
            if (wasDown && !b.grounded) k.trick = 0f;
            if (MathF.Abs(b.bumped) > 3f)
            {
                Tell(KartEvent.Wall, k, (int)MathF.Abs(b.bumped));
                k.speed *= 1f - Math.Min(0.45f, MathF.Abs(b.bumped) * 0.03f);
                k.fwd = Vector3.Normalize(Vector3.Lerp(k.fwd, b.spot.fwd, 0.25f));
                if (MathF.Abs(b.bumped) > 9f) Cancel(k);
            }
            k.fwd = b.Slide(k.fwd, 3.4f * Dt);
            k.up = Vector3.Normalize(Vector3.Lerp(k.up, b.grounded ? b.spot.up : Vector3.UnitY, 1f - MathF.Exp(-(b.grounded ? 16f : 3f) * Dt)));

            if (b.grounded || k.gliding) Pickups(k, from);
            if (b.grounded) Drums(k);
            Progress(k, track.Ahead(from, b.s));
            k.stuck = input.gas && k.spin <= 0f && MathF.Abs(k.speed) < 1.5f ? k.stuck + Dt : 0f;
            if (b.Lost(track) || k.stuck > 2.5f)
            {
                // Fallen karts drop out of sight first, stuck ones are lifted at once.
                k.respawn = k.stuck > 2.5f ? Lift + Dt * 0.5f : 1.5f; k.stuck = 0f;
                Cancel(k); k.boost = 0f; k.spin = 0f; LoseCoins(k, 2); Tell(KartEvent.Fall, k);
            }
        }

        float Top(Kart k, bool slow)
        {
            float top = Kart.TopSpeed * (1f + 0.006f * k.coins) * Rubber(k);
            if (k.shrink > 0f) top *= 0.72f;
            if (k.squash > 0f) top *= 0.45f;
            if (k.armor > 0f) return Math.Max(top, 31f);
            if (k.boost > 0f) return Math.Max(top, k.boostSpeed);
            return slow ? Kart.SlowSpeed : top;
        }

        /// <summary>Quick off the mark, then ever less: the last third up to the top speed has to be earned (or taken with a turbo).</summary>
        static float Pull(float share) => share < 0.54f ? Kart.Pull * (1.05f - share) : share < 0.7f ? 7.65f - 28f * (share - 0.54f) : 3.17f - 9.4f * (share - 0.7f);

        void Roll(Kart k, RaceInput input, float top, bool slow)
        {
            var n = k.body.spot.up;
            k.fwd = RaceBody.Flatten(k.fwd, n, k.body.spot.fwd);
            var way = k.body.vel - n * Vector3.Dot(k.body.vel, n);
            var right = Vector3.Cross(n, k.fwd);
            float side = Vector3.Dot(way, right);
            k.speed = Vector3.Dot(way, k.fwd);

            if (k.boost > 0f) { k.boost -= Dt; if (k.boost <= 0f) k.boostSpeed = 0f; }
            if (k.spin > 0f) k.speed = Damp(k.speed, 0f, 24f * Dt);
            else if (input.brake && !k.Drifting) k.speed = Damp(k.speed, k.speed > 0.2f ? 0f : -7f, (k.speed > 0f ? Kart.Brakes : 12f) * Dt);
            else if (input.gas || k.boost > 0f)
            {
                if (k.speed > top) k.speed = Damp(k.speed, top, (slow ? 30f : 11f) * Dt);
                else k.speed = Math.Min(top, k.speed + (k.boost > 0f || k.armor > 0f ? Kart.BoostPull : Pull(k.speed / top)) * Dt);
            }
            else k.speed = Damp(k.speed, 0f, 7f * Dt);

            // Hop: pressing the drift button; landing with the wheel turned starts the drift.
            if (input.drift && k.hop <= 0f && k.hopSpeed <= 0f && !k.Drifting && !k.hopHeld && k.spin <= 0f && k.squash <= 0f)
            {
                k.hopSpeed = 3f; Tell(KartEvent.Hop, k);
            }
            if (k.Drifting && (!input.drift || k.speed < 11f || k.spin > 0f)) EndDrift(k, k.speed >= 11f && k.spin <= 0f);
            else if (!k.Drifting && input.drift && k.hop <= 0f && k.hopHeld) Landed(k, input);
            k.hopHeld = input.drift;

            float v = MathF.Abs(k.speed), curve = k.steer / (6.5f + 0.034f * v * v) * Math.Clamp(v / 2.5f, 0f, 1f);
            if (k.Drifting) k.swing = k.drift;
            k.sway = Damp(k.sway, k.Drifting ? 1f : 0f, Dt / (k.Drifting ? 0.32f : 0.24f));
            float swung = k.sway * k.sway * (3f - 2f * k.sway);
            curve += (k.swing * DriftCurve(k.steer * k.swing) - curve) * swung;
            if (k.Drifting)
            {
                float into = k.steer * k.drift; // −1 pushes out, +1 tightens
                k.charge += Dt * (into > 0.35f ? 1.15f : into < -0.35f ? 0.8f : 1f);
                int level = 0;
                while (level < 3 && k.charge >= Kart.DriftLevels[level]) level++;
                if (level > k.level) { k.level = level; Tell(KartEvent.DriftLevel, k, level); }
            }
            float grip = k.steer * 0.1f * Math.Clamp(v / 15f, 0f, 1f), flank = k.swing * (0.2f + 0.08f * k.steer * k.swing);
            k.lean += (grip + (flank - grip) * swung - k.lean) * (1f - MathF.Exp(-9f * Dt));
            if (k.spin <= 0f) k.fwd = RaceBody.Rotate(k.fwd, n, curve * k.speed * Dt);
            right = Vector3.Cross(n, k.fwd);
            k.slide = side;
            side = Damp(side, 0f, (60f - 26f * swung) * Dt);
            k.body.vel = k.fwd * k.speed + right * side + n * Vector3.Dot(k.body.vel, n);
        }

        /// <summary>Curvature of the drift: held straight a 45 m bend, steering against it opens to 125 m, into it closes to 23.5 m.</summary>
        static float DriftCurve(float into) => 0.0222f + (into >= 0f ? 0.0205f : 0.0142f) * into;

        void Fly(Kart k, RaceInput input)
        {
            k.trick += Dt;
            if (k.boost > 0f) k.boost -= Dt;
            // One tap in the air right after take-off: a trick that boosts the landing.
            if (input.drift && !k.hopHeld && !k.tricked && k.trick < 0.6f && k.spin <= 0f) { k.tricked = true; Tell(KartEvent.Trick, k); }
            k.hopHeld = input.drift;
            float turn = k.steer * 1.1f * Dt;
            k.fwd = RaceBody.Rotate(k.fwd, Vector3.UnitY, turn);
            float fall = k.body.vel.Y;
            var flat = RaceBody.Rotate(new Vector3(k.body.vel.X, 0f, k.body.vel.Z), Vector3.UnitY, turn);
            k.body.vel = new Vector3(flat.X, fall, flat.Z);
        }

        /// <summary>
        /// Under the parasol: everyone reaches the other side. The height follows a long arc above the track, the
        /// player only steers from side to side and picks coins out of the air.
        /// </summary>
        void Glide(Kart k, RaceInput input, Stretch sail)
        {
            var b = k.body;
            if (!k.gliding) { k.gliding = true; Cancel(k); k.slide = Vector3.Dot(b.vel, b.spot.right); Tell(KartEvent.Glide, k); }
            k.trick = 9f; k.hopHeld = input.drift;
            if (k.boost > 0f) k.boost -= Dt;
            float along = Math.Max(0f, Vector3.Dot(b.vel, b.spot.fwd)), rest = Math.Max(0f, track.Ahead(b.s, sail.s + sail.length));
            along = Damp(along, GlideSpeed * (k.boost > 0f ? 1.2f : 1f), 22f * Dt);
            float room = b.spot.half - 1.2f;
            k.slide = Damp(k.slide, k.steer * 10f, 26f * Dt);
            if ((b.lat > room && k.slide > 0f) || (b.lat < -room && k.slide < 0f)) k.slide = -Math.Sign(b.lat) * 2f;
            // Height above the line of the track: up on the wind first, then down onto the road.
            float t = 1f - rest / Math.Max(1f, sail.length), above = 5.5f * MathF.Sin(MathF.PI * MathF.Pow(Math.Clamp(t, 0f, 1f), 0.75f)) - 0.6f * t;
            float climb = Math.Clamp((above - b.height) * 3f, -10f, 9f) + along * b.spot.fwd.Y;
            var ahead = Vector3.Normalize(new Vector3(b.spot.fwd.X, 0f, b.spot.fwd.Z)); var right = Vector3.Cross(Vector3.UnitY, ahead);
            float up = Damp(b.vel.Y, climb, 40f * Dt);
            b.vel = ahead * along + right * k.slide; b.vel.Y = up + b.gravity * Dt;
            b.airTime = 0f; k.speed = along;
            k.fwd = Vector3.Normalize(Vector3.Lerp(k.fwd, Vector3.Normalize(ahead + right * (k.slide / 40f)), 1f - MathF.Exp(-6f * Dt)));
            k.lean = Damp(k.lean, k.steer * 0.12f, 1.5f * Dt);
        }

        public const float GlideSpeed = 28f, CannonSpeed = 52f, CannonWait = 0.55f;

        void Load(Kart k, Stretch barrel)
        {
            Cancel(k); k.spin = 0f; k.boost = 0f;
            k.cannon = Dt; k.shot = barrel; k.flown = Math.Max(0f, track.Ahead(barrel.s, k.body.s));
            Tell(KartEvent.CannonIn, k);
        }

        /// <summary>The barrel cannon: a short wait in the barrel, then a flight on a fixed arc to the far end.</summary>
        void Shoot(Kart k, RaceInput input)
        {
            var b = k.body; k.held = input.item; k.hopHeld = input.drift;
            float before = k.cannon, from = b.s; k.cannon += Dt; k.speed = 0f;
            float length = Math.Max(4f, k.shot.length), mouth = track.Wrap(k.shot.s + 2f);
            if (k.cannon < CannonWait) k.flown = Math.Min(2f, k.flown + 9f * Dt);
            else
            {
                if (before < CannonWait) { Tell(KartEvent.CannonOut, k); k.safe = Math.Max(k.safe, 1.5f); }
                k.flown = Math.Max(k.flown, 2f) + CannonSpeed * Dt;
                k.speed = CannonSpeed;
            }
            float t = Math.Clamp((k.flown - 2f) / (length - 2f), 0f, 1f), lat = b.lat * (k.cannon < CannonWait ? 1f - 8f * Dt : 1f);
            var last = b.pos;
            float s = track.Wrap(k.shot.s + k.flown);
            var spot = track.At(s);
            // Along the line of the track, not by looking for the nearest point: high above a climb that one lies behind.
            float above = MathF.Sin(MathF.PI * t) * length * 0.16f + 0.9f * (1f - t);
            b.pos = spot.pos + spot.right * lat + Vector3.UnitY * above;
            b.vel = k.cannon < CannonWait ? Vector3.Zero : (b.pos - last) / Dt;
            spot.lat = lat; spot.height = above;
            b.s = s; b.spot = spot; b.lat = lat; b.height = above; b.grounded = false; b.airTime = 0f; b.landed = b.bumped = b.touch = 0f;
            var nose = k.cannon < CannonWait ? track.Point(mouth, 0f, 4f) - spot.pos : b.vel;
            if (nose.LengthSquared() > 0.1f) k.fwd = Vector3.Normalize(Vector3.Lerp(k.fwd, Vector3.Normalize(nose), 1f - MathF.Exp(-14f * Dt)));
            k.up = Vector3.Normalize(Vector3.Lerp(k.up, Vector3.UnitY, 1f - MathF.Exp(-8f * Dt)));
            Progress(k, track.Ahead(from, b.s));
            if (t < 1f) return;
            k.cannon = 0f;
            b.Place(track, k.shot.End + 1.5f, Math.Clamp(b.lat, -b.spot.half + 1f, b.spot.half - 1f), Kart.BoostSpeed);
            k.fwd = b.spot.fwd; k.speed = Kart.BoostSpeed;
            Boost(k, 0.9f, Kart.BoostSpeed); Tell(KartEvent.Land, k, 9);
        }

        /// <summary>End of a hop: with the wheel turned and enough speed the drift begins.</summary>
        void Landed(Kart k, RaceInput input)
        {
            if (!input.drift || k.Drifting || k.speed < 13f || MathF.Abs(k.steer) < 0.22f || k.spin > 0f) return;
            k.drift = MathF.Sign(k.steer); k.charge = 0f; k.level = 0;
            Tell(KartEvent.DriftStart, k, k.drift);
        }

        void EndDrift(Kart k, bool reward)
        {
            if (reward && k.level > 0)
            {
                Boost(k, Kart.DriftBoosts[k.level - 1], Kart.BoostSpeed - (3 - k.level));
                Tell(KartEvent.DriftBoost, k, k.level);
            }
            k.drift = k.level = 0; k.charge = 0f;
        }

        void Cancel(Kart k) { k.drift = k.level = 0; k.charge = 0f; k.hop = k.hopSpeed = 0f; }

        const float Lift = 0.75f;

        /// <summary>A balloon lifts the kart back onto the road.</summary>
        void Rescue(Kart k)
        {
            k.respawn -= Dt;
            if (k.respawn > Lift) { k.body.vel.Y -= 20f * Dt; k.body.pos += k.body.vel * Dt; return; }
            if (k.respawn + Dt > Lift)
            {
                // Back onto solid road, before the gap or bend that was missed.
                float s = Solid(k.body.s, out float moved);
                k.Place(track, s, 0f);
                Progress(k, moved);
            }
            if (k.respawn > 0f) return;
            // Set down rolling; the speed has to be built up again.
            k.respawn = 0f; k.safe = 2f; k.speed = 13f; k.body.vel = k.fwd * k.speed;
            Tell(KartEvent.Respawn, k);
        }

        /// <summary>The next place with road under the wheels and in front of them.</summary>
        float Solid(float from, out float moved)
        {
            float s = from;
            for (int i = 0; i < 60; i++)
            {
                ref readonly var o = ref track.samples[track.Index(s)];
                ref readonly var a = ref track.samples[track.Index(s + 9f)];
                if (o.ground != Ground.None && (a.ground != Ground.None || i > 0)) break;
                s = track.Wrap(s + 2f);
            }
            moved = track.Ahead(from, s);
            return s;
        }

        void Progress(Kart k, float moved)
        {
            k.way += moved;
            // Checkpoints only count in order, so no shortcut skips a part of the lap.
            float inLap = k.way - k.lap * track.Length;
            if (k.next < track.checkpoints.Count)
            {
                float gate = track.checkpoints[k.next] - track.start;
                if (gate < 0f) gate += track.Length;
                if (inLap >= gate) k.next++;
            }
            else if (inLap >= track.Length)
            {
                k.lap++; k.next = 0;
                if (k.finished) return;
                if (k.lap >= laps)
                {
                    k.finished = true; k.time = Clock; k.place = ++finishers;
                    Tell(KartEvent.Finish, k, k.place);
                }
                else Tell(KartEvent.Lap, k, k.lap + 1);
            }
        }

        void Pickups(Kart k, float from)
        {
            var b = k.body;
            foreach (var pad in track.pads)
            {
                float d = track.Ahead(pad.s, b.s);
                if (d < 0f || d > pad.length || MathF.Abs(b.lat - pad.lat) > pad.half + 0.5f) continue;
                if (k.boost < 0.5f) Tell(KartEvent.Pad, k);
                Boost(k, 0.85f, Kart.BoostSpeed);
            }
            foreach (var f in track.lucks)
            {
                float d = track.Ahead(f.s, b.s);
                if (d < 0f || d > f.length || MathF.Abs(b.lat - f.lat) > f.half + 0.4f || k.luckWait > 0f || k.gliding) continue;
                k.luckWait = 1.5f;
                Field(k, f.At(Clock));
            }
            for (int r = 0; r < boxes.Length; r++)
            {
                if (MathF.Abs(track.Ahead(b.s, track.items[r].s)) > 1.5f) continue;
                for (int i = 0; i < boxes[r].Length; i++)
                {
                    if (boxes[r][i] > 0f || MathF.Abs(b.lat - track.items[r].lats[i]) > 1.45f) continue;
                    boxes[r][i] = 4f;
                    Tell(KartEvent.Box, k, r * 16 + i);
                    Draw(k);
                }
            }
            for (int i = 0; i < coins.Length; i++)
            {
                if (coins[i] > 0f || MathF.Abs(track.Ahead(b.s, track.coins[i].s)) > 1.3f || MathF.Abs(b.lat - track.coins[i].lat) > 1.4f) continue;
                coins[i] = 12f;
                Coin(k, i);
            }
            foreach (var r in track.barrels)
                if (!k.gliding && MathF.Abs(track.Ahead(b.s, r.s)) < r.radius + 0.7f && MathF.Abs(b.lat - r.At(Clock)) < r.radius + 0.6f && !Shielded(k)) { Tell(KartEvent.BarrelHit, k); Spin(k, 0.9f, -1); }
            foreach (var h in track.hammers)
            {
                if (MathF.Abs(track.Ahead(b.s, h.s)) > 2.2f || MathF.Abs(b.lat - h.lat) > h.half) continue;
                float at = HammerAt(h, Clock);
                if (at > 0f && at < 0.1f) Flatten(k);
            }
        }

        /// <summary>A luck field gives what it shows in this moment.</summary>
        void Field(Kart k, LuckFace face)
        {
            Tell(KartEvent.LuckField, k, (int)face);
            switch (face)
            {
                case LuckFace.Turbo: Boost(k, 1.5f, Kart.BoostSpeed + 1.5f); break;
                case LuckFace.Coins: int before = k.coins; k.coins = Math.Min(MaxCoins, k.coins + 3); if (k.coins > before) Tell(KartEvent.Coin, k, -1); break;
                case LuckFace.Item: if (k.item == KartItem.None && k.roulette <= 0f) Draw(k); else Boost(k, 0.6f, Kart.BoostSpeed - 3f); break;
                default: Spin(k, 0.65f, -1); break;
            }
        }

        /// <summary>Drums throw the kart up; the drift button in the air makes it a trick.</summary>
        void Drums(Kart k)
        {
            var b = k.body;
            foreach (var d in track.trampolines)
            {
                if (MathF.Abs(track.Ahead(b.s, d.s)) > 1.5f || MathF.Abs(b.lat - d.lat) > d.half + 0.3f) continue;
                float along = Math.Max(Vector3.Dot(b.vel, b.spot.fwd), DrumSpeed);
                b.vel = b.spot.fwd * along + b.spot.right * Vector3.Dot(b.vel, b.spot.right); b.vel.Y = Math.Max(b.vel.Y, 0f) + d.power;
                b.grounded = false; k.trick = 0f; Cancel(k); k.hopHeld = true;
                Tell(KartEvent.Bounce, k);
                return;
            }
        }

        /// <summary>Drums also give a push forwards, so a slow kart clears the gap behind them as well.</summary>
        public const float DrumSpeed = 23f;

        /// <summary>Beat of a hammer: 0 … 1 through its period, the blow falls at 0.</summary>
        public float HammerAt(Hammer h, float clock)
        {
            float t = clock / h.period + h.phase;
            return t - MathF.Floor(t);
        }

        void Coin(Kart k, int which)
        {
            if (k.coins < MaxCoins) k.coins++;
            Boost(k, 0.12f, Kart.TopSpeed * 1.12f);
            Tell(KartEvent.Coin, k, which);
        }

        void LoseCoins(Kart k, int n)
        {
            n = Math.Min(n, k.coins);
            if (n <= 0) return;
            k.coins -= n;
            Tell(KartEvent.CoinsLost, k, n);
        }

        /// <summary>Karts push each other; the heavier (faster) one keeps its line better.</summary>
        void Contacts()
        {
            for (int i = 0; i < karts.Length; i++)
                for (int j = i + 1; j < karts.Length; j++)
                {
                    Kart a = karts[i], b = karts[j]; bool here = Mine(a), there = Mine(b);
                    if (!here && !there || Vanished(a) || Vanished(b)) continue;
                    if (a.respawn > 0f || b.respawn > 0f || a.cannon > 0f || b.cannon > 0f || (a.finished && b.finished)) continue;
                    var d = b.body.pos - a.body.pos;
                    float reach = 0.95f * (a.Size + b.Size), len = d.Length();
                    if (len >= reach || len < 1e-3f) continue;
                    d /= len;
                    if (a.armor > 0f && b.armor <= 0f) { if (there) Spin(b, 1.0f, a.index); continue; }
                    if (b.armor > 0f && a.armor <= 0f) { if (here) Spin(a, 1.0f, b.index); continue; }
                    if (a.Size > b.Size && a.speed > 8f) { if (there) Flatten(b); continue; }
                    if (b.Size > a.Size && b.speed > 8f) { if (here) Flatten(a); continue; }
                    float closing = Vector3.Dot(a.body.vel - b.body.vel, d);
                    float open = reach - len;
                    if (here) a.body.pos -= d * open * 0.5f; if (there) b.body.pos += d * open * 0.5f;
                    if (closing <= 0f) continue;
                    float hit = closing * 0.75f + 1.2f;
                    if (here) a.push -= d * hit; if (there) b.push += d * hit;
                    // On a magnetic road contact charges both karts instead of costing speed.
                    if (Magnetic(a) && Magnetic(b) && a.luckWait <= 0f && b.luckWait <= 0f)
                    {
                        a.luckWait = b.luckWait = 1f;
                        Boost(a, 0.6f, Kart.BoostSpeed); Boost(b, 0.6f, Kart.BoostSpeed); Tell(KartEvent.MagnetHit, a, 0, b.index);
                    }
                    else if (closing > 1.5f) Tell(KartEvent.Bump, a, (int)closing, b.index);
                }
            // Slipstream: close behind another kart for a while.
            foreach (var k in karts)
            {
                if (!Mine(k)) continue;
                bool behind = false;
                if (k.boost <= 0f && k.body.grounded && k.speed > 19f)
                    foreach (var o in karts)
                    {
                        if (o == k || o.respawn > 0f) continue;
                        float d = track.Ahead(k.body.s, o.body.s);
                        if (d > 2f && d < 11f && MathF.Abs(o.body.lat - k.body.lat) < 1.5f) { behind = true; break; }
                    }
                k.stream = behind ? k.stream + Dt : Math.Max(0f, k.stream - 2f * Dt);
                if (k.stream < 1.3f) continue;
                k.stream = 0f; Boost(k, 0.8f, Kart.BoostSpeed - 3f); Tell(KartEvent.Slipstream, k);
            }
        }

        static bool Magnetic(Kart k) => k.body.grounded && (k.body.spot.effect & Effect.Magnet) != 0;

        void Places()
        {
            if (Online) { OnlinePlaces(); return; }
            foreach (var k in karts)
            {
                if (k.finished) continue;
                int place = finishers + 1;
                foreach (var o in karts) if (o != k && !o.finished && (o.way > k.way || (o.way == k.way && o.index < k.index))) place++;
                k.place = place;
            }
        }

        /// <summary>Everyone still on the road gets a time from the way that is missing, so the result is complete.</summary>
        public void Close()
        {
            var open = new List<Kart>();
            foreach (var k in karts) if (!k.finished) open.Add(k);
            open.Sort((a, b) => a.place - b.place);
            foreach (var k in open)
            {
                k.finished = true; k.place = ++finishers;
                k.time = Clock + Math.Max(0.5f, (laps * track.Length - k.way) / (Kart.TopSpeed * 0.93f));
            }
        }
    }
}
