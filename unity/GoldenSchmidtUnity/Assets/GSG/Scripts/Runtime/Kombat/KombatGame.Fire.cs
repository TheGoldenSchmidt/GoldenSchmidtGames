using System.Collections.Generic;
using UnityEngine;

namespace GSG.Kombat
{
    /// <summary>
    /// The fire of the Flammenteufel (the web view's miliEffects.ts and miliFight.ts): flames shed by the striking limb of
    /// every blow, the fireball and the gas cloud, the leap through the flames, pulse, wheel, dive and the Meteorschlag; the
    /// fog around a poisoned head. Everything is a function of the time of the rules, like the other specials.
    /// </summary>
    public partial class KombatGame
    {
        static readonly Color FireInk = Palette.Hex("#ff7a1e").linear * new Color(1.6f, 1.05f, .7f), FireLight = Palette.Hex("#ffb45a").linear * new Color(1.7f, 1.2f, .9f), GasInk = Palette.Hex("#9ad42e").linear * 1.2f;
        /// <summary>Colours of the light a faction brings: around, and in the middle.</summary>
        static (Color outer, Color inner) LightOf(string faction) => faction == "garde" ? (GoldInk, GoldLight) : faction == "flammen" ? (FireInk, FireLight) : (Violet, VioletLight);

        List<Puff> ballFire, cloudGas, fogGas, sprayFire;
        /// <summary>Loops for what flies, in the direction of flight along +x.</summary>
        void BuildFire()
        {
            var dice = Plates.Dice(301); float Wob(float k) => (dice() - .5f) * 2f * k;
            ballFire = new(); cloudGas = new(); fogGas = new(); sprayFire = new();
            for (int i = 0; i < 52; i++) { float a = dice() * 6.283f, r = .12f * Mathf.Sqrt(dice()); bool core = i % 4 == 0; ballFire.Add(Puffs.Of(.5f * i / 52f, core ? .16f : .24f + .14f * dice(), new Vector3(.03f, Mathf.Cos(a) * r, Mathf.Sin(a) * r), new Vector3(core ? -.8f : -3.6f - 1.6f * dice(), Wob(.4f), Wob(.4f)), core ? .22f : .15f + .06f * dice(), .05f, core ? 1.1f : .95f, core ? 1.1f : 1.7f, core ? 1.1f : .8f, dice())); }
            for (int i = 0; i < 64; i++) { float a = dice() * 6.283f, h = Wob(1f), r = .34f * Mathf.Pow(dice(), .4f), s = Mathf.Sqrt(1f - h * h); cloudGas.Add(Puffs.Of(1.2f * i / 64f, .8f + .4f * dice(), new Vector3(Mathf.Cos(a) * s * r, h * r * .85f, Mathf.Sin(a) * s * r), new Vector3(-.45f - .4f * dice(), Wob(.25f), Wob(.2f)), .20f + .09f * dice(), .06f, .8f, 1f, 1.5f, dice())); }
            for (int i = 0; i < 22; i++) { float a = i * 2.4f; fogGas.Add(Puffs.Of(1.2f * i / 22f, 1f, new Vector3(Mathf.Cos(a) * .20f, Wob(.12f), Mathf.Sin(a) * .20f), new Vector3(-Mathf.Sin(a) * .35f, .10f, Mathf.Cos(a) * .35f), .10f + .05f * dice(), .10f, .8f, 1f, 1.7f, dice())); }
            for (int i = 0; i < 60; i++) sprayFire.Add(Puffs.Of(0f, .26f + .1f * dice(), new Vector3(Wob(.05f), Wob(.05f), Wob(.05f)), new Vector3(Wob(.35f), .25f + .3f * dice(), Wob(.35f)), .75f + .5f * dice(), .16f, .95f, 1.5f, 1f, dice()));
        }

