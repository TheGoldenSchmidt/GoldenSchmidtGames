using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    public enum TrickyEvent { Checkpoint, Finish, Boost, SuperBoost, Wall, Land, Takeoff, Drift, DriftEnd, Fall, Respawn, EngineOff, EngineOn, CockpitOn, CockpitOff, SlowOn, SlowOff }

    /// <summary>
    /// The car of GoldenSchmidts Tricky Tracks. Two states on the ground: <b>grip</b> (the car goes where the nose points, the
    /// possible radius grows with the square of the speed) and <b>drift</b> (a tap on the brake while steering).
    /// In the drift the steering sets the slip angle; the more angle, the tighter the turn and the more speed it
    /// costs. Straighten up and the car grips again in the direction it slides out. In the air only gravity counts.
    /// </summary>
    public sealed class TrickyCar
    {
        // Metres, seconds. Everything that makes the feel sits here.
        public const float TopSpeed = 62f, Launch = 17f, Reverse = 9f, Brakes = 38f;
        public const float Grip = 46f, GripHold = 85f, TightRadius = 8f;
        public const float DriftGrip = 92f, DriftAngle = 0.66f, DriftIdle = 0.17f, DriftCost = 9.5f, DriftFrom = 19f;
        public const float SteerSpeed = 9f, SteerBack = 14f;

        /// <summary>Share of the grip that is left on a surface.</summary>
        public static float GripOf(Ground ground, bool onRoad = true) => ground == Ground.Ice ? 0.4f : ground == Ground.Dirt || !onRoad ? 0.62f : 1f;

        public readonly RaceBody body = new() { gravity = 26f, stick = 14f, radius = 1f, bounce = 0.2f };
        public Vector3 fwd = Vector3.UnitZ, up = Vector3.UnitY;
        public float steer, slip, driftTime, turbo, turboPower;
        public bool drifting;
        public int driftDir;
        bool braked;

        public float Speed => body.vel.Length();
        public float ForwardSpeed => Vector3.Dot(body.vel, fwd);

        public void Place(RaceTrack track, float s, float lat, float speed)
        {
            body.Place(track, s, lat, speed);
            fwd = body.spot.fwd; up = body.spot.up;
            steer = slip = driftTime = turbo = 0f;
            drifting = braked = false;
        }

        static float Damp(float from, float to, float rate) => MathF.Abs(to - from) <= rate ? to : from + MathF.Sign(to - from) * rate;

        /// <summary>Pull of the engine at a speed: strong at the start, fading towards the top speed; above it the air slows the car gently.</summary>
        public static float Engine(float v) => v < TopSpeed ? Launch * (1f - MathF.Pow(Math.Max(v, 0f) / TopSpeed, 1.7f)) : -0.22f * (v - TopSpeed);

        public void Step(RaceTrack track, RaceInput input, float dt, List<TrickyEvent> events)
        {
            float want = Math.Clamp(input.steer, -1f, 1f);
            // Digital input ramps up, letting go and countersteering answer faster.
            bool back = MathF.Abs(want) < MathF.Abs(steer) || want * steer < 0f;
            steer = Damp(steer, want, (back ? SteerBack : SteerSpeed) * dt);
            bool wasDown = body.grounded;
            if (body.grounded) Drive(input, dt, events); else Fly(input, dt);
            braked = input.brake;

            body.Step(track, dt);
            if (body.landed > 0f) { events.Add(TrickyEvent.Land); body.vel *= 1f - Math.Min(0.12f, body.landed * 0.004f); }
            if (wasDown && !body.grounded) events.Add(TrickyEvent.Takeoff);
            if (MathF.Abs(body.bumped) > 2f)
            {
                events.Add(TrickyEvent.Wall);
                body.vel *= 1f - Math.Min(0.3f, MathF.Abs(body.bumped) * 0.012f);
                // The nose follows the barrier instead of digging into it.
                fwd = Vector3.Normalize(Vector3.Lerp(fwd, body.spot.fwd * MathF.Sign(Vector3.Dot(fwd, body.spot.fwd) + 0.01f), 0.45f));
                drifting = false;
            }
            fwd = body.Slide(fwd, 3.2f * dt);
            var target = body.grounded ? body.spot.up : Vector3.Normalize(Vector3.Lerp(Vector3.UnitY, body.spot.up, 0.5f));
            up = Vector3.Normalize(Vector3.Lerp(up, target, 1f - MathF.Exp(-(body.grounded ? 22f : 2.2f) * dt)));
            if (body.grounded) fwd = RaceBody.Flatten(fwd, body.spot.up, body.spot.fwd);

            if (body.grounded)
                foreach (var pad in track.pads)
                    if (body.s >= pad.s && body.s <= pad.s + pad.length && MathF.Abs(body.lat - pad.lat) < pad.half + 0.7f && turbo < (pad.super ? 0.85f : 0.55f))
                    {
                        if (turbo <= 0.05f || (pad.super && turboPower < 50f)) events.Add(pad.super ? TrickyEvent.SuperBoost : TrickyEvent.Boost);
                        turbo = pad.super ? 1.0f : 0.7f; turboPower = pad.super ? 58f : 34f;
                    }
        }

        void Drive(RaceInput input, float dt, List<TrickyEvent> events)
        {
            var n = body.spot.up;
            fwd = RaceBody.Flatten(fwd, n, body.spot.fwd);
            float vf = Vector3.Dot(body.vel, fwd), vr = Vector3.Dot(body.vel, Vector3.Cross(n, fwd)), v = MathF.Sqrt(vf * vf + vr * vr);
            float gripShare = GripOf(body.spot.ground, body.spot.onRoad);
            bool loose = gripShare < 1f, off = (body.spot.effect & Effect.EngineOff) != 0;
            // Extra pressure on banked and vertical bends: the surface pushes back, so steep walls hold.
            float press = Math.Clamp(1f + body.spot.curve * body.spot.right.Y * -1f * v * v / 60f, 1f, 2.2f);

            float pull = input.gas && !input.brake && !off ? Engine(vf) : vf > TopSpeed ? Engine(vf) : -1.6f - vf * 0.02f;
            // Without the engine the car rolls freely: only the slope and a clean line carry it on.
            if (off && !input.brake) pull = vf > TopSpeed ? Engine(vf) : -0.3f - vf * 0.012f;
            if (turbo > 0f) { turbo -= dt; pull = Math.Max(pull, 0f) + turboPower * Math.Clamp((92f - vf) / 34f, 0f, 1f); }
            if (!body.spot.onRoad) pull -= vf * 0.35f;

            if (!drifting)
            {
                float radius = Math.Max(TightRadius, v * v / (Grip * gripShare * press));
                float turn = steer * vf / radius;
                bool tap = input.brake && MathF.Abs(steer) > 0.2f, slides = loose && MathF.Abs(steer) > 0.75f && v > 34f;
                if ((tap || slides) && vf > DriftFrom)
                {
                    drifting = true; driftDir = MathF.Sign(steer); driftTime = 0f;
                    events.Add(TrickyEvent.Drift);
                }
                fwd = RaceBody.Rotate(fwd, n, turn * dt);
                var r = Vector3.Cross(n, fwd);
                vf = Vector3.Dot(body.vel, fwd); vr = Vector3.Dot(body.vel, r);
                vr = Damp(vr, 0f, GripHold * gripShare * press * dt);
                if (!drifting)
                {
                    if (input.brake) vf = vf > 0.5f ? Math.Max(0f, vf - Brakes * gripShare * dt) : Math.Max(-Reverse, vf - 10f * dt);
                    else vf += (pull - 2.2f * MathF.Abs(steer) * Math.Clamp(v / 60f, 0f, 1.3f)) * dt;
                    if (!input.gas && !input.brake && MathF.Abs(vf) < 0.4f) vf = 0f;
                }
                body.vel = fwd * vf + r * vr;
                slip = Damp(slip, 0f, 3f * dt);
                return;
            }

            driftTime += dt;
            // Slip: how far the nose points into the turn compared with the way the car really goes.
            slip = -driftDir * MathF.Atan2(vr, Math.Max(vf, 0.1f));
            float toward = steer * driftDir;
            float target = toward >= 0f ? DriftIdle + (DriftAngle - DriftIdle) * toward : DriftIdle + (DriftIdle + 0.12f) * toward;
            if (input.brake) target += 0.16f * Math.Max(0f, toward);
            float bite = Math.Clamp(MathF.Sin(Math.Max(slip, 0f)) / MathF.Sin(DriftAngle), 0f, 1.2f);
            float swing = DriftGrip * gripShare * press * bite / Math.Max(v, 12f);
            float open = Math.Clamp((target - slip) * 7f, -4.2f, 3.4f);
            float cost = DriftCost * bite * Math.Clamp(v / 55f, 0.35f, 1.4f) + (input.brake ? 13f : 0f);
            var way = RaceBody.Rotate(body.vel, n, driftDir * swing * dt);
            v = Math.Max(0f, v + ((input.brake ? 0f : pull * 0.75f) - cost) * dt);
            body.vel = Vector3.Normalize(way) * v;
            fwd = RaceBody.Rotate(fwd, n, driftDir * (swing + open) * dt);
            if ((slip < 0.13f && toward < 0.2f && driftTime > 0.12f) || v < 13f)
            {
                drifting = false;
                events.Add(TrickyEvent.DriftEnd);
            }
        }

        void Fly(RaceInput input, float dt)
        {
            float v = body.vel.Length();
            if (turbo > 0f) turbo -= dt;
            if (v < 1f) return;
            // The nose follows the flight; steering turns it a little, the brake holds it still.
            var way = body.vel / v;
            if (!input.brake)
            {
                fwd = Vector3.Normalize(Vector3.Lerp(fwd, way, 1f - MathF.Exp(-1.6f * dt)));
                fwd = RaceBody.Rotate(fwd, up, steer * 0.7f * dt);
            }
            slip = Damp(slip, 0f, 2f * dt);
        }
    }

    /// <summary>One attempt on a track: clock, checkpoints, falls and the recording for a ghost.</summary>
    public sealed class TrickyRun
    {
        public const float Dt = 0.01f;
        public const int GhostEvery = 5;
        public readonly RaceTrack track;
        public readonly TrickyCar car = new();
        public readonly List<TrickyEvent> events = new();
        public readonly List<float> splits = new();
        public readonly List<GhostFrame> ghost = new();
        public int steps, next, falls;
        public bool finished;
        /// <summary>Finish time in seconds, interpolated within the last step.</summary>
        public float result;
        public float topSpeed;
        float restore, still;
        Effect felt;

        /// <summary>Speed of the clock the player sees: the game draws slow motion, the run itself does not change.</summary>
        public const float SlowPace = 0.45f;
        public float Pace => !finished && (felt & Effect.SlowMotion) != 0 ? SlowPace : 1f;
        public bool EngineOff => !finished && (felt & Effect.EngineOff) != 0;
        public bool Cockpit => !finished && restore <= 0f && (felt & Effect.Cockpit) != 0;

        public float Time => finished ? result : steps * Dt;
        /// <summary>Seconds until the car is back on the track after a fall (0 = driving).</summary>
        public float Restoring => restore;

        public TrickyRun(RaceTrack track) { this.track = track; Restart(); }

        public void Restart()
        {
            car.Place(track, track.start, 0f, 0f);
            steps = next = falls = 0; finished = false; result = topSpeed = restore = 0f; felt = Effect.None;
            events.Clear(); splits.Clear(); ghost.Clear();
        }

        /// <summary>Online after a reload: on from the last checkpoint before <paramref name="way"/>, with the time that has passed.</summary>
        public void Resume(float way, float passed)
        {
            steps = (int)(passed / Dt);
            while (next < track.checkpoints.Count && track.checkpoints[next] <= track.start + way) { next++; splits.Add(passed); }
            Respawn(); events.Clear();
        }

        /// <summary>Online: the phone hung for a moment, the clock did not.</summary>
        public void Skip(int missed) { if (!finished) steps += missed; }

        /// <summary>Versus: the lap is given up, the car rolls out.</summary>
        public void Retire() { if (finished) return; result = steps * Dt; finished = true; }

        /// <summary>Back to the last checkpoint with a rolling start.</summary>
        public void Respawn()
        {
            if (finished) return;
            float s = next > 0 ? track.checkpoints[next - 1] + 1f : track.start;
            car.Place(track, s, 0f, next > 0 ? 34f : 0f);
            restore = 0f;
            events.Add(TrickyEvent.Respawn);
        }

        public void Step(RaceInput input)
        {
            if (!finished && steps % GhostEvery == 0) ghost.Add(new GhostFrame { pos = car.body.pos, fwd = car.fwd, up = car.up, drift = car.drifting });
            if (restore > 0f)
            {
                steps++;
                restore -= Dt;
                if (restore <= 0f) Respawn();
                return;
            }
            float from = car.body.s;
            car.Step(track, finished ? new RaceInput { brake = car.ForwardSpeed > 4f } : input, Dt, events);
            if (finished) { car.body.vel *= 1f - 1.1f * Dt; return; }
            steps++;
            topSpeed = Math.Max(topSpeed, car.Speed);
            Feel(car.body.spot.effect);
            if (next < track.checkpoints.Count && car.body.s >= track.checkpoints[next] && Fair())
            {
                splits.Add(steps * Dt);
                next++;
                events.Add(TrickyEvent.Checkpoint);
            }
            else if (next == track.checkpoints.Count && car.body.s >= track.finish && Fair())
            {
                float way = car.body.s - from;
                float over = way > 1e-4f ? Math.Clamp((car.body.s - track.finish) / way, 0f, 1f) : 0f;
                result = (steps - over) * Dt;
                finished = true;
                splits.Add(result);
                events.Add(TrickyEvent.Finish);
            }
            else if (car.body.Lost(track)) { falls++; restore = 0.55f; events.Add(TrickyEvent.Fall); }
            // Without the engine nobody has to sit on the road: who stands still starts again from the gate.
            still = EngineOff && car.Speed < 3f ? still + Dt : 0f;
            if (still > 1.2f) { still = 0f; Respawn(); }
        }

        void Feel(Effect now)
        {
            if (now == felt) return;
            var other = now ^ felt; felt = now;
            if ((other & Effect.EngineOff) != 0) events.Add((now & Effect.EngineOff) != 0 ? TrickyEvent.EngineOff : TrickyEvent.EngineOn);
            if ((other & Effect.Cockpit) != 0) events.Add((now & Effect.Cockpit) != 0 ? TrickyEvent.CockpitOn : TrickyEvent.CockpitOff);
            if ((other & Effect.SlowMotion) != 0) events.Add((now & Effect.SlowMotion) != 0 ? TrickyEvent.SlowOn : TrickyEvent.SlowOff);
        }

        /// <summary>Gates only count when the car passes near the road, not while it falls past.</summary>
        bool Fair() => car.body.height > -2.5f && car.body.height < 14f && MathF.Abs(car.body.lat) < car.body.spot.half + car.body.spot.shoulderL + car.body.spot.shoulderR + 2f;
    }

    public struct GhostFrame { public Vector3 pos, fwd, up; public bool drift; }

    /// <summary>
    /// The test driver: follows the middle of the road, brakes for what is too tight and drifts where grip is not
    /// enough. It sets the medal times, drives the golden ghost and judges generated tracks.
    /// </summary>
    public sealed class TrickyDriver
    {
        /// <summary>1 = as fast as the driver dares; lower values leave more reserve.</summary>
        public float nerve = 1f;
        bool tapped;

        public RaceInput Drive(TrickyRun run)
        {
            var car = run.car; var track = run.track; var body = car.body;
            float v = Math.Max(car.Speed, 8f);
            var input = new RaceInput { gas = true };
            float look = 7f + v * 0.36f;
            // Inside line where the road bends ahead.
            float bend = track.CurveAhead(body.s, look * 0.6f, look * 1.6f);
            float line = Math.Clamp(bend * 160f, -0.5f, 0.5f) * Math.Max(0f, body.spot.half - 2.2f);
            var to = track.Point(body.s + look, line) - body.pos;
            var n = body.spot.up;
            to = RaceBody.Flatten(to, n, body.spot.fwd);
            var way = RaceBody.Flatten(body.vel.LengthSquared() > 4f ? body.vel : car.fwd, n, car.fwd);
            float off = MathF.Atan2(Vector3.Dot(to, Vector3.Cross(n, way)), Vector3.Dot(to, way));
            float need = 2f * MathF.Sin(off) / look;
            float share = TrickyCar.GripOf(body.spot.ground), press = Math.Clamp(1f - body.spot.curve * body.spot.right.Y * v * v / 60f, 1f, 2.2f);
            float grip = TrickyCar.Grip * share * press / (v * v), drift = TrickyCar.DriftGrip * share * press / (v * v);

            if (car.drifting)
            {
                float toward = need * car.driftDir / drift;
                input.steer = car.driftDir * Math.Clamp(toward * 1.25f - 0.12f, -1f, 1f);
            }
            else
            {
                input.steer = Math.Clamp(need / Math.Min(grip, 1f / TrickyCar.TightRadius) * 1.15f, -1f, 1f);
                float coming = track.CurveAhead(body.s, 4f, look * 1.15f);
                if (body.grounded && v > 26f && MathF.Abs(need) > grip * 0.92f && MathF.Abs(coming) > grip * 0.95f && MathF.Sign(need) == MathF.Sign(coming))
                {
                    input.brake = !tapped && MathF.Abs(car.steer) > 0.25f;
                    tapped = input.brake;
                }
                else tapped = false;
            }
            // Brake early enough for the tightest bend ahead.
            for (float d = 6f; d < v * 1.7f; d += 6f)
            {
                ref readonly var o = ref track.samples[track.Index(body.s + d)];
                float k = MathF.Abs(o.curve);
                if (k < 0.008f || o.up.Y < 0.8f) continue;
                float limit = TrickyCar.DriftGrip * TrickyCar.GripOf(o.ground) * 0.92f * nerve / k;
                if (v * v > limit + 2f * TrickyCar.Brakes * 0.7f * share * d) { input.brake = true; if (!car.drifting) input.steer *= 0.15f; break; }
            }
            return input;
        }

        public static TrickyRun Lap(RaceTrack track, float nerve = 1f, float limit = 240f)
        {
            var run = new TrickyRun(track);
            var driver = new TrickyDriver { nerve = nerve };
            while (!run.finished && run.Time < limit) run.Step(driver.Drive(run));
            return run;
        }
    }

    /// <summary>Medals of a track, from the time of the test driver.</summary>
    public readonly struct Medals
    {
        public readonly float schmidt, gold, silver, bronze;
        public static readonly string[] Names = { "Keine Medaille", "Bronze", "Silber", "Gold", "Schmidt-Medaille" };
        public Medals(float driver)
        {
            static float Round(float t) => MathF.Ceiling(t * 10f) / 10f;
            schmidt = Round(driver * 0.985f); gold = Round(driver * 1.05f); silver = Round(driver * 1.15f); bronze = Round(driver * 1.38f);
        }
        public float Time(int medal) => medal switch { 4 => schmidt, 3 => gold, 2 => silver, 1 => bronze, _ => 0f };
        /// <summary>0 none, 1 bronze, 2 silver, 3 gold, 4 Schmidt.</summary>
        public int Of(float time) => time <= 0f ? 0 : time <= schmidt ? 4 : time <= gold ? 3 : time <= silver ? 2 : time <= bronze ? 1 : 0;
    }
}
