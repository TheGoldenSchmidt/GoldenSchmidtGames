using System;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>The computer drivers. They only fill in a <see cref="RaceInput"/> and see what a player sees.</summary>
    public sealed partial class KartSim
    {
        sealed class Bot
        {
            /// <summary>0 … 1: drift use, reaction and line.</summary>
            public float skill;
            /// <summary>Own preferred line (−1 … 1) and a slowly wandering mood, so the field does not drive in one row.</summary>
            public float line, mood, itemWait = 1f, drift;
        }
        readonly Bot[] bots;

        /// <summary>
        /// Small help from behind, small brake in front: the field stays together, but good driving still wins.
        /// Players only get the help, never the brake.
        /// </summary>
        float Rubber(Kart k)
        {
            float best = 0f;
            if (Online) { foreach (var o in karts) if (seat[o.index] < people && !Vanished(o)) best = Math.Max(best, o.way); }
            else for (int i = 0; i < Math.Max(1, humans); i++) best = Math.Max(best, karts[i].way);
            float gap = Math.Clamp((best - k.way) / 90f, -1f, 1f);
            if (k.controller >= 0) return 1f + 0.03f * Math.Clamp((Leader().way - k.way) / 160f, 0f, 1f);
            return 0.93f + 0.045f * bots[k.index].skill + (gap > 0f ? 0.09f * gap : 0.075f * gap);
        }

        RaceInput Think(Kart k)
        {
            var bot = bots[k.index]; var b = k.body;
            bot.mood += Dt;
            var input = new RaceInput { gas = true };
            float v = Math.Max(k.speed, 6f), look = 5f + v * 0.42f;
            ref readonly var there = ref track.samples[track.Index(b.s + look)];
            float bend = track.CurveAhead(b.s, look * 0.5f, look * 1.7f);
            float room = there.half - 1.6f;
            float lat = Math.Clamp(bend * 55f, -0.75f, 0.75f) * room + (bot.line * 0.35f + 0.22f * MathF.Sin(bot.mood * 0.37f + k.index * 2f)) * room;
            lat = Wishes(k, bot, lat, room);
            lat = Avoid(k, lat, room);

            var n = b.spot.up;
            var to = RaceBody.Flatten(track.Point(b.s + look, Math.Clamp(lat, -room, room)) - b.pos, n, b.spot.fwd);
            var way = RaceBody.Flatten(k.fwd, n, b.spot.fwd);
            float off = MathF.Atan2(Vector3.Dot(to, Vector3.Cross(n, way)), Vector3.Dot(to, way));
            float need = 2f * MathF.Sin(off) / look;

            if (k.Drifting)
            {
                // Own the drift: choose the steering whose radius matches, hold for the charge, then let go for the turbo.
                float want = need * k.drift, more = want - DriftCurve(0f);
                input.steer = k.drift * Math.Clamp(more / (more > 0f ? DriftCurve(1f) - DriftCurve(0f) : DriftCurve(0f) - DriftCurve(-1f)), -1f, 1f);
                bot.drift += Dt;
                bool over = MathF.Abs(bend) < 0.012f || bend * k.drift < 0f || want < 0.008f;
                input.drift = !(over && (k.level >= 1 || bot.drift > 0.5f)) && !(k.level == 3);
                return Decide(k, bot, input);
            }
            input.steer = Math.Clamp(need * (6.5f + 0.034f * v * v) * 1.1f, -1f, 1f);
            bot.drift = 0f;
            float turnTime = 0f;
            for (float d = 4f; d < 46f; d += 4f) if (track.samples[track.Index(b.s + d)].curve * MathF.Sign(bend) > 0.017f) turnTime += 4f / v;
            bool worth = turnTime > 1.05f - 0.35f * bot.skill && MathF.Abs(bend) > 0.018f && bot.skill > 0.42f;
            if (k.hop > 0f || k.hopSpeed > 0f) { input.drift = true; if (MathF.Abs(input.steer) < 0.3f) input.steer = 0.3f * MathF.Sign(bend); }
            else if (worth && b.grounded && b.spot.onRoad && k.speed > 16f && need * bend > 0f && !k.hopHeld) input.drift = true;
            if (!b.grounded && k.trick > 0.1f && k.trick < 0.3f && bot.skill > 0.5f) input.drift = true;
            return Decide(k, bot, input);
        }

        /// <summary>Steers towards item boxes, coins and boost pads that lie near the line.</summary>
        float Wishes(Kart k, Bot bot, float lat, float room)
        {
            float best = 3.2f, to = lat;
            void Offer(float s, float at, float reach)
            {
                float d = track.Ahead(k.body.s, s);
                if (d < 3f || d > reach || MathF.Abs(at) > room + 1f) return;
                float far = MathF.Abs(at - k.body.lat);
                if (far < best && far < d * 0.4f) { best = far; to = at; }
            }
            foreach (var pad in track.pads) Offer(pad.s + pad.length * 0.5f, pad.lat, 34f);
            foreach (var belt in track.belts) if (belt.push > 0f) Offer(belt.s + 4f, belt.lat, 34f);
            foreach (var f in track.lucks) Offer(f.s, f.lat, 26f);
            if (best < 3.2f && bot.skill > 0.4f) return to;
            if (k.item == KartItem.None && k.roulette <= 0f)
                for (int r = 0; r < boxes.Length; r++) for (int i = 0; i < boxes[r].Length; i++) if (boxes[r][i] <= 0f) Offer(track.items[r].s, track.items[r].lats[i], 40f);
            if (best < 3.2f) return to;
            if (k.coins < MaxCoins) for (int i = 0; i < coins.Length; i++) if (coins[i] <= 0f) Offer(track.coins[i].s, track.coins[i].lat, 26f);
            return to;
        }

        float Avoid(Kart k, float lat, float room)
        {
            float v = Math.Max(k.speed, 8f);
            foreach (var a in shots)
            {
                if (a.kind != KartItem.Oil) continue;
                float d = track.Ahead(k.body.s, a.s);
                if (d > 1f && d < 7f + v * 0.7f * bots[k.index].skill && MathF.Abs(a.lat - lat) < 2.2f) lat = a.lat + (a.lat > 0f ? -2.8f : 2.8f);
            }
            foreach (var r in track.barrels)
            {
                float d = track.Ahead(k.body.s, r.s);
                if (d < 1f || d > 26f || bots[k.index].skill < 0.42f) continue;
                float at = r.At(Clock + d / v), clear = r.radius + 1.7f;
                if (MathF.Abs(at - lat) < clear) lat = at + (at - lat > 0f && at - clear > -room || at + clear > room ? -clear : clear);
            }
            // A field that shows the blank when the kart arrives is left out.
            foreach (var f in track.lucks)
            {
                float d = track.Ahead(k.body.s, f.s);
                if (d < 1f || d > 24f || bots[k.index].skill < 0.5f || f.At(Clock + d / v) != LuckFace.Blank || MathF.Abs(lat - f.lat) > f.half + 0.8f) continue;
                lat = f.lat + (f.lat > 0.5f || (f.lat > -0.5f && lat < f.lat) ? -1f : 1f) * (f.half + 1.2f);
            }
            foreach (var h in track.hammers)
            {
                float d = track.Ahead(k.body.s, h.s);
                if (d < 1f || d > 30f) continue;
                float at = HammerAt(h, Clock + d / v);
                if ((at > 0.88f || at < 0.14f) && MathF.Abs(lat - h.lat) < h.half + 0.6f && bots[k.index].skill > 0.3f)
                    lat = Math.Clamp(h.lat + (h.lat >= 0f ? -1f : 1f) * (h.half + 1.4f), -room, room);
            }
            foreach (var o in karts)
            {
                if (o == k || o.respawn > 0f) continue;
                float d = track.Ahead(k.body.s, o.body.s);
                if (d > 0.5f && d < 7f && o.speed < k.speed - 1f && MathF.Abs(o.body.lat - lat) < 1.9f) lat = o.body.lat + (o.body.lat > lat ? -2.4f : 2.4f);
            }
            // The side of a fork is chosen early and then kept.
            foreach (var f in track.forks)
            {
                float d = track.Ahead(k.body.s, f.s);
                if (d > 24f || d < -f.length) continue;
                float side = d < 2f ? MathF.Sign(k.body.lat - f.lat + 0.001f) : MathF.Sign(bots[k.index].line + 0.001f), edge = f.half + 1.5f;
                if ((lat - f.lat) * side < edge) lat = f.lat + side * edge;
            }
            return lat;
        }

        /// <summary>Uses the item when it fits: shots with somebody ahead, traps with somebody behind, speed on open road.</summary>
        RaceInput Decide(Kart k, Bot bot, RaceInput input)
        {
            if (k.item == KartItem.None || k.finished) { bot.itemWait = 0.8f + (1f - bot.skill) * 2f + random.Range(0f, 2.4f); return input; }
            if ((bot.itemWait -= Dt) > 0f) return input;
            float ahead = 999f, behind = 999f;
            foreach (var o in karts)
            {
                if (o == k || o.respawn > 0f) continue;
                float d = track.Ahead(k.body.s, o.body.s);
                bool line = MathF.Abs(o.body.lat - k.body.lat) < 2.6f;
                if (d > 0f && line) ahead = Math.Min(ahead, d); else if (d < 0f && line) behind = Math.Min(behind, -d);
            }
            bool straight = MathF.Abs(track.CurveAhead(k.body.s, 0f, 26f)) < 0.012f && k.body.grounded && k.body.spot.ground != Ground.None;
            bool use = k.item switch
            {
                KartItem.Bellows or KartItem.TripleBellows => straight && k.boost <= 0f,
                KartItem.Nugget or KartItem.TripleNugget => (ahead < 26f && straight) || behind < 9f,
                KartItem.Tracker => k.place > 1,
                KartItem.Oil => behind < 16f || bot.itemWait < -5f,
                KartItem.Anvil => k.place > 1 || bot.itemWait < -6f,
                _ => true
            };
            if (!use && bot.itemWait > -12f) return input;
            input.item = true;
            input.back = k.item is KartItem.Nugget or KartItem.TripleNugget && ahead >= 26f && behind < 9f;
            bot.itemWait = 0.7f + random.Range(0f, 1.6f);
            return input;
        }
    }
}