        /// <summary>Flames left along the way of something between two moments (ms of the rules); `behind` (m) keeps them off the figure.</summary>
        void Shed(Trail way, double now, double from, double to, float size, float each = 9f, float life = 1f, float behind = 0f)
        {
            if (way.Empty) return;
            int n = 0; double step = Fx.Reduced ? each * 2 : each; var look = PuffLook.Flame.Pushed(-behind);
            // On fixed moments of the rules, so a flame stays the same one from frame to frame.
            for (double at = System.Math.Ceiling((now - 420 * life) / step) * step; at <= now && at <= to; at += step)
            {
                if (at < from) continue;
                var f = sprayFire[(int)(((long)(at / step) % sprayFire.Count + sprayFire.Count) % sprayFire.Count)]; float age = Sec(now - at) / (f.life * life); if (age >= 1f || n++ > 60) continue;
                var p = way.At(at) + f.at + f.v * (f.life * (age - age * age / 2f)) + Vector3.up * (f.rise * age * age); var along = way.At(at) - way.At(at - 12);
                flames.One(p, along * (30f * (1f - age)) + Vector3.up * .8f, size * f.size * (1f - .35f * age), age, f.seed, 1.5f, .95f, Time.time, look);
            }
        }

        /// <summary>A fighter of the Flammenteufel strikes: the hand or foot in front burns while the blow is on its way.</summary>
        bool DrawLimbFire(Special s, double now)
        {
            var v = views[s.by]; var b = sim.players[s.by]; var move = s.act == null ? null : KombatSim.MoveOf(s.act); if (move?.hits == null) return false;
            var j = JointsOf(v); bool foot = s.foot; Vector3 One(int side) => foot ? j.foot[side] ? j.foot[side].position : v.root.position : j.Palm(side);
            if (b.act == s.act && b.actAt == s.at && !v.hidden) { Vector3 l = One(0), r = One(1); s.limb.Add(now, l.x * s.face > r.x * s.face ? l : r); s.end = now; }
            if (double.IsNaN(s.end)) s.end = now;
            double from = s.at + move.hits[0].from, to = System.Math.Min(s.end, s.at + move.hits[move.hits.Length - 1].to); bool big = b.boost || move.hits[0].dmg >= 9;
            Shed(s.limb, now, from - 110, to + 30, foot ? .20f : big ? .19f : .15f, big ? 7f : 9f, big ? 1.1f : .9f);
            if (now > from - 90 && now < to + 60 && b.act == s.act && !s.limb.Empty) brush.Spot(s.limb.At(now), .7f, .7f, FireInk, .45f, EffectBrush.Form.Light);
            return now < s.end + 500;
        }

        /// <summary>Fire where a ball bursts or a blow of the Flammenteufel lands.</summary>
        void Boom(Special s, float t, Vector3 at, float size)
        {
            if (t < 0f || t > .8f) return;
            s.burst ??= Puffs.Burst(0f, Vector3.zero, 46, 4.4f, .20f, .36f, .9f, s.seed, Vector3.up, .03f, .3f); flames.Draw(s.burst, t, PuffLook.Flame, Matrix4x4.TRS(at, Quaternion.identity, Vector3.one * size), default, 0f, size);
            Flash(t, at, FireLight, 1.7f * size); Splinters(s.seed + 3, t, at, FireLight, 26, 3f * size, 1f, .5f, .024f); Smoke(s.seed + 4, t - .06f, at, Palette.Hex("#3f3832").linear, 7, .3f * size, .4f, .5f, .6f, 0f, .4f);
        }

        bool DrawFireBall(Special s, double now)
        {
            float t = Sec(now - s.at), more = s.boost ? 1.35f : 1f; var v = views[s.by]; bool thrown = !double.IsNaN(s.cast);
            if (!thrown)
            {
                if (sim.players[s.by].act != "fBall") return false;
                // The ember in the hand swells until it is thrown.
                float k = Smooth(t / .2f); if (v.figure.Hand) { var hand = JointsOf(v).Palm(1); s.limb.Add(now, hand); flames.Draw(ballFire, Time.time, PuffLook.Flame, Matrix4x4.TRS(hand, Quaternion.Euler(0f, 0f, 90f), Vector3.one * .45f), default, .5f, .5f * k * more); brush.Spot(hand, .8f, .8f, FireInk, .5f * k, EffectBrush.Form.Light); }
                return true;
            }
            var at = new Vector3(s.x, s.y, 0f); float flown = s.flown;
            if (Cue(s, 0, Sec(now - s.cast))) Sfx.Play("fire", .9f, .8f);
            if (double.IsNaN(s.gone))
            {
                float size = (.45f + .55f * Mathf.Clamp01(flown / .13f)) * more; s.body.Add(now, at);
                flames.Draw(ballFire, Time.time, PuffLook.Flame, Matrix4x4.TRS(at, Quaternion.identity, new Vector3(s.face * size, size, size)), default, .5f, size);
                brush.Spot(at + Vector3.back * .1f, .52f * size, .52f * size, FireLight, .95f, EffectBrush.Form.Light); brush.Spot(at, 1.7f * size, 1.7f * size, FireInk, .5f, EffectBrush.Form.Light);
                brush.Flat(new Vector3(at.x, .02f, 0f), 1.6f * size, .7f, FireInk, .30f, EffectBrush.Form.Light);
                return true;
            }
            float rest = Sec(now - s.gone); if (Cue(s, 1, rest)) Sfx.Play("burst", .7f, 1.1f);
            Boom(s, rest, at + Vector3.right * (s.face * .1f), more); return rest < .8f;
        }

        bool DrawGas(Special s, double now)
        {
            float t = Sec(now - s.at), more = s.boost ? 1.25f : 1f; var v = views[s.by]; var j = JointsOf(v); var act = sim.players[s.by].act; const float puff = .187f;
            // The small cloud in the hand, before it is thrown.
            if (Cue(s, 0, t - puff)) Sfx.Play("ink", .8f, .8f);
            if (double.IsNaN(s.cast))
            {
                if (act != "fGift") return false;
                float k = Smooth((t - puff) / .12f); if (k > 0f) flames.Draw(cloudGas, Time.time, PuffLook.Cloud.Fading(k), Matrix4x4.TRS(j.Palm(1) + Vector3.up * .05f, Quaternion.identity, Vector3.one * .34f), default, 1.2f, .42f * k * more);
                if (t > puff && t < puff + .5f && j.hips) { s.burst ??= Puffs.Burst(0f, Vector3.zero, 14, 1.4f, .10f, .5f, .6f, s.seed, new Vector3(s.face, .1f, 0f), .06f, .1f, .8f, 2f, 1f); flames.Draw(s.burst, t - puff, PuffLook.Cloud, Matrix4x4.Translate(j.hips.position)); }
                return true;
            }
            var at = new Vector3(s.x, s.y, 0f); float over = double.IsNaN(s.gone) ? 0f : Sec(now - s.gone), size = (.55f + .55f * Mathf.Min(1f, s.flown / .42f)) * more, left = s.life - s.flown, fade = double.IsNaN(s.gone) ? Mathf.Clamp01(left / .26f + .25f) : Mathf.Clamp01(1f - over / .45f) * (s.struck ? 1f : .25f);
            if (Cue(s, 1, Sec(now - s.cast))) Sfx.Play("sizzle", .8f, .8f);
            if (fade <= 0f) return false;
            flames.Draw(cloudGas, Time.time, PuffLook.Cloud.Fading(fade), Matrix4x4.TRS(at, Quaternion.identity, new Vector3(s.face * size, size, size)), default, 1.2f, size * (1f + over)); brush.Spot(at + Vector3.forward * .4f, 1.9f * size, 1.7f * size, GasInk, .22f * fade, EffectBrush.Form.Light);
            return true;
        }

        /// <summary>The fog around the head of whoever breathed the gas.</summary>
        void DrawFogs(double now)
        {
            for (int i = 0; i < views.Count; i++)
            {
                var b = sim.players[i]; if (sim.gone[i] || views[i].hidden || sim.phase != "fight" || !(b.gassed > 0 || b.dazedUntil > now)) continue;
                float left = b.dazedUntil > now ? Mathf.Clamp01(Sec(b.dazedUntil - now) / .3f) : 1f; var head = views[i].head; if (head) flames.Draw(fogGas, Time.time, PuffLook.Cloud.Fading(left), Matrix4x4.Translate(head.position + Vector3.up * .12f), default, 1.2f);
            }
        }

        bool DrawFireLeap(Special s, double now)
        {
            float t = Sec(now - s.at); var v = views[s.by]; bool on = sim.players[s.by].act == "fSprung"; var foot = new Vector3(s.from.x, .05f, 0f);
            if (on && t < .235f) s.from = v.root.position;
            if (on && t > .275f) { s.to = v.root.position; s.limb.Add(now, JointsOf(v).Palm(1)); s.end = now; }
            // She winds herself into the flames, is gone, and steps out of the fire on the other side.
            s.fire ??= Swirl(s.seed); if (t < .7f) flames.Draw(s.fire, t, PuffLook.Flame, Matrix4x4.Translate(foot)); if (t > .2f && t < .9f) flames.Draw(s.fire, .62f - Mathf.Min(.62f, (t - .27f) * 1.5f), PuffLook.Flame.Fading(Mathf.Clamp01(1f - (t - .27f) / .42f) * Mathf.Clamp01((t - .24f) / .04f)), Matrix4x4.Translate(new Vector3(s.to.x, .05f, 0f)));
            if (Cue(s, 0, t - .02f)) Sfx.Play("fire", .8f, .7f); if (Cue(s, 1, t - .26f)) Sfx.Play("burst", .5f, 1.2f);
            Flash(t - .235f, s.from, FireInk, 1.8f); Flash(t - .275f, s.to, FireLight, 1.9f); Splinters(s.seed + 1, t - .24f, s.from, FireLight, 30, 2.6f, 1.4f, .5f, .024f);
            if (!double.IsNaN(s.end)) Shed(s.limb, now, s.at + 330, System.Math.Min(s.end, s.at + 500), .26f, 6f, 1.2f);
            return t < 1.1f;
        }
        static List<Puff> Swirl(int seed)
        {
            var dice = Plates.Dice(seed); var list = new List<Puff>();
            for (int i = 0; i < 90; i++) { float u = i / 90f, a = u * 22f, r = .46f - .16f * u; list.Add(Puffs.Of(.26f * u, .26f + .14f * dice(), new Vector3(Mathf.Cos(a) * r, .1f + 1.7f * dice() * (.3f + .7f * u), Mathf.Sin(a) * r), new Vector3(-Mathf.Sin(a) * 1.6f, 1.5f + 1.2f * dice(), Mathf.Cos(a) * 1.6f), .19f + .11f * dice(), .2f, .95f, 1.6f, 1.2f, dice())); }
            return list;
        }

        bool DrawFirePulse(Special s, double now)
        {
            float t = Sec(now - s.at) - .3f, more = s.boost ? 1.25f : 1f; bool on = sim.players[s.by].act == "fPuls"; if (on) { s.from = views[s.by].root.position; s.end = now; }
            if (t < 0f)
            {
                if (!on) return false;
                // Embers run together at her chest.
                for (int i = 0; i < 26; i++) { float k = Mathf.Repeat((t + .3f) * 2.6f + Rnd(s.seed, i, 1), 1f), a = Rnd(s.seed, i, 2) * 6.283f, r = (1f - k) * .85f; flames.One(s.from + new Vector3(Mathf.Cos(a) * r, .25f + Mathf.Sin(a) * r, -.1f), new Vector3(-Mathf.Cos(a), -Mathf.Sin(a), 0f), .07f + .05f * k, .25f, Rnd(s.seed, i, 3), 2.4f, 1.05f, Time.time, PuffLook.Flame.Fading(Mathf.Min(1f, k * 3f))); }
                return true;
            }
            if (!on && Sec(s.end - s.at) < .29f) return false; // Knocked out of it.
            s.fire ??= All(Puffs.Burst(0f, Vector3.zero, 90, 5.4f, .24f, .4f, 1f, s.seed, default, .04f, .25f, .95f, 1.6f, 1.35f, .3f), Puffs.Ring(0f, new Vector3(0f, -.86f, 0f), 54, 4.4f, .20f, .5f, s.seed + 1, .3f, .5f)); flames.Draw(s.fire, t, PuffLook.Flame, Matrix4x4.TRS(s.from, Quaternion.identity, Vector3.one * more), default, 0f, more);
            if (Cue(s, 0, t)) { Sfx.Play("burst"); Sfx.Play("fire", .9f, .8f); Shake(.35f); } Flash(t, s.from, FireLight, 3f * more, .2f); Shock(t, s.from.x, 2f * more, FireInk, .36f); Splinters(s.seed + 2, t, s.from, FireLight, 44, 3.6f, 1.2f, .6f, .026f); return t < 1f;
        }

        /// <summary>Flammenhaken: fire bursts out of the ground, the kicking heel draws a wheel of flames up and over.</summary>
        bool DrawFireWheel(Special s, double now)
        {
            float t = Sec(now - s.at), more = s.boost ? 1.25f : 1f; var v = views[s.by]; bool on = sim.players[s.by].act == "fHaken"; if (on) { s.body.Add(now, v.root.position); var j = JointsOf(v); s.limb.Add(now, j.foot[1] ? j.foot[1].position : j.Palm(1)); s.end = now; }
            s.fire ??= Puffs.Column(0f, Vector3.zero, 34, 5.4f, .26f, s.seed, .10f); flames.Draw(s.fire, t - .08f, PuffLook.Flame.Pushed(-.5f), Matrix4x4.TRS(new Vector3(s.from.x, .05f, 0f), Quaternion.identity, Vector3.one * .72f));
            if (Cue(s, 0, t - .08f)) Sfx.Play("fire", .9f, .7f); if (double.IsNaN(s.end)) return t < .3f;
            // The wheel is thin and lies behind her, so the somersault stays readable; the body trails fire only once the kick is over.
            Shed(s.limb, now, s.at + 60, System.Math.Min(s.end, s.at + 430), .17f * more, 4f, 1.4f, .35f); Shed(s.body, now, s.at + 380, System.Math.Min(s.end, s.at + 560), .13f * more, 10f, .7f, .35f);
            if (on && t > .05f && t < .45f && !s.limb.Empty) brush.Spot(s.limb.At(now), .95f * more, .95f * more, FireLight, .7f, EffectBrush.Form.Light);
            Shock(t - .1f, s.from.x, 1.2f, FireInk); return t < 1.2f;
        }

        /// <summary>Sternschnuppe: rolled up a ball of fire with a long tail, then a star that opens behind the body and strikes the ground.</summary>
        bool DrawFireDive(Special s, double now)
        {
            float t = Sec(now - s.at), more = s.boost ? 1.25f : 1f; var v = views[s.by]; var b = sim.players[s.by]; if (b.act == "fDive" && !b.ground) { var j = JointsOf(v); var middle = j.hips ? j.hips.position : v.root.position; s.body.Add(now, middle); s.end = now; brush.Spot(middle, 1.9f, 1.9f, FireInk, .4f, EffectBrush.Form.Light); Star(s, t, now, middle, j, more); }
            if (double.IsNaN(s.end)) return t < .3f;
            Shed(s.body, now, s.at + 30, s.end, .40f * more, 6f, 1.4f, .45f); if (double.IsNaN(s.gone) && now > s.end + 1 && v.root.position.y < Half + .5f) { s.gone = now; s.to = new Vector3(s.body.At(now).x, .06f, 0f); }
            if (double.IsNaN(s.gone)) return now < s.end + 600;
            float land = Sec(now - s.gone); if (Cue(s, 0, land)) { Sfx.Play("burst", .9f, .95f); Shake(.4f); } s.fire ??= All(Puffs.Ring(0f, Vector3.zero, 44, 3.6f, .20f, .5f, s.seed, .2f, .5f), Puffs.Column(0f, Vector3.zero, 26, 3.6f, .4f, s.seed + 1, .08f)); flames.Draw(s.fire, land, PuffLook.Flame.Pushed(-.5f), Matrix4x4.TRS(s.to, Quaternion.identity, Vector3.one * more), default, 0f, more);
            Flash(land, s.to + Vector3.up * .3f, FireLight, 2.2f * more); Shock(land, s.to.x, 1.7f * more, FireInk); return land < 1f;
        }

        /// <summary>Five points of light behind the opened body, a flame at each hand and foot.</summary>
        void Star(Special s, float t, double now, Vector3 middle, Joints j, float more)
        {
            const float opens = .06f; float open = Fx.Reduced ? t < opens ? 0f : 1f : Smooth((t - opens + .02f) / .07f); if (open <= 0f) return;
            float turn = Fx.Reduced ? 0f : t * 2.2f * -s.face, size = 1.05f * open * more; var at = middle + new Vector3(0f, .04f, .42f);
            for (int ray = 0; ray < 5; ray++)
            {
                float a = (90f + 72f * ray) * Mathf.Deg2Rad + turn; var way = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f);
                for (int inner = 0; inner < 2; inner++)
                {
                    float far = size * (inner == 1 ? .66f : 1f);
                    for (int k = 0; k < 4; k++) { float u = k / 3f; brush.way[k] = at + way * (far * u) + Vector3.back * (.02f * inner); brush.wide[k] = far * .30f * (1f - u) + .004f; brush.cover[k] = 1f - .4f * u; }
                    brush.Ribbon(4, inner == 1 ? FireLight : FireInk, inner == 1 ? .85f : .7f, .5f);
                }
            }
            var back = s.body.At(now - 14) - s.body.At(now);
            for (int limb = 0; limb < 4; limb++)
            {
                Vector3 tip = limb < 2 ? j.Palm(limb) : j.foot[limb - 2] ? j.foot[limb - 2].position : middle;
                for (int k = 0; k < 5; k++) flames.One(tip + back * (.45f * k), back * 40f, (limb == 2 ? .19f : .14f) * more * (1f - .13f * k), .1f + .16f * k, Rnd(s.seed, limb * 7 + k, 6), 1.8f, 1.05f, Time.time, PuffLook.Flame);
            }
        }

        /// <summary>Meteorschlag: she turns over in the air as a ball of fire and strikes a glowing crater; small meteors follow.</summary>
        bool DrawFireMeteor(Special s, double now)
        {
            float t = Sec(now - s.at); var v = views[s.by]; var b = sim.players[s.by]; bool on = b.act == "fMeteor"; float hit = Sec(KombatSim.Moves["fMeteor"].slam[1]), size = s.boost ? 1.25f : 1f; var j = JointsOf(v); if (on) { s.body.Add(now, j.hips ? j.hips.position : v.root.position); s.limb.Add(now, (j.Palm(0) + j.Palm(1)) / 2f); s.end = now; if (t < hit) s.to = new Vector3(v.root.position.x + b.face * .4f, .05f, 0f); }
            double end = double.IsNaN(s.end) ? s.at : s.end; if (!on && Sec(end - s.at) < hit - .03f) return Sec(now - end) < .4f;
            if (Cue(s, 0, t)) Sfx.Play("fire", 1f, .5f); Shed(s.limb, now, s.at, s.at + hit * 1000, .30f * size, 6f, 1.4f); Shed(s.body, now, s.at, s.at + hit * 1000, .52f * size, 7f, 1.3f);
            if (t < hit) brush.Spot(s.body.At(now), 2.6f * size, 2.6f * size, FireInk, .55f * Smooth(t / .1f), EffectBrush.Form.Light);
            float age = t - hit; if (age < 0f) return true;
            s.fire ??= All(Puffs.Burst(0f, new Vector3(0f, .2f, 0f), 70, 5.6f, .30f, .5f, .9f, s.seed, Vector3.up, .05f, .4f), Puffs.Ring(0f, Vector3.zero, 70, 5f, .25f, .6f, s.seed + 1, .3f, .6f), Puffs.Column(0f, Vector3.zero, 60, 7f, .3f, s.seed + 2, .25f)); flames.Draw(s.fire, age, PuffLook.Flame, Matrix4x4.Translate(s.to));
            s.burst ??= Puffs.Burst(.15f, new Vector3(0f, .4f, 0f), 22, 1.6f, .42f, 1f, 1f, s.seed + 3, default, .3f, .9f, .95f, 2f); flames.Draw(s.burst, age, PuffLook.Smoke.Pushed(-.4f), Matrix4x4.Translate(s.to));
            Flash(age, s.to + Vector3.up * .5f, FireLight, 3.8f * size, .22f); Shock(age, s.to.x, 3f * size, FireInk, .45f); Splinters(s.seed + 4, age, s.to + Vector3.up * .2f, FireLight, 90, 4.4f, 3.4f, 1f, .03f);
            // Small meteors rain down around the crater.
            if (!Fx.Reduced) for (int i = 0; i < 5; i++)
            {
                float land = .30f + .13f * i, u = (age - land + .32f) / .32f; var to = new Vector3(s.to.x + (i % 2 == 0 ? 1f : -1f) * (.7f + .32f * i), .06f, .5f * Rnd(s.seed, i, 1)); if (u < 0f) continue;
                if (Cue(s, 1 + i, age - land)) Sfx.Play("burst", .45f, 1.3f + .1f * i);
                if (u < 1f) { var sky = to + new Vector3(-s.face * 1.5f, 3.4f, 0f); for (int k = 0; k < 12; k++) { float w = u - k * .035f; if (w > 0f) flames.One(Vector3.Lerp(sky, to, w), to - sky, .19f - .010f * k, .06f + .07f * k, Rnd(s.seed, i * 13 + k, 2), 1.8f, 1.05f, Time.time, PuffLook.Flame); } brush.Spot(Vector3.Lerp(sky, to, u), .8f, .8f, FireInk, .5f, EffectBrush.Form.Light); }
                else { Flash(age - land, to + Vector3.up * .15f, FireInk, 1.1f); Splinters(s.seed + 9 + i, age - land, to, FireLight, 14, 2f, 1.6f, .5f, .022f); Smoke(s.seed + 19 + i, age - land, to, Palette.Hex("#4a3a30").linear, 5, .22f, .3f, .5f, .5f, 0f, .5f); }
            }
            return age < 1.6f;
        }

        /// <summary>The push with burning hands.</summary>
        bool DrawFireThrow(Special s, double now)
        {
            var v = views[s.by]; bool on = sim.players[s.by].act == "fThrow"; if (on) { var j = JointsOf(v); s.limb.Add(now, (j.Palm(0) + j.Palm(1)) / 2f); s.end = now; }
            if (double.IsNaN(s.end)) return Sec(now - s.at) < .3f;
            var foe = sim.players[1 - s.by]; if (double.IsNaN(s.hit) && foe.stun == "air" && foe.hurtAt >= s.at) { s.hit = foe.hurtAt; s.to = s.limb.At(now) + Vector3.right * (s.face * .2f); }
            Shed(s.limb, now, s.at, s.end, .17f, 9f); if (!double.IsNaN(s.hit)) Boom(s, Sec(now - s.hit), s.to, 1f); return now < s.end + 900;
        }
    }
}
